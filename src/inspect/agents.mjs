// AI agents: which ones are here, how many of your conversations they keep, and which of your files they read.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { home, exists, list, readJson, realPath, which, tidy } from '../lib/system.mjs';

export const AGENTS = [
  { id: 'claude-code', name: 'Claude Code', dir: home('.claude'), command: 'claude', package: '@anthropic-ai/claude-code', chats: [home('.claude/projects')], format: /\.jsonl$/ },
  { id: 'codex', name: 'Codex', dir: home('.codex'), command: 'codex', package: '@openai/codex', chats: [home('.codex/sessions'), home('.codex/archived_sessions')], format: /\.jsonl(\.zst)?$/ },
  { id: 'antigravity', name: 'Antigravity', dir: home('.gemini/antigravity'), command: 'agy', chats: [home('.gemini/antigravity/conversations'), home('.gemini/antigravity-cli/conversations')], format: /\.(pb|db|json)$/ },
  { id: 'gemini-cli', name: 'Gemini CLI', dir: home('.gemini/tmp'), command: 'gemini', package: '@google/gemini-cli', chats: [home('.gemini/tmp')], format: /(?:session|chat|logs)[^/\\]*\.json$/ },
  { id: 'cursor', name: 'Cursor', dir: home('.cursor'), command: 'cursor-agent', chats: [home('.cursor/chats')], format: /\.db$/ },
  { id: 'copilot', name: 'GitHub Copilot CLI', dir: home('.copilot'), command: 'copilot', package: '@github/copilot', chats: [home('.copilot/session-state')], format: /\.jsonl?$/ },
  { id: 'opencode', name: 'OpenCode', dir: home('.config/opencode'), command: 'opencode', chats: [home('.local/share/opencode')], format: /(?:\.db|[/\\]session[/\\].*\.json)$/ },
  { id: 'grok', name: 'Grok Build', dir: home('.grok'), command: 'grok', chats: [home('.grok/sessions')], format: /\.jsonl?$/ },
];

function* filesBelow(dir, depth = 8) {
  for (const entry of list(dir)) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && depth) yield* filesBelow(full, depth - 1);
    else if (entry.isFile()) yield full;
  }
}

/** The program itself, so its code can be inspected like any other app. */
function programOf(agent) {
  const command = which(agent.command);
  if (!command) return [];
  const real = realPath(command).replaceAll('\\', '/');
  const marker = agent.package && `node_modules/${agent.package}/`;
  const at = marker ? real.lastIndexOf(marker) : -1;
  if (at >= 0) return withPlatformPackage(real.slice(0, at + marker.length - 1));
  const beside = agent.package && path.join(path.dirname(command), 'node_modules', agent.package); // npm on Windows
  if (beside && exists(beside)) return withPlatformPackage(realPath(beside));
  return /\.cmd$/i.test(real) ? [] : [real];
}
/** npm may place the part made for this system next to the main package instead of inside it. */
function withPlatformPackage(dir) {
  const optional = Object.keys(readJson(path.join(dir, 'package.json'))?.optionalDependencies || {});
  const parent = dir.slice(0, dir.replaceAll('\\', '/').lastIndexOf('/node_modules/') + '/node_modules'.length);
  return [dir, ...optional.filter(n => !exists(path.join(dir, 'node_modules', n))).map(n => path.join(parent, n)).filter(exists)];
}

function storedChats(agent) {
  const found = { count: 0, bytes: 0, oldest: null };
  for (const dir of agent.chats) for (const file of filesBelow(dir)) {
    if (!agent.format.test(file)) continue;
    try {
      const { size, mtimeMs } = fs.statSync(file);
      found.count++;
      found.bytes += size;
      if (!found.oldest || mtimeMs < found.oldest) found.oldest = Math.round(mtimeMs);
    } catch { /* removed meanwhile */ }
  }
  return found.count ? found : null;
}

const KEY_FILE = /(?:^|[/\\])(?:\.env(?:\.(?!example|sample|template)[\w.-]+)?|id_(?:rsa|ed25519|ecdsa)|credentials(?:\.json)?|\.npmrc|\.netrc|\.pgpass|secrets?\.(?:json|ya?ml|toml)|key\.properties|[^/\\]+\.(?:pem|p8|p12|pfx|jks|keystore|key))$/i;
export const isKeyFile = file => KEY_FILE.test(file);

/** Files that an agent opened, taken from the transcripts it keeps on this computer. Only names are read, never what was in the files. */
export async function filesRead(dirs, since) {
  const files = new Set();
  let sessions = 0;
  for (const dir of dirs) for (const file of filesBelow(dir)) {
    if (!file.endsWith('.jsonl') || fs.statSync(file).mtimeMs < since) continue;
    sessions++;
    for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
      if (!line.includes('"tool_use"') || !line.includes('"file_path"')) continue;
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      for (const part of [message.message?.content].flat()) {
        if (part?.type === 'tool_use' && part.name === 'Read' && typeof part.input?.file_path === 'string') files.add(part.input.file_path);
      }
    }
  }
  return { sessions, files: files.size, keyFiles: [...files].filter(isKeyFile).map(tidy) };
}

const DAYS = 7;
export async function findAgents() {
  const found = [];
  for (const agent of AGENTS) {
    const paths = programOf(agent);
    const chats = storedChats(agent);
    if (!paths.length && !chats && !exists(agent.dir)) continue;
    const reads = agent.id === 'claude-code' ? await filesRead(agent.chats, Date.now() - DAYS * 864e5) : null;
    found.push({ id: agent.id, name: agent.name, command: agent.command, paths, dir: tidy(agent.dir), version: paths.map(p => readJson(path.join(p, 'package.json'))?.version).find(Boolean) || null, chats, reads: reads && { ...reads, days: DAYS } });
  }
  return found;
}
