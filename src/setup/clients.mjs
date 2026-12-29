// Where each AI agent keeps its list of MCP servers, and how an entry looks there.
import path from 'node:path';
import { home, exists } from '../lib/system.mjs';

const env = (name, fallback) => process.env[name] || fallback;
const appData = (...parts) => (process.platform === 'darwin' ? home('Library/Application Support', ...parts)
  : process.platform === 'win32' ? path.join(env('APPDATA', home('AppData/Roaming')), ...parts)
  : path.join(env('XDG_CONFIG_HOME', home('.config')), ...parts));

const plain = ({ command, args }) => ({ command, args });
const typed = type => ({ command, args }) => ({ type, command, args });

const claude = env('CLAUDE_CONFIG_DIR', home('.claude'));
const codex = env('CODEX_HOME', home('.codex'));
const grok = env('GROK_HOME', home('.grok'));
const copilot = env('COPILOT_HOME', home('.copilot'));
const opencode = env('OPENCODE_CONFIG_DIR', path.join(env('XDG_CONFIG_HOME', home('.config')), 'opencode'));
const gemini = path.join(env('GEMINI_CLI_HOME', home()), '.gemini');

// folder: its presence shows that the agent is installed. key: where the servers are inside the file.
export const CLIENTS = [
  { id: 'claude-code', name: 'Claude Code', folder: claude, file: process.env.CLAUDE_CONFIG_DIR ? path.join(claude, '.claude.json') : home('.claude.json'), key: ['mcpServers'], entry: typed('stdio') },
  { id: 'claude-desktop', name: 'Claude Desktop', folder: appData('Claude'), file: appData('Claude/claude_desktop_config.json'), key: ['mcpServers'], entry: plain },
  { id: 'codex', name: 'Codex', folder: codex, file: path.join(codex, 'config.toml'), toml: true },
  { id: 'antigravity', name: 'Antigravity', folder: [path.join(gemini, 'antigravity'), path.join(gemini, 'config')], file: path.join(gemini, 'config/mcp_config.json'), key: ['mcpServers'], entry: plain },
  { id: 'gemini-cli', name: 'Gemini CLI', folder: path.join(gemini, 'settings.json'), file: path.join(gemini, 'settings.json'), key: ['mcpServers'], entry: plain },
  { id: 'cursor', name: 'Cursor', folder: home('.cursor'), file: home('.cursor/mcp.json'), key: ['mcpServers'], entry: typed('stdio') },
  { id: 'windsurf', name: 'Windsurf', folder: home('.codeium/windsurf'), file: home('.codeium/windsurf/mcp_config.json'), key: ['mcpServers'], entry: plain },
  { id: 'copilot', name: 'GitHub Copilot', folder: copilot, file: path.join(copilot, 'mcp-config.json'), key: ['mcpServers'], entry: s => ({ ...typed('local')(s), tools: ['*'] }) },
  { id: 'vscode', name: 'VS Code', folder: appData('Code/User'), file: appData('Code/User/mcp.json'), key: ['servers'], entry: typed('stdio') },
  { id: 'opencode', name: 'OpenCode', folder: opencode, file: [path.join(opencode, 'opencode.jsonc'), path.join(opencode, 'opencode.json')].find(exists) || path.join(opencode, 'opencode.json'), key: ['mcp'], entry: ({ command, args }) => ({ type: 'local', command: [command, ...args], enabled: true }) },
  { id: 'grok', name: 'Grok Build', folder: grok, file: path.join(grok, 'config.toml'), toml: true },
];
export const isInstalled = client => [client.folder].flat().some(exists);

// Nearly every agent reads one of these two folders. Antigravity also has its own.
export const SKILL_FOLDERS = [home('.agents/skills'), path.join(claude, 'skills')];
