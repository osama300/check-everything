// Looks inside a program's files for names that show which personal data it can reach.
// Reads files only. Never runs the program and never uses the network.
import fs from 'node:fs';
import path from 'node:path';
import { list } from '../lib/system.mjs';
import { printable, redact } from '../lib/redact.mjs';
import { createHiddenSearch } from './hidden.mjs';

const { rules, readsNearby } = JSON.parse(fs.readFileSync(new URL('../../rules/data.json', import.meta.url), 'utf8'));
const RULES = rules.map(r => ({ data: r.data, patterns: r.patterns.map(p => new RegExp(p, 'g')) }));
const ANY = new RegExp(rules.flatMap(r => r.patterns).map(p => `(?:${p})`).join('|')); // most files fail this one test, which keeps the scan fast
const READS = new RegExp(readsNearby, 'i');

// Names from the code of known stories, so that the installed version itself is searched and not only its version number.
const CHECKS = new URL('../../checks/', import.meta.url);
const STORIES = fs.readdirSync(CHECKS).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(new URL(f, CHECKS), 'utf8'))).filter(c => c.code);

const PICTURES = /\.(png|jpe?g|gif|webp|avif|ico|icns|woff2?|ttf|otf|mp[34]|m4a|mov|ogg|wav|webm|car|heic|tiff?)$/i;
const ARCHIVES = /\.(zip|jar|gz|tgz|xz|zst|br|bz2|7z|rar|dmg|whl|aar|apk|ipa|nupkg)$/i;
// A browser engine contains nearly every name by itself, which says nothing about the app that ships it.
const ENGINE = /(?:^|\/)(?:Electron Framework|Chromium Embedded Framework|QtWebEngineCore|libcef\.(?:so|dll)|[^/]+ Framework\.framework\/Versions\/\d+(?:\.\d+){2,3}\/[^/]+ Framework)$/;

const CHUNK = 32 * 2 ** 20;
const OVERLAP = 512;
const MAX_FILE = 1.5 * 2 ** 30;
const MAX_PROGRAM = 3 * 2 ** 30;

/** 'comment', 'named' (the name is there) or 'reads' (a call that reads files or system values is next to it). */
export function gradeMatch(text, at, length) {
  const before = text.slice(0, at);
  const line = before.slice(before.lastIndexOf('\n') + 1);
  const inComment = /(^|[^:"'`])\/\/[^\n]*$/.test(line) || /^\s*\*/.test(line) || before.lastIndexOf('/*') > before.lastIndexOf('*/');
  if (inComment) return 'comment';
  return READS.test(text.slice(Math.max(0, at - 160), at + length + 60)) ? 'reads' : 'named';
}

/** Files inside an Electron archive, without unpacking it to disk. */
function* readAsar(file, prefix) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const base = 8 + head.readUInt32LE(4);
    const length = head.readUInt32LE(12);
    if (length > fs.fstatSync(fd).size) throw new Error('not a readable asar archive');
    const index = Buffer.alloc(length);
    fs.readSync(fd, index, 0, length, 16);
    yield* walk(JSON.parse(index.toString('utf8')), prefix);

    function* walk(node, at) {
      for (const [name, entry] of Object.entries(node.files || {})) {
        const full = `${at}/${name}`;
        if (entry.files) yield* walk(entry, full);
        else if (entry.offset !== undefined && !entry.unpacked && !PICTURES.test(name)) {
          const content = Buffer.alloc(entry.size);
          fs.readSync(fd, content, 0, entry.size, base + Number(entry.offset));
          yield [full, content];
        }
      }
    }
  } finally { fs.closeSync(fd); }
}

/** Every file worth reading below a folder. What is left out is counted in `unseen`. */
function* readProgram(root, unseen, progress, rel = '') {
  if (!rel && fs.statSync(root).isFile()) { yield* readOne(root, path.basename(root)); return; }
  for (const entry of list(path.join(root, rel))) {
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) yield* readProgram(root, unseen, progress, name);
    else if (entry.isFile() && !PICTURES.test(name)) yield* readOne(path.join(root, name), name);
  }

  function* readOne(file, name) {
    if (ARCHIVES.test(name)) { unseen.archives++; return; }
    if (ENGINE.test(name)) { unseen.engine = true; return; }
    if (progress.bytes > MAX_PROGRAM) { unseen.partial = true; return; }
    try {
      if (name.endsWith('.asar')) yield* readAsar(file, name);
      else if (fs.statSync(file).size > MAX_FILE) unseen.unread++;
      else yield [name, fs.readFileSync(file)];
    } catch { unseen.unread++; }
  }
}

function searchText(text, file, findings) {
  if (!ANY.test(text)) return;
  for (const { data, patterns } of RULES) for (const pattern of patterns) {
    pattern.lastIndex = 0;
    for (let n = 0, m; n < 40 && (m = pattern.exec(text)); n++) {
      const from = Math.max(0, m.index - 240);
      const grade = gradeMatch(text.slice(from, m.index + m[0].length + 240), m.index - from, m[0].length);
      if (grade === 'comment') continue;
      const known = (findings[data] ??= {})[m[0]];
      if (known && (known.grade === 'reads' || grade === 'named')) continue;
      // The evidence is text written by the program's maker. It is shown as data and never followed as an instruction.
      findings[data][m[0]] = { grade, file, evidence: redact(printable(text.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90))) };
    }
  }
}

export function inspectCode(roots) {
  const findings = {};
  const stories = {};
  const hidden = createHiddenSearch();
  const unseen = { archives: 0, unread: 0, engine: false, partial: false };
  const progress = { files: 0, bytes: 0 };
  for (const root of [roots].flat()) for (const [file, content] of readProgram(root, unseen, progress)) {
    progress.files++;
    progress.bytes += content.length;
    const wide = /^(?:MZ|\xff\xfe|\xfe\xff)/.test(content.toString('latin1', 0, 2)); // Windows programs store text as UTF-16
    for (let at = 0; at < content.length; at += CHUNK) {
      const text = content.toString('latin1', at, Math.min(content.length, at + CHUNK + OVERLAP));
      if (!at) hidden.look(file, content, text);
      for (const { id, code } of STORIES) { const name = !stories[id] && code.find(c => text.includes(c)); if (name) stories[id] = { name, file }; }
      searchText(text, file, findings);
      if (wide && text.includes('\0')) searchText(text.replaceAll('\0', ''), file, findings);
    }
  }
  return { findings, stories, hidden: hidden.result(), unseen, ...progress };
}
