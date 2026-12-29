import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA_TYPES } from '../src/lib/data-types.mjs';
import { WORDS, countAr, formatBytes, headline } from '../src/report/words.mjs';

const temp = process.env.CHECK_EVERYTHING_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-report-'));
const { saveReport } = await import('../src/report/index.mjs');
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('both languages have the same texts', () => {
  const shape = (value, at = '') => (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).flatMap(([k, v]) => shape(v, `${at}.${k}`)) : [`${at}:${typeof value}${Array.isArray(value) ? value.length : ''}`]);
  assert.deepEqual(shape(WORDS.ar), shape(WORDS.en));
  assert.deepEqual(Object.keys(WORDS.en.data).sort(), [...DATA_TYPES].sort());
});
test('every kind of evidence has a sentence', () => {
  for (const { source } of Object.values(WORDS)) for (const kind of ['declared', 'allowed', 'code', 'system', 'watch', 'stored', 'transcript', 'remote', 'recording']) assert.equal(typeof source[kind], 'function', kind);
});
test('Arabic counting and sizes', () => {
  const words = { one: 'واحد', two: 'اثنان', few: 'برامج', many: 'برنامجًا', other: 'برنامج' };
  assert.deepEqual([1, 2, 3, 11, 100, 103].map(n => countAr(n, words)), ['واحد', 'اثنان', '3 برامج', '11 برنامجًا', '100 برنامج', '103 برامج']);
  assert.deepEqual([0, 999, 1500, 2.5e9].map(formatBytes), ['0 B', '999 B', '1.5 KB', '2.5 GB']);
  assert.match(headline('en', { total: 3, levels: { none: 2, can: 0, used: 1, sent: 0 } })[0], /^1 program on/);
});
test('the shared page holds no names, and evidence cannot break out of the page', () => {
  const evil = '</script><img src=x onerror=alert(1)>';
  const items = [{ kind: 'app', name: `Secret App ${evil}`, by: 'Secret Company', path: '/secret/path', level: 'can', data: { camera: { level: 'can', evidence: [{ level: 'can', source: 'declared' }] } } }];
  const { dir, report } = saveReport({ date: '2026-12-29T10:00:00.000Z', system: 'macOS', items, affected: [], watch: null }, 'ar');
  const page = fs.readFileSync(report, 'utf8');
  assert.ok(page.includes('Secret App') && !page.includes(evil));
  assert.match(page, /<html lang="ar" dir="rtl">/);
  assert.match(page, /default-src 'none'/);
  assert.ok(!/\{\{\w+\}\}/.test(page));
  for (const name of ['share.html', 'message.txt']) assert.ok(!/Secret App|Secret Company|secret\/path/i.test(fs.readFileSync(path.join(dir, name), 'utf8')), name);
  if (process.platform !== 'win32') assert.equal(fs.statSync(report).mode & 0o777, 0o600);
});
