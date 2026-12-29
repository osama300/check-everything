// Planted programs with known answers. Offline mode is used, so nothing leaves the computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const temp = process.env.CHECK_EVERYTHING_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-record-'));
const { record, recordings, removeValues } = await import('../src/record/index.mjs');
const { collectIdentity } = await import('../src/record/identity.mjs');
const { which } = await import('../src/lib/system.mjs');
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));

const PROGRAM = fileURLToPath(new URL('./planted-program.mjs', import.meta.url));
const EXPECTED = {
  clean: null, lookalike: null, plain: 'currentFolder plain', hash: 'currentFolder sha256 hash', 'nested-base64': 'currentFolder plain', gzip: 'currentFolder plain', header: 'currentFolder plain',
  address: 'currentFolder plain', 'path-as-field-name': 'currentFolder plain', 'path-in-address': 'currentFolder plain', environment: 'decoySecret plain',
  'salted-hash': null, // a known limit: a salted hash cannot be matched
};

test('what a program sends', { skip: !which('mitmdump') && 'mitmproxy is not installed' }, async t => {
  for (const [mode, expected] of Object.entries(EXPECTED)) await t.test(mode, async () => {
    const report = await record([process.execPath, PROGRAM, mode], { offline: true });
    const found = report.found.map(f => `${f.what} ${f.form}`);
    assert.equal(report.requests, 1);
    if (expected) assert.ok(found.includes(expected), found.join(', ')); else assert.deepEqual(found, []);
  });
  const saved = JSON.stringify(recordings());
  for (const value of collectIdentity().hide.filter(v => v.length >= 5)) assert.ok(!saved.includes(value), 'a saved report holds a private value');
});
test('private values are removed wherever they are', () => assert.deepEqual(removeValues({ 'a/Secret1': ['x SECRET1', { b: 'secret1' }] }, ['Secret1']), { 'a/{hidden}': ['x SECRET1', { b: '{hidden}' }] }));
