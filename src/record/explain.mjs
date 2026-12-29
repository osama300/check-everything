// Turns the numbers of one test into answers: who received it, what kind of events they are, and what was looked for and not found.
import fs from 'node:fs';

const { receivers, recordings, kinds } = JSON.parse(fs.readFileSync(new URL('../../rules/explain.json', import.meta.url), 'utf8'));
const RECEIVERS = receivers.map(r => ({ ...r, hosts: r.hosts.map(h => new RegExp(h, 'i')) }));
const RECORDINGS = recordings.map(r => ({ host: new RegExp(r.host, 'i'), address: new RegExp(r.address, 'i') }));
const KINDS = kinds.map(k => ({ kind: k.kind, names: new RegExp(k.names, 'i') }));

export const receiverOf = host => RECEIVERS.find(r => r.hosts.some(h => h.test(host))) || null;
export const kindOf = name => KINDS.find(k => k.names.test(name))?.kind || 'other';

/** Labels only, so that the page can show them in both languages. */
export function explain(result) {
  const counted = {};
  let rest = result.events;
  for (const { name, times } of result.eventNames) { const kind = kindOf(name); counted[kind] = (counted[kind] || 0) + times; rest -= times; }
  if (rest > 0) counted.other = (counted.other || 0) + rest;
  const to = new Map();
  for (const { host, events, bytes } of result.hosts) {
    const known = receiverOf(host);
    const key = known ? `${known.company}|${known.service}` : host;
    const entry = to.get(key) || { company: known?.company || null, host, service: known?.service || 'unknown', events: 0, bytes: 0 };
    entry.events += events;
    entry.bytes += bytes;
    to.set(key, entry);
  }
  const seen = new Set(result.found.map(f => f.what.replace(/ \d+$/, '')));
  const looked = [...new Set((result.lookedFor || []).map(l => l.replace(/ \d+$/, '')))].filter(l => !l.startsWith('decoy'));
  // A session recording is a film of the window. Services for that have an address of their own.
  const recording = result.hosts.find(h => h.bytes && RECORDINGS.some(r => r.host.test(h.host) && h.addresses.some(a => r.address.test(a))));
  return {
    recording: recording ? { company: receiverOf(recording.host)?.company || recording.host } : null,
    kinds: Object.entries(counted).map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n),
    to: [...to.values()].sort((a, b) => b.events - a.events || b.bytes - a.bytes),
    notFound: looked.filter(l => !seen.has(l)),
  };
}
