// Starts, stops and sums up a watch. Needs no administrator rights.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dataDir, list, readJson, readText } from '../lib/system.mjs';
import { platform } from '../platform/index.mjs';

const HOUR = 3_600_000;
const watches = () => list(dataDir('watch')).filter(e => e.isDirectory()).map(e => dataDir('watch', e.name)).sort();
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };
const lines = file => readText(file, 2 ** 28).split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } }); // a line cut off by a power loss is skipped

/** "24h", "90m" or "2d" in milliseconds. */
export function parseDuration(text) {
  const [, n, unit] = /^(\d+(?:\.\d+)?)\s*(m|h|d)$/i.exec(text || '') || [];
  const ms = Number(n) * { m: 60_000, h: HOUR, d: 24 * HOUR }[unit?.toLowerCase()];
  if (!ms || ms < 60_000 || ms > 7 * 24 * HOUR) throw new Error('Give a time between 1m and 7d, for example 24h.');
  return ms;
}

export function currentWatch() {
  for (const dir of watches().reverse()) {
    const info = readJson(path.join(dir, 'watch.json'));
    if (info && !info.done && info.pid && alive(info.pid)) return { dir, ...info };
  }
  return null;
}
export function startWatch(duration, lang = 'en') {
  if (currentWatch()) throw new Error('A watch is already running. Use "watch status" or "watch stop".');
  const started = Date.now();
  const dir = dataDir('watch', new Date(started).toISOString().slice(0, 19).replace(/[T:]/g, '-'));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const info = { started, until: started + parseDuration(duration), system: platform.name, lang };
  fs.writeFileSync(path.join(dir, 'watch.json'), JSON.stringify(info), { mode: 0o600 });
  const recorder = spawn(process.execPath, [fileURLToPath(new URL('./recorder.mjs', import.meta.url)), dir], { detached: true, stdio: 'ignore', windowsHide: true });
  recorder.unref();
  fs.writeFileSync(path.join(dir, 'watch.json'), JSON.stringify({ ...info, pid: recorder.pid }), { mode: 0o600 });
  return { dir, ...info };
}
/** Asks the recorder to finish, and waits while it reads the last part of the system record. */
export async function stopWatch(wait = 60_000) {
  const watch = currentWatch();
  if (!watch) throw new Error('No watch is running.');
  fs.writeFileSync(path.join(watch.dir, 'stop'), '');
  for (const end = Date.now() + wait; Date.now() < end && currentWatch();) await new Promise(r => setTimeout(r, 300));
  return watch.dir;
}

/** The latest watch with something in it, finished or still running. */
export function latestWatch() {
  for (const dir of watches().reverse()) {
    const info = readJson(path.join(dir, 'watch.json'));
    const minutes = lines(path.join(dir, 'minutes.jsonl'));
    if (info && minutes.length) return summarizeWatch(info, minutes, lines(path.join(dir, 'uses.jsonl')));
  }
  return null;
}

export function summarizeWatch(info, minutes, uses = []) {
  const programs = new Map();
  // By name, because an update or a second copy of a program has another folder.
  const get = ({ id, name, system = false }) => {
    if (!programs.has(name)) programs.set(name, { id, name, system, sent: 0, received: 0, sentAway: 0, servers: new Set(), uses: new Map() });
    return programs.get(name);
  };
  const hours = Array.from({ length: Math.max(1, Math.ceil(((info.ended || Date.now()) - info.started) / HOUR)) }, (_, i) => ({ at: info.started + i * HOUR, sent: 0, awayMinutes: 0, minutes: 0 }));

  const addUse = (program, data, first, last, times) => {
    const use = program.uses.get(data) || { data, first, last, times: 0 };
    program.uses.set(data, { data, first: Math.min(use.first, first), last: Math.max(use.last, last), times: use.times + times });
  };
  const seen = new Map(); // so that a sensor in use for ten minutes counts as one use, not ten
  for (const minute of minutes) {
    const hour = hours[Math.min(hours.length - 1, Math.floor((minute.at - info.started) / HOUR))];
    hour.minutes++;
    if (minute.away) hour.awayMinutes++;
    for (const p of minute.programs) {
      const program = get(p);
      program.sent += p.sent;
      program.received += p.received;
      if (minute.away) program.sentAway += p.sent;
      p.servers.forEach(s => program.servers.add(s));
      hour.sent += p.sent;
    }
    for (const use of minute.live) {
      const key = `${use.id}|${use.data}`;
      const isNew = use.start ? seen.get(key) !== use.start : !(minute.at - seen.get(key) < 150_000);
      addUse(get(use), use.data, use.start || minute.at, minute.at, isNew ? 1 : 0);
      seen.set(key, use.start || minute.at);
    }
  }
  for (const t of info.traffic || []) { const p = get(t); p.sent += t.sent; p.received += t.received; }
  for (const use of uses) addUse(get({ id: use.path ? platform.rootOf(use.path) : use.id, name: use.name }), use.data, use.first, use.last, use.times);

  const all = [...programs.values()].map(p => ({ ...p, servers: p.servers.size, uses: [...p.uses.values()] }));
  const own = all.filter(p => !p.system).sort((a, b) => b.sent - a.sent);
  return {
    started: info.started, ended: info.ended || null, running: !info.done && !!info.pid && alive(info.pid), watchedMinutes: minutes.length, awayMinutes: minutes.filter(m => m.away).length,
    measuresTraffic: platform.name !== 'Windows' || !!info.traffic, hours, programs: own, systemSent: all.filter(p => p.system).reduce((n, p) => n + p.sent, 0),
  };
}
