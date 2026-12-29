// Puts one picture together: for every app and agent, which of your data it can reach, used, or sent.
import path from 'node:path';
import { platform } from '../platform/index.mjs';
import { tidy } from '../lib/system.mjs';
import { DATA_TYPES, LEVELS, highest, rank } from '../lib/data-types.mjs';
import { findAgents } from './agents.mjs';
import { findServers } from './servers.mjs';
import { findSwitches, permissionSettings } from '../stop/index.mjs';
import { latestWatch } from '../watch/index.mjs';
import { recordings } from '../record/index.mjs';
import { historyInBackground, inspectMany } from './pool.mjs';

const DAY = 864e5;
const RECENT = 30 * DAY; // how old a watch or recording may be to count
const same = (a, b) => (a || '').replaceAll('\\', '/').toLowerCase() === (b || '').replaceAll('\\', '/').toLowerCase();
const inside = (file, root) => same(file, root) || (file || '').replaceAll('\\', '/').toLowerCase().startsWith((root || '\0').replaceAll('\\', '/').toLowerCase() + '/');

function newItem(kind, fields) { return { kind, name: '', version: null, by: null, path: null, bundle: null, bytes: 0, unseen: null, data: {}, ...fields }; }

/** Adds one piece of evidence. The level of a data type is the highest level among its evidence. */
export function addEvidence(item, data, level, evidence) {
  const entry = item.data[data] ??= { level: 'none', evidence: [] };
  entry.level = highest([entry.level, level]);
  entry.evidence.push({ level, ...evidence });
}

function addCode(item, result) {
  if (result.error) { item.error = result.error; return; }
  Object.assign(item, { bytes: result.bytes, unseen: result.unseen, hidden: result.hidden, stories: result.stories });
  for (const [data, names] of Object.entries(result.findings)) {
    const [first] = Object.values(names).sort((a, b) => (b.grade === 'reads') - (a.grade === 'reads'));
    addEvidence(item, data, first.grade === 'reads' ? 'can' : 'named', { source: 'code', names: Object.keys(names), grade: first.grade, file: first.file, text: first.evidence });
  }
}

/** Finds the item that a system record belongs to, or adds the program when it was not on the list. */
export function matcher(items) {
  const apps = items.filter(i => i.kind !== 'server');
  return ({ id, name, path: file }) => {
    const where = file || (/[\\/]/.test(id || '') ? id : null);
    const known = apps.find(i => (i.bundle && i.bundle === id) || (where && i.roots?.some(root => inside(where, root))));
    if (known) return known;
    if (where && platform.isSystem(where)) return null;
    if (/^(?:com\.apple\.|Microsoft\.Windows|windows\.immersivecontrolpanel)/i.test(id || '')) return null;
    const root = where ? platform.rootOf(where) : id;
    const added = newItem('program', { name: name || path.basename(root || 'unknown'), path: where ? tidy(root) : null, bundle: where ? null : id, roots: where ? [root] : [] });
    apps.push(added);
    items.push(added);
    return added;
  };
}

export async function collect({ onProgress } = {}) {
  const started = Date.now();
  const history = historyInBackground(started - DAY);
  const apps = platform.apps();
  const agents = await findAgents();
  const jobs = [...apps.map(a => ({ ...a, facts: true })), ...agents.filter(a => a.paths.length).map(a => ({ paths: a.paths }))];
  const results = await inspectMany(jobs, onProgress);

  const items = [];
  let shortcuts = 0;
  apps.forEach((app, i) => {
    const result = results[i];
    const facts = result.facts || {};
    if (facts.shortcut) { shortcuts++; return; }
    const item = newItem('app', { name: app.name, version: facts.version || null, by: facts.by || null, bundle: facts.bundle || null, path: tidy(app.paths[0]), roots: app.paths });
    for (const data of facts.declares || []) addEvidence(item, data, 'can', { source: 'declared' });
    addCode(item, result);
    items.push(item);
  });
  agents.forEach(agent => {
    const item = newItem('agent', { name: agent.name, command: agent.command, version: agent.version, path: tidy(agent.paths[0] || '') || agent.dir, roots: agent.paths });
    if (agent.paths.length) addCode(item, results[apps.length + agents.filter(a => a.paths.length).indexOf(agent)]);
    if (agent.chats) addEvidence(item, 'chats', 'used', { source: 'stored', ...agent.chats });
    if (agent.reads?.files) addEvidence(item, 'files', 'used', { source: 'transcript', n: agent.reads.files, days: agent.reads.days });
    if (agent.reads?.keyFiles.length) addEvidence(item, 'keys', 'used', { source: 'transcript', n: agent.reads.keyFiles.length, days: agent.reads.days, files: agent.reads.keyFiles.slice(0, 20) });
    items.push(item);
  });
  for (const server of findServers()) {
    const item = newItem('server', { name: server.name, by: server.host, path: server.file, agents: server.agents });
    if (server.host) addEvidence(item, 'chats', 'can', { source: 'remote', host: server.host });
    items.push(item);
  }

  const find = matcher(items);
  for (const { id, data } of platform.allowed()) {
    if (/^com\.apple\./.test(id)) continue;
    const item = items.find(i => (i.bundle && i.bundle === id) || i.roots?.some(root => inside(id, root)));
    if (item && !item.data[data]?.evidence.some(e => e.source === 'allowed')) addEvidence(item, data, 'can', { source: 'allowed' });
  }
  const { uses } = await history;
  for (const use of uses) {
    const item = find(use);
    if (item) addEvidence(item, use.data, 'used', { source: 'system', first: use.first, last: use.last, times: use.times });
  }
  const watch = latestWatch();
  if (watch && started - watch.started < RECENT) addWatch(watch, find);
  addRecordings(recordings().filter(r => started - Date.parse(r.date) < RECENT), items, agents);
  return { tool: 'check-everything', date: new Date(started).toISOString(), system: platform.name, seconds: Math.round((Date.now() - started) / 1000), shortcuts, items: finish(items), stop: { switches: findSwitches(items, platform.name), settings: permissionSettings(items, platform.name) } };
}

function addWatch(watch, find) {
  for (const program of watch.programs) for (const use of program.uses) {
    const item = find({ id: program.id, name: program.name, path: /[\\/]/.test(program.id) ? program.id : null });
    const known = item?.data[use.data]?.evidence.some(e => e.source === 'system' && e.last >= use.last);
    if (item && !known) addEvidence(item, use.data, 'used', { source: 'watch', first: use.first, last: use.last, times: use.times });
  }
}
const FILE_PATHS = ['homeFolder', 'currentFolder'];
/** Only a real run counts as sent. In offline mode nothing left the computer. */
export function addRecordings(list, items, agents) {
  for (const recording of list.filter(r => !r.offline)) {
    const agent = agents.find(a => a.command === recording.program);
    const item = agent && items.find(i => i.kind === 'agent' && i.name === agent.name);
    if (!item) continue;
    for (const host of new Set(recording.found.map(f => f.host))) {
      const what = [...new Set(recording.found.filter(f => f.host === host).map(f => f.what.replace(/ \d+$/, '')))];
      const paths = what.filter(w => FILE_PATHS.includes(w));
      const device = what.filter(w => !FILE_PATHS.includes(w) && w !== 'decoySecret');
      if (device.length) addEvidence(item, 'device', 'sent', { source: 'recording', host, what: device });
      if (paths.length) addEvidence(item, 'files', 'sent', { source: 'recording', host, what: paths });
      if (what.includes('decoySecret')) addEvidence(item, 'keys', 'sent', { source: 'recording', host, what: ['decoySecret'] });
    }
  }
}

export function finish(items) {
  for (const item of items) {
    delete item.roots;
    for (const { evidence } of Object.values(item.data)) evidence.sort((a, b) => rank(b.level) - rank(a.level));
    item.level = highest(Object.values(item.data).map(d => d.level));
  }
  return items.sort((a, b) => rank(b.level) - rank(a.level) || Object.keys(b.data).length - Object.keys(a.data).length || a.name.localeCompare(b.name));
}

const SENSORS = ['camera', 'microphone', 'location'];
const usedSensor = (item, since) => SENSORS.some(type => item.data[type]?.evidence.some(e => e.level === 'used' && e.last >= since));

/** Numbers only. Holds no names, paths or versions, so it is safe to share. */
export function summarize(items, now = Date.now()) {
  const levels = Object.fromEntries(LEVELS.map(l => [l, items.filter(i => i.level === l).length]));
  const data = DATA_TYPES.map(type => {
    const count = level => items.filter(i => rank(i.data[type]?.level || 'none') >= rank(level)).length;
    return { type, can: count('can'), used: count('used'), sent: count('sent') };
  }).filter(d => d.can);
  const kinds = kind => items.filter(i => kind.includes(i.kind)).length;
  const sensors = { used: items.filter(i => usedSensor(i, now - DAY)).length, can: items.filter(i => SENSORS.some(type => rank(i.data[type]?.level || 'none') >= rank('can'))).length };
  const hidden = level => items.filter(i => i.hidden?.level === level).length;
  return { levels, data, sensors, hidden: { danger: hidden('danger'), warning: hidden('warning') }, total: items.length, apps: kinds(['app', 'program']), agents: kinds(['agent']), servers: kinds(['server']) };
}
