// Runs one terminal program behind a private local proxy, and reports which of your identifiers were in what it sent.
// Nothing changes for other programs: only this one is told to trust a certificate that exists for this run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dataDir, exists, list, readJson, readText, which } from '../lib/system.mjs';
import { collectIdentity, searchForms } from './identity.mjs';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
});
const canConnect = port => new Promise(resolve => {
  const socket = net.connect(port, '127.0.0.1', () => { socket.destroy(); resolve(true); });
  socket.on('error', () => resolve(false));
});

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

export function summarizeTraffic(rows, info) {
  const hosts = new Map();
  const found = new Map();
  for (const row of rows.filter(r => !r.refused)) {
    if (!hosts.has(row.host)) hosts.set(row.host, { host: row.host, requests: 0, bytes: 0, unreadable: 0, addresses: new Set(), idFields: new Set() });
    const host = hosts.get(row.host);
    host.requests++;
    host.bytes += row.bytes;
    if (!row.readable) host.unreadable++;
    host.addresses.add(`${row.method} ${row.path}`);
    row.fields.filter(f => ID_FIELD.test(f)).forEach(f => host.idFields.add(f.split(/[.>]/).pop()));
    for (const f of row.found) {
      const key = `${f.what}|${f.form}|${row.host}`;
      if (!found.has(key)) found.set(key, { what: f.what, form: f.form, host: row.host, where: new Set(), times: 0 });
      found.get(key).where.add(f.where);
      found.get(key).times++;
    }
  }
  return {
    ...info,
    requests: rows.filter(r => !r.refused).length,
    found: [...found.values()].map(f => ({ ...f, where: [...f.where] })),
    hosts: [...hosts.values()].map(h => ({ ...h, addresses: [...h.addresses].slice(0, 20), idFields: [...h.idFields].slice(0, 30) })),
    couldNotSeeInside: [...new Set(rows.filter(r => r.refused).map(r => r.refused))],
  };
}

export async function record(command, { offline = false } = {}) {
  const proxyProgram = process.env.MITMDUMP || which('mitmdump');
  if (!proxyProgram) throw new Error('Recording needs mitmproxy. Install it from https://mitmproxy.org or with: pipx install mitmproxy');
  const program = command[0].includes(path.sep) ? path.resolve(command[0]) : which(command[0]);
  if (!program || !exists(program)) throw new Error(`Command not found: ${command[0]}`);
  const throughShell = process.platform === 'win32' && /\.cmd$/i.test(program);
  if (throughShell && command.slice(1).some(x => /[&|<>^"%!\r\n]/.test(x))) throw new Error('These arguments cannot be passed safely to a .cmd file. Start the program without them and type inside it.');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-everything-'));
  const rowsFile = path.join(temp, 'rows.jsonl');
  const certificates = path.join(temp, 'ca');
  fs.mkdirSync(certificates, { mode: 0o700 });
  const identity = collectIdentity();
  const decoy = crypto.randomBytes(18).toString('hex'); // a made-up secret in the environment, to see whether the program sends it
  identity.items.decoySecret = decoy;
  const secrets = [...identity.hide, decoy];
  fs.writeFileSync(path.join(temp, 'config.json'), JSON.stringify({ needles: searchForms(identity.items), private: secrets, out: rowsFile, offline }), { mode: 0o600 });

  const started = new Date();
  let proxy;
  try {
    const port = await freePort();
    proxy = startProxy(proxyProgram, { port, certificates, config: path.join(temp, 'config.json'), offline });
    const certificate = path.join(certificates, 'mitmproxy-ca-cert.pem');
    for (let i = 0; !(exists(certificate) && await canConnect(port)); i++) {
      if (proxy.exitCode !== null || i > 150) throw new Error(`The local proxy did not start. ${proxy.errors.slice(0, 400)}`);
      await sleep(100);
    }
    const exitCode = await runProgram(program, command.slice(1), { env: environment(port, certificate, decoy), shell: throughShell });
    await sleep(500);
    const rows = readText(rowsFile, 2 ** 28).split('\n').filter(Boolean).map(line => JSON.parse(line));
    const report = removeValues(summarizeTraffic(rows, {
      program: path.basename(program).replace(/\.(exe|cmd)$/i, ''), date: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000), offline, exitCode,
      lookedFor: Object.keys(identity.items), notLookedFor: identity.skipped,
    }), secrets);
    fs.mkdirSync(dataDir('recordings'), { recursive: true, mode: 0o700 });
    fs.writeFileSync(dataDir('recordings', `${started.toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(report, null, 2), { mode: 0o600 });
    return report;
  } finally {
    if (proxy && proxy.exitCode === null) { proxy.kill(); await Promise.race([new Promise(resolve => proxy.once('exit', resolve)), sleep(3000)]); }
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 }); // the certificate, its key and the list of identifiers
  }
}

function startProxy(program, { port, certificates, config, offline }) {
  const args = ['-q', '--listen-host', '127.0.0.1', '-p', String(port), '--set', `confdir=${certificates}`, '--set', 'connection_strategy=lazy', '-s', fileURLToPath(new URL('./addon.py', import.meta.url))];
  const existing = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (existing && !offline) {
    args.push('--mode', `upstream:${existing}`);
    if (process.env.SSL_CERT_FILE) args.push('--set', `ssl_verify_upstream_trusted_ca=${process.env.SSL_CERT_FILE}`);
  }
  const proxy = spawn(program, args, { env: { ...process.env, CE_CONFIG: config, PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  proxy.errors = '';
  proxy.stderr.on('data', data => { proxy.errors += data; });
  return proxy;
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

export const recordings = () => list(dataDir('recordings')).filter(e => e.name.endsWith('.json')).map(e => readJson(dataDir('recordings', e.name))).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));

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
  if (r.couldNotSeeInside.length) lines.push('', `Could not see inside: ${r.couldNotSeeInside.join(', ')}`);
  return [...lines, '', `Looked for: ${r.lookedFor.join(', ')}`, `Not checked: ${r.notLookedFor.join(', ') || 'nothing'}`, ...RECORDING_LIMITS].join('\n');
}
