// Small helpers for files, folders and system commands. Everything here only reads, except dataDir users.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

export const HOME = os.homedir();
export const home = (...parts) => path.join(HOME, ...parts);

/** Where this tool keeps its own reports and recordings. */
export const dataDir = (...parts) => path.join(process.env.CHECK_EVERYTHING_HOME || home('.check-everything'), ...parts);

/** Shows a path without the user name. */
export const tidy = p => (p === HOME || p.startsWith(HOME + path.sep) ? '~' + p.slice(HOME.length) : p);

export const exists = p => {
  try { return fs.existsSync(p); } catch { return false; }
};
export const realPath = p => {
  try { return fs.realpathSync(p); } catch { return p; }
};
export const list = dir => {
  try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
};
export const readText = (file, maxBytes = 2 ** 24) => {
  try { return fs.statSync(file).size > maxBytes ? '' : fs.readFileSync(file, 'utf8'); } catch { return ''; }
};

/** Parses JSON as editors write it, with comments and trailing commas. Text inside quotes is left alone. */
export function parseJson(text) {
  try { return JSON.parse(text); } catch { /* try again without comments */ }
  const quoted = '("(?:\\\\.|[^"\\\\])*")';
  const keep = (_, q) => q || '';
  try {
    return JSON.parse(text
      .replace(new RegExp(`${quoted}|//[^\\n]*|/\\*[\\s\\S]*?\\*/`, 'g'), keep)
      .replace(new RegExp(`${quoted}|,(?=\\s*[}\\]])`, 'g'), keep));
  } catch { return null; }
}
export const readJson = file => parseJson(readText(file, 2 ** 26));

const OPTIONS = { encoding: 'utf8', windowsHide: true, maxBuffer: 2 ** 28 };

/** Runs a system command and returns its output, or an empty string when it fails. */
export function run(command, args, { timeout = 30000, env } = {}) {
  try {
    return execFileSync(command, args, { ...OPTIONS, timeout, env: env ? { ...process.env, ...env } : process.env, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (error) { return typeof error.stdout === 'string' ? error.stdout : ''; } // lsof and others exit with 1 but still print results
}
/** Same, for commands that print their answer to the error stream. */
export const runBoth = (command, args, timeout = 20000) => {
  const r = spawnSync(command, args, { ...OPTIONS, timeout });
  return (r.stdout || '') + (r.stderr || '');
};
export const powershell = (script, options) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;$ErrorActionPreference='SilentlyContinue';${script}`], options);

export function which(name) {
  const endings = process.platform === 'win32' ? ['.exe', '.cmd'] : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const end of endings) if (dir && exists(path.join(dir, name + end))) return path.join(dir, name + end);
  }
  return null;
}
