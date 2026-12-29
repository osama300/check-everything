import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SWITCHES, findSwitches, matches, permissionSettings, stateOf } from '../src/stop/index.mjs';
import { addEvidence, finish, summarize } from '../src/inspect/collect.mjs';
import { planOff, setValue, turnOff } from '../src/stop/apply.mjs';
import { explain, kindOf } from '../src/record/explain.mjs';
import { createInspector } from '../src/record/inspect.mjs';
import { WORDS, card } from '../src/report/words.mjs';

const text = { en: 'a', ar: 'a' };
const example = { id: 'x', program: 'X', match: { names: ['X App'], commands: ['x'] }, stops: text, steps: { en: ['a'], ar: ['a'] }, source: 'https://x.example', checked: '2026-12-29' };

test('every switch is complete, in both languages, with an official source', () => {
  assert.equal(new Set(SWITCHES.map(s => s.id)).size, SWITCHES.length);
  for (const s of SWITCHES) {
    assert.ok(s.stops.en && s.stops.ar && s.steps.en.length && s.steps.en.length === s.steps.ar.length, s.id);
    assert.ok(!s.keeps || (s.keeps.en && s.keeps.ar), s.id);
    assert.ok(s.source.startsWith('https://') && /^\d{4}-\d\d-\d\d$/.test(s.checked), s.id);
    assert.ok(Object.values(s.match).some(list => list.length), s.id);
    for (const f of s.state?.json || []) assert.ok(/^(?:~|%APPDATA%)\//.test(f.file) && f.path.length && f.off.length, s.id);
  }
});
test('a switch belongs to the right program', () => {
  assert.ok(matches(example, { kind: 'app', name: 'x app' }));
  assert.ok(matches(example, { kind: 'agent', name: 'other', command: 'x' }));
  assert.ok(!matches(example, { kind: 'agent', name: 'X App', command: 'y' }), 'an agent is found by its command');
  assert.ok(!matches(example, { kind: 'app', name: 'X App Helper' }));
  assert.deepEqual(findSwitches([{ kind: 'app', name: 'X App' }], 'macOS', [example, { ...example, id: 'sys', match: { systems: ['Windows'] } }]).map(s => [s.id, s.programs]), [['x', ['X App']]]);
});
test('"off" is said only when a setting shows it', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-stop-'));
  const file = path.join(temp, 'settings.json');
  fs.writeFileSync(file, '{"telemetry":{"enabled":false}}');
  const state = { env: [{ name: 'X_OFF', off: ['1'] }], json: [{ file, path: ['telemetry', 'enabled'], off: [false] }] };
  assert.equal(stateOf({ state }, {}), 'off');
  assert.equal(stateOf({ state: { env: state.env } }, { X_OFF: '1' }), 'off');
  assert.equal(stateOf({ state: { env: state.env } }, { X_OFF: '0' }), null);
  assert.equal(stateOf({ state: { json: [{ ...state.json[0], file: '/missing' }] } }, {}), null);
  assert.equal(stateOf({}, {}), null);
  fs.rmSync(temp, { recursive: true, force: true });
});

const items = () => {
  const list = ['Meet', 'Named', 'Asks', 'Quiet'].map(name => ({ kind: 'app', name, data: {} }));
  addEvidence(list[0], 'camera', 'used', { source: 'system', last: 1000, times: 1 });
  addEvidence(list[1], 'device', 'named', { source: 'code', grade: 'named' });
  addEvidence(list[2], 'camera', 'can', { source: 'declared' });
  return finish(list);
};
test('a name in the code is never counted', () => {
  const s = summarize(items(), 2000);
  assert.deepEqual(s.data.map(d => d.type), ['camera']);
  assert.deepEqual([s.levels.named, s.levels.none, s.sensors], [1, 1, { used: 1, can: 2 }]);
});
test('the picture counts what can reach data, and shows recorded use only when there is some', () => {
  const s = summarize(items(), 2000);
  const now = card('en', s);
  assert.deepEqual([now.number, now.total, now.cells[0].number, now.cells[0].used, now.problems], [2, 4, 1, true, []]);
  const later = card('en', summarize(items(), 1000 + 2 * 864e5)); // the use is older than a day
  assert.equal(later.cells[0].used, undefined);
});
test('settings are offered only where a permission was given or used', () => {
  assert.deepEqual(permissionSettings(items(), 'macOS').map(s => [s.data, s.programs]), [['camera', ['Meet']]]);
  assert.match(permissionSettings(items(), 'Windows')[0].link, /^ms-settings:/);
  assert.deepEqual(permissionSettings(items(), 'Linux'), []);
});
test('the question for an agent holds only the name, the maker and the kinds of data', () => {
  for (const lang of ['en', 'ar']) assert.match(WORDS[lang].question('Meet', 'Meet Inc.', 'x'), /Meet Inc\./);
});

test('one setting changes, and comments and all others stay', () => {
  assert.equal(setValue('', 'a.b', 'off'), '{\n  "a.b": "off"\n}\n');
  assert.equal(setValue('{ // "a": 1 {\n  "x": [1, 2], /* { */\n}', 'a', false), '{\n  "a": false, // "a": 1 {\n  "x": [1, 2], /* { */\n}');
  assert.equal(setValue('{\n\t"a": "all", // why\n\t"b": 1\n}', 'a', 'off'), '{\n\t"a": "off", // why\n\t"b": 1\n}');
  assert.equal(setValue('{"a":true}', 'a', false), '{"a":false}');
  const done = '{ "a": false }';
  assert.equal(setValue(done, 'a', false), done);
  for (const odd of ['not json', '[1]', '{"a": {"b": 1}}', '// "a": 1,\n{"b": {"a": 2}, "a": [1]}']) assert.throws(() => setValue(odd, 'a', 'off'), undefined, odd);
});
test('a switch is turned off only after everything was worked out, and the old file is kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-off-'));
  process.env.CHECK_EVERYTHING_HOME = path.join(dir, 'home');
  const [one, two] = ['one/settings.json', 'two/state.json'].map(f => path.join(dir, f));
  for (const f of [one, two]) fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(one, '{ "keep": 1 }');
  fs.writeFileSync(two, 'broken');
  const app = { kind: 'app', name: 'X App' };
  const switches = [{ ...example, apply: { closeFirst: true, changes: [{ key: 'usage', value: false, files: ['/no/such/place/a.json', one] }, { key: 'film', value: false, files: [two] }] } }];
  assert.equal(planOff({ kind: 'app', name: 'Other' }, switches), null);
  assert.equal(planOff(app, switches).already, false);
  assert.throws(() => turnOff(app, { switches, open: () => true }), /Close X App/);
  assert.throws(() => turnOff(app, { switches, open: () => false }), /cannot be read/);
  assert.equal(fs.readFileSync(one, 'utf8'), '{ "keep": 1 }'); // the first file was fine, and still nothing was written
  fs.writeFileSync(two, '{}');
  const { backup } = turnOff(app, { switches, open: () => false });
  assert.deepEqual([JSON.parse(fs.readFileSync(one, 'utf8')), JSON.parse(fs.readFileSync(two, 'utf8'))], [{ usage: false, keep: 1 }, { film: false }]);
  assert.ok(backup && fs.readdirSync(path.join(dir, 'home', 'backups')).length === 1);
  assert.equal(planOff(app, switches).already, true);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('every switch that the tool can turn off can also be tested, and says why the data is collected', () => {
  for (const s of SWITCHES.filter(x => x.apply)) assert.ok(s.test && s.why.en && s.why.ar && s.apply.changes.every(c => c.key && c.files.length), s.id);
});
test('a test is explained: receivers, kinds of events, a recording of the window, and what was not found', () => {
  const host = (name, events, addresses = ['POST /batch/']) => ({ host: name, events, bytes: 10, addresses });
  const result = { events: 6, eventNames: [{ name: 'x/tasClientFetch', times: 3 }, { name: 'cli_command', times: 1 }], hosts: [host('us.i.posthog.com', 4, ['POST /batch/', 'POST /s/']), host('odd.example', 2)], found: [{ what: 'networkCard 2' }], lookedFor: ['networkCard', 'networkCard 2', 'gitEmail', 'decoySecret'] };
  const x = explain(result);
  assert.deepEqual(x.recording, { company: 'PostHog' });
  assert.deepEqual(x.kinds, [{ kind: 'trials', n: 3 }, { kind: 'other', n: 2 }, { kind: 'usage', n: 1 }]);
  assert.deepEqual(x.to.map(t => [t.company, t.service]), [['PostHog', 'usage'], [null, 'unknown']]);
  assert.deepEqual(x.notFound, ['gitEmail']);
  assert.equal(explain({ ...result, hosts: [host('us.i.posthog.com', 4), host('odd.example', 2, ['POST /s/'])] }).recording, null);
  for (const w of Object.values(WORDS)) { assert.ok([...x.kinds.map(k => k.kind), 'errors', 'assistant', 'speed', 'setup'].every(k => w.explain.kind[k].length === 2)); assert.ok(x.to.every(t => w.explain.service[t.service])); }
  assert.equal(kindOf('monacoworkbench/startupTimeVaried'), 'speed');
});
test('events with their name one level deeper are counted', () => {
  const read = body => createInspector().request({ host: 'a', method: 'POST', url: '/', headers: {}, raw: Buffer.from(JSON.stringify(body)) });
  const deep = read({ events: [{ event_type: 'x', event_data: { event_name: 'started', client_timestamp: '2026-12-29', device_id: 'abc' } }] });
  assert.deepEqual([deep.events, deep.eventsWithDevice, Object.keys(deep.names)], [1, 1, ['started']]);
  assert.equal(read({ messages: [{ role: 'user', content: 'a' }], tools: [{ name: 'read', input_schema: { type: 'object' } }] }).events, 0);
});
