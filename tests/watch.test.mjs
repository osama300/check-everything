import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDelta, createMinute } from '../src/watch/recorder.mjs';

const temp = process.env.CHECK_EVERYTHING_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-watch-'));
const { parseDuration, summarizeWatch, startWatch, stopWatch, currentWatch } = await import('../src/watch/index.mjs');
const { compareVersions, loadChecks, runCheck } = await import('../src/affected/index.mjs');
test.after(() => fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 }));

test('counts only what was sent after the watch began', () => {
  const delta = createDelta();
  const row = (key, sent) => ({ key, name: 'a', sent, received: 0 });
  assert.deepEqual(delta([row('1', 1000)]), []);
  assert.deepEqual(delta([row('1', 1500), row('2', 70)]).map(r => r.sent), [500, 70]);
  assert.deepEqual(delta([row('1', 20)]).map(r => r.sent), [20], 'a smaller total means the counter started again');
});
test('one minute: traffic, servers and time away', () => {
  const minute = createMinute(0);
  const row = { path: '/opt/tool/bin', name: 'tool', address: '1.1.1.1', sent: 5, received: 1 };
  minute.add({ idle: 900, peers: [row, { ...row, address: '2.2.2.2' }], live: [{ ...row, data: 'camera' }] }, [row]);
  const line = minute.line();
  assert.equal(line.away, true);
  assert.deepEqual([line.programs[0].sent, line.programs[0].servers.length, line.live[0].data], [5, 2, 'camera']);
});
test('summary: one long use is one use, and time away is counted apart', () => {
  const minute = (at, away, live = []) => ({ at: at * 60000, away, programs: [{ id: 'a', name: 'a', sent: 10, received: 0, servers: ['x'] }], live });
  const camera = [{ id: 'a', name: 'a', data: 'camera' }];
  const result = summarizeWatch({ started: 0, ended: 20 * 60000, done: true }, [minute(0, false, camera), minute(1, true, camera), minute(2, false, camera), minute(10, false, camera)]);
  const [program] = result.programs;
  assert.deepEqual([program.sent, program.sentAway, program.servers, program.uses[0].times], [40, 10, 1, 2]);
  assert.deepEqual([result.watchedMinutes, result.awayMinutes, result.hours.length], [4, 1, 1]);
});
test('duration', () => {
  assert.equal(parseDuration('24h'), 864e5);
  for (const bad of ['', '5', '0h', '30d', 'abc']) assert.throws(() => parseDuration(bad));
});
test('a watch starts, refuses a second one, and stops', async () => {
  startWatch('5m');
  assert.ok(currentWatch());
  assert.throws(() => startWatch('5m'), /already running/);
  await stopWatch(90_000);
  assert.equal(currentWatch(), null);
});

test('affected: every check is complete, in both languages', () => {
  for (const check of loadChecks()) {
    for (const field of ['title', 'summary', 'company', 'advice', 'limits']) assert.ok(check[field].en && check[field].ar, `${check.id} ${field}`);
    for (const t of check.traces) assert.ok(check.traceMeaning[t.id].en && check.traceMeaning[t.id].ar && ['ran', 'started'].includes(t.strength));
    assert.ok(check.sources.length >= 2 && check.sources.every(s => s.startsWith('https://')));
  }
});
test('affected: traces, versions and an absent app', () => {
  assert.ok(compareVersions('20.3155.10', '20.3155.2') > 0);
  const folder = path.join(temp, 'app');
  const check = { app: {}, folders: { test: [folder] }, traces: [{ id: 'b', file: 'started.json', strength: 'started' }, { id: 'a', file: 'ran.json', strength: 'ran' }], versions: { affected: [{ from: '2.0', to: '2.5' }] } };
  const run = version => runCheck(check, { version, system: 'test' }).result;
  assert.equal(run(null), 'not-installed');
  assert.equal(run('2.5.0'), 'version');
  assert.equal(run('2.5.1'), 'nothing-found');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'started.json'), '');
  assert.equal(run('3.0'), 'started');
  fs.writeFileSync(path.join(folder, 'ran.json'), '');
  assert.equal(run('3.0'), 'ran');
});
