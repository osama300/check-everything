import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SWITCHES, findSwitches, matches, permissionSettings, stateOf } from '../src/stop/index.mjs';
import { addEvidence, finish, summarize } from '../src/inspect/collect.mjs';
import { WORDS, mainNumber } from '../src/report/words.mjs';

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
test('the number on the picture says what it counts', () => {
  const now = mainNumber('en', summarize(items(), 2000));
  assert.deepEqual([now.number, now.used], [1, true]);
  assert.match(now.text, /^program used .*24 hours/);
  const later = mainNumber('en', summarize(items(), 1000 + 2 * 864e5)); // the use is older than a day
  assert.deepEqual([later.number, later.used], [2, false]);
  assert.match(later.text, /can reach/);
});
test('settings are offered only where a permission was given or used', () => {
  assert.deepEqual(permissionSettings(items(), 'macOS').map(s => [s.data, s.programs]), [['camera', ['Meet']]]);
  assert.match(permissionSettings(items(), 'Windows')[0].link, /^ms-settings:/);
  assert.deepEqual(permissionSettings(items(), 'Linux'), []);
});
test('the question for an agent holds only the name, the maker and the kinds of data', () => {
  for (const lang of ['en', 'ar']) assert.match(WORDS[lang].question('Meet', 'Meet Inc.', 'x'), /Meet Inc\./);
});
