// "How do I stop it?" The makers' own switches, and the permission settings of the system.
// This only shows the way. apply.mjs changes a setting, and only when the person asks for it.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, readJson, which } from '../lib/system.mjs';
import { rank } from '../lib/data-types.mjs';

export const SWITCHES = JSON.parse(fs.readFileSync(new URL('../../rules/stop.json', import.meta.url), 'utf8'));

// The settings page for each kind of data. On Linux this differs from desktop to desktop, so nothing is claimed there.
const SETTINGS = {
  macOS: {
    link: page => `x-apple.systempreferences:com.apple.preference.security?Privacy_${page}`, place: 'System Settings > Privacy & Security > ',
    pages: { camera: ['Camera', 'Camera'], microphone: ['Microphone', 'Microphone'], location: ['LocationServices', 'Location Services'], contacts: ['Contacts', 'Contacts'], calendar: ['Calendars', 'Calendars'], photos: ['Photos', 'Photos'], screen: ['ScreenCapture', 'Screen & System Audio Recording'], keyboard: ['Accessibility', 'Accessibility, and Input Monitoring'], files: ['FilesAndFolders', 'Files & Folders, and Full Disk Access'], nearby: ['Bluetooth', 'Bluetooth'] },
  },
  Windows: {
    link: page => `ms-settings:privacy-${page}`, place: 'Settings > Privacy & security > ',
    pages: { camera: ['webcam', 'Camera'], microphone: ['microphone', 'Microphone'], location: ['location', 'Location'], contacts: ['contacts', 'Contacts'], calendar: ['calendar', 'Calendar'], photos: ['pictures', 'Pictures'], files: ['documents', 'Documents'] },
  },
};

/** Kinds of data where the person can take the permission back, with the programs that have it. */
export function permissionSettings(items, system) {
  const settings = SETTINGS[system];
  if (!settings) return [];
  return Object.entries(settings.pages).map(([data, [page, name]]) => ({
    data, place: settings.place + name, link: settings.link(page),
    programs: items.filter(i => rank(i.data[data]?.level || 'none') >= rank('can') && i.data[data].evidence.some(e => ['allowed', 'system', 'watch'].includes(e.source))).map(i => i.name),
  })).filter(s => s.programs.length);
}

const same = (a, b) => (a || '').toLowerCase() === b.toLowerCase();
export function matches({ match }, item) {
  if (match.commands?.includes(item.command)) return true;
  if (item.kind === 'agent') return false; // "Codex" the terminal program and "Codex" the app have different switches
  return !!match.bundles?.some(b => same(item.bundle, b)) || !!match.names?.some(n => same(item.name, n));
}

export const fullPath = file => file.replace(/^~(?=[/\\])/, HOME).replace(/%(\w+)%/g, (_, name) => process.env[name] || '').split('/').join(path.sep);

/** "off" when a documented setting shows it. Otherwise null, because a switch inside an app or account cannot be seen from here. */
export function stateOf({ state }, env = process.env) {
  if (!state) return null;
  const off = (value, list) => value !== undefined && list.map(String).includes(String(value));
  if (state.env?.some(e => off(env[e.name], e.off))) return 'off';
  const inFile = state.json?.some(({ file, path: keys, off: list }) => off(keys.reduce((value, key) => value?.[key], readJson(fullPath(file))), list));
  return inFile ? 'off' : null;
}

/** The switches for programs that are on this computer, and for the system itself. */
export function findSwitches(items, system, switches = SWITCHES) {
  return switches.flatMap(s => {
    const programs = s.match.systems?.includes(system) ? [system] : s.match.tools?.some(t => which(t)) ? [s.program] : items.filter(i => matches(s, i)).map(i => i.name);
    return programs.length ? [{ id: s.id, program: s.program, programs, stops: s.stops, keeps: s.keeps || null, steps: s.steps, source: s.source, checked: s.checked, state: stateOf(s), why: s.why || null, canApply: !!s.apply }] : [];
  });
}
