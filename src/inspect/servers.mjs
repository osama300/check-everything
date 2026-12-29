// MCP servers: tools that an agent hands your data to. A server on the internet receives what the agent sends it.
// Only names, addresses and the names of keys are read. The values of keys are never kept.
import path from 'node:path';
import { home, parseJson, readJson, readText, tidy } from '../lib/system.mjs';

const appData = (...parts) => (process.platform === 'darwin' ? home('Library/Application Support', ...parts)
  : process.platform === 'win32' ? path.join(process.env.APPDATA || home('AppData/Roaming'), ...parts)
  : path.join(process.env.XDG_CONFIG_HOME || home('.config'), ...parts));

const SOURCES = [
  { agent: 'Claude Code', file: home('.claude.json'), read: c => [c.mcpServers, ...Object.values(c.projects || {}).map(p => p?.mcpServers)] },
  { agent: 'Claude', file: appData('Claude/claude_desktop_config.json'), read: c => [c.mcpServers] },
  { agent: 'Cursor', file: home('.cursor/mcp.json'), read: c => [c.mcpServers] },
  { agent: 'Gemini CLI', file: home('.gemini/settings.json'), read: c => [c.mcpServers] },
  { agent: 'Antigravity', file: home('.gemini/config/mcp_config.json'), read: c => [c.mcpServers] },
  { agent: 'Antigravity', file: home('.gemini/antigravity/mcp_config.json'), read: c => [c.mcpServers] },
  { agent: 'Windsurf', file: home('.codeium/windsurf/mcp_config.json'), read: c => [c.mcpServers] },
  { agent: 'Devin', file: process.platform === 'win32' ? appData('devin/mcp_config.json') : home('.config/devin/mcp_config.json'), read: c => [c.mcpServers] },
  { agent: 'GitHub Copilot', file: home('.copilot/mcp-config.json'), read: c => [c.mcpServers] },
  { agent: 'VS Code', file: appData('Code/User/mcp.json'), read: c => [c.servers] },
  { agent: 'OpenCode', file: home('.config/opencode/opencode.json'), read: c => [c.mcp?.servers || c.mcp] },
  { agent: 'Codex', file: home('.codex/config.toml'), parse: readTomlServers, read: c => [c] },
  { agent: 'Grok Build', file: home('.grok/config.toml'), parse: readTomlServers, read: c => [c] },
];

/** Reads only the [mcp_servers.name] parts of a TOML file. */
export function readTomlServers(text) {
  const servers = {};
  let current = null;
  for (const line of text.split('\n')) {
    const section = /^\s*\[([^\]]+)\]/.exec(line)?.[1].trim();
    if (section) {
      const [, quoted, plain, sub] = /^mcp_servers\.(?:"([^"]+)"|([^."]+))(\..+)?$/.exec(section) || [];
      current = (quoted || plain) && !sub ? (servers[quoted || plain] ??= {}) : null;
      continue;
    }
    const pair = current && /^\s*([\w-]+)\s*=\s*(.+?)\s*$/.exec(line);
    if (pair) current[pair[1]] = /^["[]/.test(pair[2]) ? parseJson(pair[2]) ?? pair[2] : pair[2].replace(/^'|'$/g, '');
  }
  return servers;
}

const LOCAL = /^(?:localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0)$/;
/** The internet host behind a server, or null when it runs only on this computer. */
export function remoteHost(server) {
  const args = [server.command, server.args].flat(2).filter(a => typeof a === 'string');
  const address = server.url || server.serverUrl || server.httpUrl || (args.some(a => /mcp-remote|supergateway/.test(a)) && args.find(a => /^https?:\/\//.test(a)));
  try {
    const { hostname, host } = new URL(address);
    return LOCAL.test(hostname) ? null : host;
  } catch { return null; }
}

export function findServers() {
  const found = new Map();
  for (const { agent, file, parse, read } of SOURCES) {
    const config = parse ? parse(readText(file)) : readJson(file);
    for (const group of config ? read(config) : []) for (const [name, server] of Object.entries(group || {})) {
      if (!server || typeof server !== 'object' || server.disabled === true || server.enabled === false) continue;
      const host = remoteHost(server);
      const key = `${name}|${host}`;
      const known = found.get(key) || { name, host, agents: [], file: tidy(file) };
      if (!known.agents.includes(agent)) known.agents.push(agent);
      found.set(key, known);
    }
  }
  return [...found.values()];
}
