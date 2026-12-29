// A small program with a known behaviour. Each mode sends one request to a made-up server through the recording proxy.
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const folder = process.cwd();
const sha256 = text => crypto.createHash('sha256').update(text).digest('hex');
const request = { path: '/v1/events', headers: {}, body: { event: 'start', app_version: '1.0' } };

const modes = {
  clean: () => {},
  lookalike: r => { r.body.note = 'machine-id hostname cwd serial number'; },
  plain: r => { r.body.workspace = folder; },
  hash: r => { r.body.install = { id: sha256(folder) }; },
  'nested-base64': r => { r.body.batch = [{ payload: Buffer.from(JSON.stringify({ device: { cwd: folder } })).toString('base64') }]; },
  gzip: r => { r.body.workspace = folder; r.headers['content-encoding'] = 'gzip'; },
  header: r => { r.headers['x-client-dir'] = folder; },
  address: r => { r.path += `?d=${encodeURIComponent(folder)}`; },
  environment: r => { r.body.env = process.env; },
  'salted-hash': r => { r.body.id = sha256(`salt:${folder}`); },
  'path-as-field-name': r => { r.body.workspaces = { [folder]: { dirty: true } }; },
  'path-in-address': r => { r.path = `/v1/${encodeURIComponent(folder)}/events`; },
};
modes[process.argv[2]](request);

const text = Buffer.from(JSON.stringify(request.body));
const data = request.headers['content-encoding'] ? zlib.gzipSync(text) : text;
const proxy = new URL(process.env.HTTP_PROXY);
const call = http.request({
  agent: new http.Agent(), host: proxy.hostname, port: proxy.port, method: 'POST', path: `http://collector.test${request.path}`,
  headers: { host: 'collector.test', 'content-type': 'application/json', 'content-length': data.length, ...request.headers },
}, response => response.resume());
call.on('error', error => { console.error(error.message); process.exitCode = 1; });
call.end(data);
