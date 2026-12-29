// Writes the report. The full page is for the owner. The shared page and the message hold numbers only.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from '../lib/system.mjs';
import { summarize } from '../inspect/collect.mjs';
import { coverage, findProblems } from '../inspect/problems.mjs';
import { WORDS, message } from './words.mjs';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const { version, homepage = null } = JSON.parse(read('../../package.json'));

export const forSharing = result => ({ version, link: homepage, date: result.date.slice(0, 10), system: result.system, summary: summarize(result.items, Date.parse(result.date)), problems: findProblems(result), coverage: coverage(result) });

/** Text from other programs is placed in the page as data. "<" is escaped so that it can never end the script element. */
const embed = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

export function renderPage(data, lang) {
  const parts = {
    LANG: lang, DIR: WORDS[lang].dir, TITLE: WORDS[lang].title, STYLE: read('./page/page.css'),
    DATA: embed({ ...data, lang }), WORDS: read('./words.mjs').replace(/^export /gm, ''), SCRIPT: read('./page/shared.js') + read('./page/page.js'),
  };
  return read('./page/page.html').replace(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
}

export function saveReport(result, lang) {
  const dir = dataDir('reports', result.date.slice(0, 19).replace(/[T:]/g, '-') + (result.items ? '' : '-watch'));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const write = (name, text) => { const file = path.join(dir, name); fs.writeFileSync(file, text, { mode: 0o600 }); return file; };
  const shared = result.items ? forSharing(result) : null;
  const text = shared && message(lang, shared.summary, homepage, shared.problems, shared.coverage);
  if (shared) { write('share.html', renderPage(shared, lang)); write('message.txt', text + '\n'); }
  write('report.json', JSON.stringify(result, null, 2));
  return { dir, text, report: write('report.html', renderPage({ version, link: homepage, ...result, summary: shared?.summary, problems: shared?.problems, coverage: shared?.coverage }, lang)) };
}
