// Runs the system part for real. It checks that commands still print what this tool can read, on the computer it runs on.
import assert from 'node:assert/strict';
import { platform } from '../src/platform/index.mjs';

const timed = (name, run) => { const start = Date.now(); const result = run(); console.log(`${platform.name} ${name}: ${Date.now() - start} ms`); return result; };
const apps = timed('apps', () => platform.apps());
console.log(`  ${apps.length} programs`);
assert.ok(apps.every(a => a.name && a.paths.length));
console.log(`  ${timed('allowed', () => platform.allowed()).length} permissions`);
const history = timed('history', () => platform.history(Date.now() - 3_600_000));
console.log(`  ${history.uses.length} uses, traffic ${history.traffic ? history.traffic.length + ' programs' : 'not available'}`);
const now = timed('sample', () => platform.sample());
console.log(`  idle ${now.idle}, ${now.traffic?.length ?? 'no'} traffic rows, ${now.peers.length} connections, ${now.live.length} sensors in use`);
if (platform.name !== 'Windows') assert.ok(Array.isArray(now.traffic));
