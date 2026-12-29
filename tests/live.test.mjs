// The live page: who may talk to it, and how it adds things up. Uses made-up programs and opens no app.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createState, renderLive, serveLive } from '../src/live/index.mjs';
import { WORDS, testCard, testMessage } from '../src/report/words.mjs';

const at = (...parts) => path.join(path.sep, 'Apps', ...parts);
const apps = [{ name: 'One', paths: [at('One')] }, { name: 'One Plus', paths: [at('One Plus')] }];
const newState = () => createState(apps, { saved: {}, describe: a => ({ name: a.name, testable: a.name === 'One', canSwitch: true, switches: [] }) });
const seen = (id, sent, more = {}) => ({ id, name: path.basename(id), system: false, sent, received: 0, servers: [], sensors: [], ...more });
const result = (off, events) => ({ app: 'One', off, date: `2026-01-0${off ? 2 : 1}T00:00:00Z`, seconds: 45, events, eventsWithDevice: events, requests: 3, bytes: 10, hosts: [], found: [], couldNotSeeInside: [], outsideProxy: 0 });

test('what a program sends is added up under the right app', () => {
  const state = newState();
  state.see({ at: 1, measuresTraffic: true, programs: [seen(at('One', 'bin', 'helper'), 5), seen(at('One Plus'), 7), seen(at('Other'), 1), seen(at('sys'), 9, { system: true })] });
  state.see({ at: 2, measuresTraffic: true, programs: [seen(at('One'), 3)] });
  const rows = Object.fromEntries(state.view().programs.map(p => [p.name, [p.now, p.sent]]));
  assert.deepEqual(rows, { One: [3, 8], 'One Plus': [0, 7], Other: [0, 1] });
});
test('a new test before the switch clears the old one after it', () => {
  const state = newState();
  const tests = () => state.view().programs.find(p => p.name === 'One').tests;
  state.keep(result(false, 9)); state.keep(result(true, 0));
  assert.deepEqual([tests().on.events, tests().off.events], [9, 0]);
  state.keep(result(false, 8));
  assert.deepEqual([tests().on.events, tests().off], [8, null]);
});

const call = (port, address, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  http.request({ host: '127.0.0.1', port, path: address, method, headers, agent: false }, answer => { let text = ''; answer.on('data', d => { text += d; }).on('end', () => resolve({ code: answer.statusCode, text, headers: answer.headers })); }).on('error', reject).end(body);
});
test('only the page itself can read the state or start a test', async () => {
  const started = [];
  const page = await serveLive({ state: newState(), sample: false, test: async (app, { off, onRow }) => { started.push([app.name, off]); onRow({ host: 'a.test', at: Date.now(), events: 2, eventsWithDevice: 1, bytes: 5, names: { x: 2 } }); return result(off, 2); } });
  const good = { 'x-secret': page.secret };
  const id = at('One');
  assert.equal((await call(page.port, '/state')).code, 403);
  assert.equal((await call(page.port, '/state', { headers: { 'x-secret': 'wrong' } })).code, 403);
  assert.equal((await call(page.port, '/state', { headers: { ...good, host: 'evil.test' } })).code, 403);
  assert.equal((await call(page.port, '/test', { method: 'POST', body: JSON.stringify({ id }) })).code, 403);
  assert.equal((await call(page.port, '/constructor', { method: 'POST', headers: good, body: '{}' })).code, 404);
  assert.equal((await call(page.port, '/test', { method: 'POST', headers: good, body: '{"id":"/bin/sh"}' })).code, 400);
  assert.deepEqual(started, []);
  const first = await call(page.port, '/');
  assert.ok(!first.text.includes(page.secret), 'the page does not hold the secret');
  assert.equal(first.headers['access-control-allow-origin'], undefined);
  assert.equal((await call(page.port, '/test', { method: 'POST', headers: good, body: JSON.stringify({ id, off: true }) })).code, 200);
  await new Promise(r => setTimeout(r, 20));
  const state = JSON.parse((await call(page.port, '/state', { headers: good })).text);
  assert.deepEqual([started, state.run.running, state.run.events, state.programs.find(p => p.name === 'One').tests.off.events], [[['One', true]], false, 2, 2]);
  await page.close();
});
test('the page loads nothing from elsewhere, in both languages', () => {
  for (const lang of ['en', 'ar']) { const html = renderLive(lang); assert.ok(!/\{\{\w+\}\}/.test(html)); assert.ok(!/<(?:link|img|script)[^>]+(?:src|href)=/i.test(html)); assert.match(html, /default-src 'none'; connect-src 'self'/); }
  const shape = x => (x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)])) : typeof x);
  assert.deepEqual(shape(WORDS.ar.live), shape(WORDS.en.live));
});
test('the picture of a test says what was counted', () => {
  assert.deepEqual([testCard('en', 'One', result(false, 1331), result(true, 0), 'events')].map(c => [c.before, c.after, c.beforeText]), [[1331, 0, 'events sent in 45 seconds']]);
  assert.match(testMessage('en', 'One', result(false, 1331), result(true, 0), 'events'), /1,331 events sent in 45 seconds\.\n0 after/);
  assert.equal(testCard('ar', 'One', result(false, 3), null, 'requests').after, null);
});
test('a helper that leaves the app is stopped too, and others are not', { skip: process.platform === 'win32' }, async () => {
  const { spawn } = await import('node:child_process');
  const { stopLeftovers } = await import('../src/test/index.mjs');
  const helper = name => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)', '--', `--database=/x/${name}/data`], { detached: true, stdio: 'ignore' });
  const [mine, other] = [helper('check-everything-app-aaa111'), helper('check-everything-app-bbb222')];
  const ended = new Promise(r => mine.once('exit', (code, signal) => r(signal)));
  await new Promise(r => setTimeout(r, 200));
  stopLeftovers('/x/check-everything-app-aaa111');
  assert.equal(await ended, 'SIGKILL');
  assert.equal(other.exitCode ?? other.signalCode, null);
  other.kill('SIGKILL');
});
test('turning a switch off for real needs the secret and a known app', async () => {
  const changed = [];
  const page = await serveLive({ state: newState(), sample: false, apply: app => { if (changed.length) throw new Error('Close One first.'); changed.push(app.name); } });
  const off = (id, headers = { 'x-secret': page.secret }) => call(page.port, '/off', { method: 'POST', headers, body: JSON.stringify({ id }) });
  assert.equal((await off(at('One'), {})).code, 403);
  assert.equal((await off('/bin/sh')).code, 400);
  assert.deepEqual(changed, []);
  assert.equal((await off(at('One'))).code, 200);
  assert.deepEqual(changed, ['One']);
  const refused = await off(at('One'));
  assert.equal(refused.code, 400);
  assert.match(refused.text, /Close One first/);
  await page.close();
});
test('planted files, system commands and sealed answers are noticed', { skip: process.platform === 'win32' }, async () => {
  const [fs, os, { execFileSync }] = [(await import('node:fs')).default, (await import('node:os')).default, await import('node:child_process')];
  const { ASKS, describeTraps, plantFiles, watchCommands } = await import('../src/test/traps.mjs');
  const { findProblems } = await import('../src/inspect/problems.mjs');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ce-traps-it's-"));
  try {
    const files = plantFiles(profile);
    const commands = watchCommands(profile);
    assert.deepEqual([files.opened() || [], commands.asked()], [[], []]);
    assert.equal(new Set(Object.values(files.values)).size, 4);
    const run = text => execFileSync('sh', ['-c', text], { env: { HOME: path.join(profile, 'home'), PATH: commands.folder + path.delimiter + process.env.PATH } }).toString().trim();
    assert.equal(run('uname'), execFileSync('uname').toString().trim()); // the real command still answers
    run('cat "$HOME/.ssh/id_ed25519"; id; ps -p 1 || true');
    const rows = [{ fields: ['a', 'grant.device_check_token', 'data[].device_id', 'push.device_token'] }];
    const seen = describeTraps(files, commands, rows);
    if (seen.openedFiles) assert.deepEqual(seen.openedFiles, ['sshKey']);
    assert.deepEqual([seen.askedSystem, seen.sealed], [['id', 'ps', 'uname'], ['device_check_token']]);
    fs.readFileSync(path.join(profile, 'home', '.aws', 'credentials'));
    fs.readFileSync(path.join(profile, 'other', '.aws', 'credentials')); // a virus scanner reads both
    assert.ok(!files.opened()?.includes('cloudKey'));

    const date = new Date().toISOString();
    const kinds = more => findProblems({ date, tests: { A: { on: { date, seconds: 45, found: [], ...more } } } }).map(p => [p.kind, p.level]);
    assert.deepEqual(kinds({ openedFiles: [], askedSystem: ['id', 'ps', 'uname'], sealed: [] }), []);
    assert.deepEqual(kinds({ openedFiles: ['sshKey'] }), [['opened', 2]]);
    assert.deepEqual(kinds({ sealed: ['device_check_token'] }), [['sealed', 2]]);
    assert.deepEqual(kinds({ askedSystem: ['id', 'ps', 'uname', 'ioreg'] }), [['asks', 2]]);
    assert.deepEqual(kinds({ found: [{ what: 'decoyFile 2' }], openedFiles: ['cloudKey'] }), [['secret', 3]]);
    for (const { x, w } of Object.values(WORDS).map(w => ({ w, x: w.explain }))) assert.ok(Object.keys(x.files).length === 4 && w.dangers);
    assert.equal(new Set(Object.values(ASKS)).size, 6);
  } finally { fs.rmSync(profile, { recursive: true, force: true }); }
});
test('a finding stays while the version is the same', async () => {
  const { latestTests } = await import('../src/test/index.mjs');
  const film = [{ host: 'us.i.posthog.com', bytes: 9, events: 0, addresses: ['POST /s/'] }];
  const one = (day, version, hosts) => ({ ...result(false, 1), date: `2026-01-0${day}T00:00:00Z`, version, hosts, eventNames: [] });
  assert.ok(latestTests([one(2, '1', []), one(1, '1', film)]).One.on.explained.recording);
  assert.equal(latestTests([one(2, '2', []), one(1, '1', film)]).One.on.explained.recording, null);
});
