// Runs in the background during a watch. Takes a small sample every few seconds and writes one line per minute.
// It records which program was active, how much it sent and to how many servers. Never the content.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run } from '../lib/system.mjs';
import { platform } from '../platform/index.mjs';
import { WORDS } from '../report/words.mjs';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const AWAY_AFTER = 5 * 60; // seconds without keyboard or mouse

/** Turns running totals into "how much since last time". A total that shrinks means the counter started again. */
export function createDelta() {
  let before = null;
  return rows => {
    const now = new Map(rows.map(r => [r.key, r]));
    const changes = [];
    for (const [key, row] of now) {
      const old = before?.get(key);
      const reset = old && (row.sent < old.sent || row.received < old.received);
      const base = old && !reset ? old : { sent: 0, received: 0 };
      // Totals that existed before the watch began are not part of it.
      if (before) changes.push({ ...row, sent: row.sent - base.sent, received: row.received - base.received });
    }
    before = now;
    return changes.filter(c => c.sent || c.received);
  };
}

export function createMinute(at) {
  const programs = new Map();
  const live = new Map();
  let awaySamples = 0;
  let samples = 0;
  const nameOf = row => {
    const id = row.path ? platform.rootOf(row.path) : row.name || 'unknown';
    return { id, name: id.endsWith('.app') ? path.basename(id, '.app') : row.name || path.basename(id) };
  };
  const entry = row => {
    const { id, name } = nameOf(row);
    if (!programs.has(id)) programs.set(id, { id, name, system: platform.isSystem(row.path), sent: 0, received: 0, servers: new Set() });
    return programs.get(id);
  };
  return {
    add({ idle, peers, live: active }, changes) {
      samples++;
      if (idle !== null && idle >= AWAY_AFTER) awaySamples++;
      for (const row of changes) { const p = entry(row); p.sent += row.sent; p.received += row.received; }
      for (const row of peers) if (row.path || row.name) entry(row).servers.add(row.address);
      for (const row of active) live.set(`${nameOf(row).id}|${row.data}`, { ...nameOf(row), data: row.data, start: row.start });
    },
    line: () => ({ at, away: samples ? awaySamples * 2 > samples : false, programs: [...programs.values()].map(p => ({ ...p, servers: [...p.servers] })), live: [...live.values()] }),
  };
}

function tellPerson(lang) {
  const text = `${WORDS[lang === 'ar' ? 'ar' : 'en'].cli.watchDone}: check-everything watch report`;
  if (process.platform === 'darwin') run('osascript', ['-e', `display notification ${JSON.stringify(text)} with title "Check Everything"`]);
  else if (process.platform === 'linux') run('notify-send', ['Check Everything', text]);
}

async function record(dir) {
  const file = name => path.join(dir, name);
  const info = JSON.parse(fs.readFileSync(file('watch.json'), 'utf8'));
  const update = fields => { Object.assign(info, fields); fs.writeFileSync(file('watch.json'), JSON.stringify(info, null, 2), { mode: 0o600 }); };
  const append = (name, value) => fs.appendFileSync(file(name), JSON.stringify(value) + '\n', { mode: 0o600 });
  update({ pid: process.pid });

  const delta = createDelta();
  let readUntil = info.started;
  const readHistory = since => { for (const use of platform.history(since, { requests: true }).uses) append('uses.jsonl', use); };
  let stop = false;
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => { stop = true; });
  const stopped = () => stop || Date.now() >= info.until || fs.existsSync(file('stop'));

  while (!stopped()) {
    const at = Date.now();
    const minute = createMinute(at);
    while (!stopped() && Date.now() < at + MINUTE) {
      try { const now = platform.sample(); minute.add(now, now.traffic ? delta(now.traffic) : []); } catch { /* one missed sample does not end the watch */ }
      const pause = Date.now() + platform.every * 1000;
      while (!stopped() && Date.now() < pause) await new Promise(r => setTimeout(r, 1000));
    }
    append('minutes.jsonl', minute.line());
    if (Date.now() - readUntil >= HOUR) { const since = readUntil; readUntil = Date.now(); readHistory(since); }
  }
  readHistory(readUntil);
  const { traffic } = platform.name === 'Windows' ? platform.history(info.started) : { traffic: null };
  update({ ended: Math.min(Date.now(), info.until + MINUTE), traffic, done: true });
  if (!fs.existsSync(file('stop'))) tellPerson(info.lang);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await record(process.argv[2]);
