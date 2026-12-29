// "Am I affected?" Each file in checks/ describes one public story and the traces it left on a computer.
// A check is data, not code: it can only look for files and compare versions. It cannot run anything.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { platform } from '../platform/index.mjs';
import { inspectCode } from '../inspect/code.mjs';
import { home, list, readJson, run, exists, tidy } from '../lib/system.mjs';

const CHECKS = fileURLToPath(new URL('../../checks', import.meta.url));

export const loadChecks = (dir = CHECKS) => list(dir).filter(e => e.name.endsWith('.json')).map(e => readJson(path.join(dir, e.name))).filter(Boolean)
  .sort((a, b) => b.published.localeCompare(a.published));

export function compareVersions(a, b) {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
const expand = text => text.replace(/^~/, home()).replace(/%(\w+)%/g, (_, name) => process.env[name] || '\0').split(/[\\/]/).join(path.sep);

function installedVersion(app) {
  if (process.platform === 'darwin') {
    const plist = (app.mac || []).map(expand).find(exists);
    return plist ? run('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', plist]).trim() || null : null;
  }
  if (process.platform === 'win32') return null; // Windows keeps several versions side by side, so only the traces are used there
  return app.deb ? run('dpkg-query', ['-W', '-f', '${Version}', app.deb]).trim() || null : null;
}

/** Is the code of the story inside the installed app? Uses the result of a full check when there is one, and reads the app otherwise. */
function codeInApp(check, items) {
  const named = i => check.app.names?.includes(i.name);
  if (items) return items.filter(named).map(i => i.stories?.[check.id]).find(Boolean) || null;
  const paths = platform.apps().filter(named).flatMap(a => a.paths);
  try { return paths.length ? inspectCode(paths).stories[check.id] || null : null; } catch { return null; }
}

export function runCheck(check, { code = null, version = installedVersion(check.app), system = process.platform } = {}) {
  const traces = [];
  for (const trace of check.traces) for (const folder of check.folders[system] || []) {
    const file = path.join(expand(folder), trace.file);
    try { traces.push({ id: trace.id, file: tidy(file), date: fs.statSync(file).mtimeMs, strength: trace.strength }); } catch { /* not there */ }
  }
  const inRange = version && check.versions.affected.some(r => compareVersions(version, r.from) >= 0 && compareVersions(version, r.to) <= 0);
  const strongest = ['ran', 'started'].find(s => traces.some(t => t.strength === s)) || (code && 'code');
  const result = strongest || (inRange ? 'version' : version || (check.folders[system] || []).some(f => exists(expand(f))) ? 'nothing-found' : 'not-installed');
  return { id: check.id, result, version, traces, code, check };
}
export const runAllChecks = items => loadChecks().map(check => runCheck(check, { code: codeInApp(check, items) }));
