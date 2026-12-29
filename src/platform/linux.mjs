import fs from 'node:fs';
import path from 'node:path';
import { home, exists, list, readText, realPath, run, which } from '../lib/system.mjs';

// ---------- installed programs ----------

export function parseDesktopFile(text) {
  const value = key => new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim();
  if (value('Type') !== 'Application' || value('NoDisplay') === 'true') return null;
  const command = (value('Exec') || '').replace(/^env\s+(?:\S+=\S+\s+)*/, '');
  const program = /^"([^"]+)"|^(\S+)/.exec(command)?.slice(1).find(Boolean);
  return program ? { name: value('Name'), program } : null;
}
function apps() {
  const found = new Map();
  const add = (name, root, by = null) => { if (!found.has(root)) found.set(root, { name, paths: [root], by }); };
  for (const dir of ['/usr/share/applications', '/usr/local/share/applications', home('.local/share/applications')]) {
    for (const file of list(dir)) {
      const entry = file.name.endsWith('.desktop') && parseDesktopFile(readText(path.join(dir, file.name)));
      const program = entry && (path.isAbsolute(entry.program) ? entry.program : which(entry.program));
      if (program && exists(program)) add(entry.name, rootOf(realPath(program)));
    }
  }
  for (const base of ['/var/lib/flatpak/app', home('.local/share/flatpak/app')]) {
    for (const dir of list(base)) {
      const files = path.join(base, dir.name, 'current/active/files');
      if (exists(files)) add(dir.name, realPath(files), 'Flatpak');
    }
  }
  for (const dir of list('/snap')) {
    const files = path.join('/snap', dir.name, 'current');
    if (!/^(?:bin|bare|core\d*|snapd|gnome-.*|gtk-.*|mesa-.*)$/.test(dir.name) && exists(files)) add(dir.name, realPath(files), 'Snap');
  }
  return [...found.values()];
}
const facts = app => ({ version: null, by: app.by, declares: [] });

// ---------- access the person has granted (sandboxed programs only) ----------

const PERMISSIONS = [['devices', 'camera', 'camera'], ['devices', 'microphone', 'microphone'], ['location', 'location', 'location'], ['screenshot', 'screenshot', 'screen']];
export function parsePermissions(text, data) {
  return text.split('\n').map(line => line.split('\t').map(x => x.trim())).filter(([, , app, permission]) => app && permission && !/^(?:no|ask|NONE)$/i.test(permission) && app !== 'App')
    .map(([, , app]) => ({ id: app, data }));
}
const allowed = () => (which('flatpak') ? PERMISSIONS.flatMap(([table, id, data]) => parsePermissions(run('flatpak', ['permissions', table, id]), data)) : []);

// Linux keeps no record of past use, so only the watch can show it.
const history = () => ({ uses: [], traffic: null });

// ---------- what is happening now ----------

const processPath = pid => { try { return fs.readlinkSync(`/proc/${pid}/exe`).replace(/ \(deleted\)$/, ''); } catch { return null; } };

/** One line per connection. Programs of other users are listed without an owner. */
export function parseSs(text) {
  return text.split('\n').map(line => {
    const fields = line.trim().split(/\s+/);
    const address = /^\[?(.+?)\]?(?:%\w+)?:\d+$/.exec(fields[4] || '')?.[1]?.replace(/^::ffff:/, '');
    if (!address || /^(127\.|::1$|fe80:)/i.test(address)) return null;
    const number = key => Number(new RegExp(`\\b${key}:(\\d+)`).exec(line)?.[1] || 0);
    const pid = /pid=(\d+)/.exec(line)?.[1];
    return {
      key: /\bsk:(\w+)/.exec(line)?.[1] || `${fields[3]}>${fields[4]}`,
      pid: pid ? +pid : null,
      name: /users:\(\("(.*?)",pid=/.exec(line)?.[1] || null,
      address,
      sent: Math.max(0, number('bytes_sent') - number('bytes_retrans')) || number('bytes_acked'),
      received: number('bytes_received'),
    };
  }).filter(Boolean);
}
export function parseMicrophone(json) {
  let streams;
  try { streams = JSON.parse(json); } catch { return []; }
  return streams.filter(s => !s.corked && !/\.monitor$/.test(s.properties?.['target.object'] || ''))
    .map(s => ({ pid: Number(s.properties?.['application.process.id']) || null, name: s.properties?.['application.name'] || s.properties?.['application.process.binary'] || 'unknown', data: 'microphone' }));
}
function camera() {
  const found = [];
  for (const { name: pid } of list('/proc').filter(e => /^\d+$/.test(e.name))) {
    for (const fd of list(`/proc/${pid}/fd`)) {
      let target;
      try { target = fs.readlinkSync(`/proc/${pid}/fd/${fd.name}`); } catch { continue; }
      if (/^\/dev\/video\d+$/.test(target)) { found.push({ pid: +pid, name: readText(`/proc/${pid}/comm`).trim(), data: 'camera' }); break; }
    }
  }
  return found.filter(f => !/^(?:pipewire|wireplumber)$/.test(f.name));
}
function idle() {
  if (!process.env.XDG_SESSION_ID || !which('loginctl')) return null;
  const text = run('loginctl', ['show-session', process.env.XDG_SESSION_ID, '-p', 'IdleHint', '-p', 'LockedHint', '-p', 'IdleSinceHint']);
  if (/LockedHint=yes/.test(text)) return Infinity;
  const since = Number(/IdleSinceHint=(\d+)/.exec(text)?.[1] || 0) / 1000;
  return /IdleHint=yes/.test(text) ? Math.max(0, (Date.now() - since) / 1000) : null; // many desktops never report this, so "no" means unknown
}
function sample() {
  const withPath = rows => rows.map(r => ({ ...r, path: r.pid ? processPath(r.pid) : null }));
  const connections = withPath(parseSs(run('ss', ['-tinpeOH', 'state', 'established']).replace(/^(?=\d+\s)/gm, 'ESTAB ')));
  const microphone = which('pactl') ? parseMicrophone(run('pactl', ['-f', 'json', 'list', 'source-outputs'])) : [];
  return { idle: idle(), traffic: connections, peers: connections, live: withPath([...microphone, ...camera()]) };
}

const isSystem = file => /^\/(?:usr\/)?lib\/systemd\//.test(file || '');
const rootOf = file => /^(\/opt\/[^/]+|\/usr\/(?:lib|lib64|share)\/[^/]+)\//.exec(file || '')?.[1] || file;

export const linux = { name: 'Linux', every: 5, apps, facts, allowed, history, sample, rootOf, isSystem };
