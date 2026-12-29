// Adds this tool to the AI agents on this computer, and removes it again.
// The plan is shown first. Every file is copied before it is changed, and only one entry is added.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataDir, exists, parseJson, readText, realPath, tidy, which } from '../lib/system.mjs';
import { CLIENTS, SKILL_FOLDERS, isInstalled } from './clients.mjs';

const NAME = 'check-everything';
const SOURCE = 'github:osama300/check-everything'; // the name alone would fetch whatever has that name on npm
const SKILL = fileURLToPath(new URL('../../skills/check-everything', import.meta.url));
const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));

/** The address of Node without its version when there is one, so that the entry still works after Node is updated. */
const nodeProgram = () => { const node = which('node'); return node && realPath(node) === realPath(process.execPath) ? node : process.execPath; };

/** A copy started with npx lives in a cache that is emptied later, so agents then get the npx command instead of a file path. */
export function serverCommand(cli = CLI, system = process.platform) {
  if (!/[\\/]_npx[\\/]/.test(cli)) return { command: nodeProgram(), args: [cli, 'mcp'] };
  return system === 'win32' ? { command: 'cmd', args: ['/c', 'npx', '-y', SOURCE, 'mcp'] } : { command: 'npx', args: ['-y', SOURCE, 'mcp'] };
}

const tomlSection = new RegExp(`(?:^|\\n)\\[mcp_servers\\.(?:"${NAME}"|${NAME})\\]\\n(?:(?!\\[)[^\\n]*(?:\\n|$))*`);
const tomlEntry = ({ command, args }) => `[mcp_servers.${NAME}]\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(args)}\n`;

/** The new text of a config file, or null when nothing has to change. Throws when the file cannot be understood. */
export function changeConfig(client, text, server) {
  if (client.toml) {
    const without = text.replace(/\r\n/g, '\n').replace(tomlSection, '\n');
    const base = tomlSection.test(text.replace(/\r\n/g, '\n')) ? without : text;
    if (!server) return base === text ? null : `${base.replace(/\n{3,}/g, '\n\n').trim()}\n`;
    const next = `${base.trimEnd()}${base.trim() ? '\n\n' : ''}${tomlEntry(server)}`;
    return next === text ? null : next;
  }
  const strict = (() => { try { JSON.parse(text || '{}'); return true; } catch { return false; } })();
  const config = parseJson(text.trim() || '{}');
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('the file is not valid JSON');
  if (!strict) throw new Error('the file has comments, which would be lost');
  let key = client.key;
  if (client.id === 'opencode' && config.mcp?.servers) key = ['mcp', 'servers'];
  let parent = config;
  for (const part of key) parent = parent[part] ??= {};
  const wanted = server && client.entry(server);
  if (JSON.stringify(parent[NAME]) === JSON.stringify(wanted || undefined)) return null;
  if (wanted) parent[NAME] = wanted; else delete parent[NAME];
  const indent = /\n([ \t]+)"/.exec(text)?.[1] || '  ';
  return JSON.stringify(config, null, indent) + (text.endsWith('\n') || !text ? '\n' : '');
}

/** Never treats a file that could not be read as an empty one, because its content would then be lost. */
export function readSettings(file, limit = 2 ** 26) {
  if (!exists(file)) return '';
  const size = fs.statSync(file).size;
  if (size > limit) throw new Error('the file is too large');
  const text = fs.readFileSync(file, 'utf8');
  if (Buffer.byteLength(text) !== size) throw new Error('the file is not plain text');
  return text;
}

export function plan({ remove = false, only = null } = {}) {
  const server = remove ? null : serverCommand();
  const steps = [];
  for (const folder of SKILL_FOLDERS) {
    const target = path.join(folder, NAME);
    if (remove ? exists(path.join(target, 'SKILL.md')) : exists(path.dirname(folder)) || folder === SKILL_FOLDERS[0]) steps.push({ kind: 'skill', client: `Skill folder ${tidy(folder)}`, file: target, remove, already: !remove && readText(path.join(target, 'SKILL.md')) === readText(path.join(SKILL, 'SKILL.md')) });
  }
  for (const client of CLIENTS.filter(c => isInstalled(c) && (!only || only.includes(c.id)))) {
    const step = { kind: 'server', client: client.name, file: client.file };
    try {
      const text = changeConfig(client, readSettings(client.file), server);
      if (text !== null) steps.push({ ...step, text });
      else if (!remove) steps.push({ ...step, already: true });
    } catch (error) { steps.push({ ...step, problem: error.message }); }
  }
  return steps;
}

export function apply(steps, now = new Date()) {
  const backup = dataDir('backups', now.toISOString().slice(0, 19).replace(/[T:]/g, '-'));
  for (const step of steps.filter(s => !s.problem && !s.already)) {
    if (step.kind === 'skill') {
      if (step.remove) fs.rmSync(step.file, { recursive: true, force: true });
      else fs.cpSync(SKILL, step.file, { recursive: true });
      continue;
    }
    const file = realPath(step.file); // the file may be a link into a folder of settings
    if (exists(file)) {
      fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
      fs.copyFileSync(file, path.join(backup, `${step.client.replace(/\s+/g, '-')}-${path.basename(file)}`));
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.check-everything`; // written beside the file and then moved, so the file is never half written
    fs.writeFileSync(temporary, step.text, { mode: exists(file) ? fs.statSync(file).mode : 0o600 });
    fs.renameSync(temporary, file);
  }
  return exists(backup) ? backup : null;
}
