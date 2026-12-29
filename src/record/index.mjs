// Runs one terminal program behind a private local proxy, and reports which of your identifiers were in what it sent.
// Nothing changes for other programs: only this one is told to trust a certificate that exists for this run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { dataDir, exists, list, readJson, which } from '../lib/system.mjs';
import { collectIdentity, searchForms } from './identity.mjs';
import { createInspector } from './inspect.mjs';
import { startProxy } from './proxy.mjs';

/** The last safety net: a saved report never holds one of this computer's own values, wherever it came from. */
export function removeValues(report, values) {
  const forms = [...new Set(values.flatMap(v => [v, v.toLowerCase(), v.replaceAll('\\', '/')]))].filter(v => v.length >= 5).sort((a, b) => b.length - a.length);
  const clean = x => {
    if (typeof x === 'string') return forms.reduce((text, value) => text.replaceAll(value, '{hidden}'), x);
    if (Array.isArray(x)) return x.map(clean);
    return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [clean(k), clean(v)])) : x;
  };
  return clean(report);
}

const ID_FIELD = /(device|machine|install(?:ation)?|stable|anonymous|hardware|fingerprint|client|session|account|user)[_-]?u?u?id$|(^|[.>])(hwid|serial|mac|hostname|fingerprint)$/i;

/** Adds up the rows that the inspector made. */
export function summarizeTraffic(rows, info) {
  const hosts = new Map();
  const found = new Map();
  const names = new Map();
  const read = rows.filter(r => r.host);
  for (const row of read) {
    if (!hosts.has(row.host)) hosts.set(row.host, { host: row.host, requests: 0, bytes: 0, events: 0, unreadable: 0, addresses: new Set(), idFields: new Set() });
    const host = hosts.get(row.host);
    host.requests++;
    host.bytes += row.bytes;
    host.events += row.events;
    if (!row.readable) host.unreadable++;
    host.addresses.add(`${row.method} ${row.path}`);
    row.fields.filter(f => ID_FIELD.test(f)).forEach(f => host.idFields.add(f.split(/[.>]/).pop()));
    for (const [name, n] of Object.entries(row.names)) names.set(name, (names.get(name) || 0) + n);
    for (const f of row.found) {
      const key = `${f.what}|${f.form}|${row.host}`;
      if (!found.has(key)) found.set(key, { what: f.what, form: f.form, host: row.host, where: new Set(), times: 0 });
      found.get(key).where.add(f.where);
      found.get(key).times++;
    }
  }
  const sum = key => read.reduce((n, r) => n + r[key], 0);
  return {
    ...info,
    requests: read.length, bytes: sum('bytes'), events: sum('events'), eventsWithDevice: sum('eventsWithDevice'),
    eventNames: [...names].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([name, times]) => ({ name, times })),
    found: [...found.values()].map(f => ({ ...f, where: [...f.where] })),
    hosts: [...hosts.values()].sort((a, b) => b.events - a.events || b.bytes - a.bytes).map(h => ({ ...h, addresses: [...h.addresses].slice(0, 20), idFields: [...h.idFields].slice(0, 30) })),
    couldNotSeeInside: [...new Set(rows.map(r => r.refused).filter(Boolean))],
    connectedOnly: [...new Set(rows.map(r => r.silent).filter(h => h && !hosts.has(h)))],
  };
}

/** Starts the proxy together with everything it has to look for. */
export async function openRecorder({ offline = false, onRow = () => {}, planted = {} } = {}) {
  const identity = collectIdentity();
  const decoy = crypto.randomBytes(18).toString('hex'); // a made-up secret in the environment, to see whether the program sends it
  identity.items.decoySecret = decoy;
  Object.assign(identity.items, planted);
  const secrets = [...identity.hide, decoy, ...Object.values(planted)];
  const rows = [];
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-everything-'));
  let proxy;
  try {
    proxy = await startProxy({
      inspector: createInspector({ needles: searchForms(identity.items), hidden: secrets }), offline, upstream: offline ? null : process.env.HTTPS_PROXY || process.env.https_proxy || null,
      onRow: row => { rows.push(row); onRow(row); },
    });
    fs.writeFileSync(path.join(temp, 'certificate.pem'), proxy.pem, { mode: 0o600 });
  } catch (error) { fs.rmSync(temp, { recursive: true, force: true }); throw error; }
  return {
    rows, address: `http://127.0.0.1:${proxy.port}`, keyHashes: proxy.keyHashes,
    environment: environment(proxy.port, path.join(temp, 'certificate.pem'), decoy),
    summary: info => removeValues(summarizeTraffic(rows, { ...info, lookedFor: Object.keys(identity.items), notLookedFor: identity.skipped }), secrets),
    async close() { await proxy.close(); fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 }); },
  };
}
const fileTime = date => date.toISOString().replace(/[:.]/g, '-');
export function saveResult(folder, name, date, result) {
  fs.mkdirSync(dataDir(folder), { recursive: true, mode: 0o700 });
  fs.writeFileSync(dataDir(folder, `${fileTime(date)}${name}-${process.pid}.json`), JSON.stringify(result, null, 2), { mode: 0o600 });
}
export const savedResults = folder => list(dataDir(folder)).filter(e => e.name.endsWith('.json')).map(e => readJson(dataDir(folder, e.name))).filter(r => r?.date).sort((a, b) => b.date.localeCompare(a.date));
export const recordings = () => savedResults('recordings');

export async function record(command, { offline = false } = {}) {
  const program = command[0].includes(path.sep) ? path.resolve(command[0]) : which(command[0]);
  if (!program || !exists(program)) throw new Error(`Command not found: ${command[0]}`);
  const throughShell = process.platform === 'win32' && /\.cmd$/i.test(program);
  if (throughShell && command.slice(1).some(x => /[&|<>^"%!\r\n]/.test(x))) throw new Error('These arguments cannot be passed safely to a .cmd file. Start the program without them and type inside it.');
  const started = new Date();
  const recorder = await openRecorder({ offline });
  try {
    const exitCode = await runProgram(program, command.slice(1), { env: recorder.environment, shell: throughShell });
    await new Promise(r => setTimeout(r, 500));
    const report = recorder.summary({ program: path.basename(program).replace(/\.(exe|cmd)$/i, ''), date: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000), offline, exitCode });
    saveResult('recordings', '', started, report);
    return report;
  } finally { await recorder.close(); }
}

function environment(port, certificate, decoy) {
  const env = { ...process.env, DEPLOY_SECRET_TOKEN: decoy, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' };
  for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) env[name] = env[name.toLowerCase()] = `http://127.0.0.1:${port}`;
  for (const name of ['NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'REQUESTS_CA_BUNDLE', 'CURL_CA_BUNDLE', 'CODEX_CA_CERTIFICATE']) env[name] = certificate;
  delete env.NO_PROXY;
  delete env.no_proxy;
  return env;
}
async function runProgram(program, args, { env, shell }) {
  const ignore = () => {}; // Ctrl+C belongs to the program being recorded
  process.on('SIGINT', ignore);
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(shell ? `"${program}"` : program, args, { env, stdio: 'inherit', shell });
      child.on('error', reject);
      child.on('close', resolve);
    });
  } finally { process.off('SIGINT', ignore); }
}

const RECORDING_LIMITS = [
  'This covers one run, and only traffic that used the proxy.',
  'Not found means not seen as plain text, base64, gzip or a common hash. A salted hash or an encrypted report cannot be matched.',
];
export function describeRecording(r) {
  const lines = [`${r.program}: ${r.seconds} s, ${r.requests} requests${r.offline ? '. Offline mode: every request was blocked, nothing was sent' : ''}`, ''];
  if (!r.requests) lines.push('No requests were seen, so this run says nothing about the program.');
  else if (r.found.length) lines.push('Your identifiers found in its requests:', ...r.found.map(f => `  ${f.what} (${f.form}) to ${f.host}, in the ${f.where.join(' and ')}, ${f.times} times`));
  else lines.push('None of your identifiers were seen in its requests.');
  lines.push('', 'Servers:', ...r.hosts.map(h => `  ${h.host}: ${h.requests} requests, ${h.bytes} bytes${h.unreadable ? `, ${h.unreadable} not readable` : ''}${h.idFields.length ? `. Fields named like an ID: ${h.idFields.join(', ')}` : ''}`));
  if (r.events) lines.push('', `Events: ${r.events}, ${r.eventsWithDevice} of them with a device or installation ID field`);
  if (r.couldNotSeeInside.length) lines.push('', `Could not see inside: ${r.couldNotSeeInside.join(', ')}`);
  return [...lines, '', `Looked for: ${r.lookedFor.join(', ')}`, `Not checked: ${r.notLookedFor.join(', ') || 'nothing'}`, ...RECORDING_LIMITS].join('\n');
}
