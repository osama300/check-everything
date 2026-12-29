// Turns a maker's own switch off for real, when the person asks for it. Only that setting changes, and a copy of the old file is kept.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, exists, parseJson, readJson, realPath, run, tidy } from '../lib/system.mjs';
import { readSettings } from '../setup/index.mjs';
import { SWITCHES, fullPath, matches } from './index.mjs';

/** Puts one top-level setting into the text of a settings file. Comments and the order of the file stay as they are. */
export function setValue(text, key, value) {
  const old = parseJson(text.trim() || '{}');
  if (!old || typeof old !== 'object' || Array.isArray(old)) throw new Error('The settings file cannot be read, so nothing was changed.');
  if (old[key] === value) return text;
  const [name, wanted] = [JSON.stringify(key), JSON.stringify(value)];
  const empty = !Object.keys(old).length;
  let next;
  if (Object.hasOwn(old, key)) next = text.replace(new RegExp(`(^|[{,\\n]\\s*)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s*:\\s*)(?:"(?:[^"\\\\]|\\\\.)*"|true|false|null|-?[\\d.]+)`), (_, before, colon) => `${before}${name}${colon}${wanted}`);
  else if (empty && !/\/[/*]/.test(text)) next = `{\n  ${name}: ${wanted}\n}\n`;
  else {
    const at = text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, c => ' '.repeat(c.length)).indexOf('{') + 1; // a brace inside a comment does not count
    const indent = /\n([ \t]+)"/.exec(text)?.[1] || '  ';
    next = `${text.slice(0, at)}\n${indent}${name}: ${wanted}${empty ? '' : ','}${text.slice(at)}`;
  }
  const check = parseJson(next);
  // Every other setting has to be exactly as it was.
  if (!check || check[key] !== value || JSON.stringify({ ...check, [key]: 0 }, Object.keys({ ...check, [key]: 0 }).sort()) !== JSON.stringify({ ...old, [key]: 0 }, Object.keys({ ...old, [key]: 0 }).sort())) throw new Error('The settings file has an unusual form, so nothing was changed.');
  return next;
}

const fileFor = files => files.map(fullPath).find(f => path.isAbsolute(f) && exists(path.dirname(path.dirname(f))));

/** What would be changed for an app. Nothing is written here. */
export function planOff(app, switches = SWITCHES) {
  const official = switches.find(s => s.apply && matches(s, app));
  if (!official) return null;
  const changes = official.apply.changes.map(({ key, value, files }) => { const file = fileFor(files); return file && { file: tidy(file), key, value }; });
  if (!changes.every(Boolean)) return null;
  return { app: app.name, id: official.id, changes, closeFirst: !!official.apply.closeFirst, already: changes.every(c => readJson(fullPath(c.file))?.[c.key] === c.value) };
}

/** An app that is open can write its old settings back. */
function isOpen(app) {
  if (process.platform === 'win32') return false; // the page and the command say it in words there
  return run('ps', ['-axww', '-o', 'command=']).split('\n').some(line => app.paths?.some(p => line.startsWith(p + path.sep)));
}

export function turnOff(app, { switches = SWITCHES, now = new Date(), open = isOpen } = {}) {
  const plan = planOff(app, switches);
  if (!plan) throw new Error(`The switch of ${app.name} can only be turned off inside the app.`);
  if (plan.already) return { ...plan, backup: null };
  if (plan.closeFirst && open(app)) throw new Error(`Close ${app.name} first, and try again. Nothing was changed.`);
  // Everything is worked out before anything is written.
  const work = plan.changes.map(c => { const file = realPath(fullPath(c.file)); return { file, text: setValue(readSettings(file), c.key, c.value) }; });
  const folder = dataDir('backups', `${now.toISOString().slice(0, 23).replace(/[T:.]/g, '-')}-${plan.id}`);
  let backup = null;
  for (const { file, text } of work) {
    if (exists(file)) {
      fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
      fs.copyFileSync(file, path.join(folder, path.basename(file)));
      backup = tidy(folder);
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.check-everything`;
    fs.writeFileSync(temporary, text, { mode: exists(file) ? fs.statSync(file).mode : 0o600 });
    fs.renameSync(temporary, file);
  }
  return { ...plan, already: true, backup };
}
