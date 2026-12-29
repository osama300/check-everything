// The proxy, its certificates and the reader of requests. Everything here stays on this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import zlib from 'node:zlib';
import { createAuthority } from '../src/record/certificates.mjs';
import { createInspector } from '../src/record/inspect.mjs';
import { createFrameReader, startProxy } from '../src/record/proxy.mjs';
import { summarizeTraffic } from '../src/record/index.mjs';

const read = (body, more = {}) => createInspector({ hidden: ['secretperson'] }).request({ host: 'a.test', method: 'POST', url: '/v1/x?id=1', headers: {}, raw: Buffer.from(body), ...more });
const event = (name, more = {}) => ({ name, time: 1, ...more });

test('events are counted in a list, in a list inside an object, and one on each line', () => {
  assert.equal(read(JSON.stringify([event('a'), event('b')])).events, 2);
  assert.equal(read(JSON.stringify({ batch: [event('a'), event('b'), event('a')] })).events, 3);
  const lines = read([event('a', { data: { machineId: 'x' } }), event('b')].map(e => JSON.stringify(e)).join('\n'));
  assert.deepEqual([lines.events, lines.eventsWithDevice, { ...lines.names }], [2, 1, { a: 1, b: 1 }]);
  assert.equal(read(`${JSON.stringify(event('a'))}\n${JSON.stringify(event('b'))}\n{"name":"cut o`).events, 2);
});
test('ordinary data is not counted as events', () => {
  for (const body of ['', 'hello', '{"name":"file.txt","size":3}', '[{"name":"file.txt"}]', '{"user":{"name":"x","date":1}}', '[1,2]', 'null']) assert.equal(read(body).events, 0, body);
});
test('compressed requests are read', () => {
  const body = JSON.stringify([event('a')]);
  assert.equal(read(zlib.gzipSync(body)).events, 1);
  assert.equal(read(zlib.brotliCompressSync(body), { headers: { 'content-encoding': 'br' } }).events, 1);
});
test('private values never become a name', () => {
  const row = JSON.stringify(read(JSON.stringify([event('/Users/secretperson/x', { 'secretperson@mail.test': 1 })]), { url: '/u/secretperson/z' }));
  assert.ok(!row.includes('secretperson'));
  const odd = read('[{"name":"__proto__","time":1},{"name":"constructor","time":1}]');
  assert.equal(odd.events, 2);
  assert.deepEqual(summarizeTraffic([odd], {}).eventNames.map(e => e.times), [1, 1]);
});
test('WebSocket messages are put together, whatever way they are cut', () => {
  const got = [];
  const reader = createFrameReader(m => got.push(m.toString()));
  const frame = (code, text) => { const mask = Buffer.from([1, 2, 3, 4]); const body = Buffer.from(text).map((b, i) => b ^ mask[i & 3]); return Buffer.concat([Buffer.from(text.length < 126 ? [code, 128 | text.length] : [code, 254, text.length >> 8, text.length & 255]), mask, body]); };
  for (const byte of Buffer.concat([frame(0x81, 'one'), frame(0x01, 'tw'), frame(0x89, 'ping'), frame(0x80, 'o'), frame(0x81, 'x'.repeat(300))])) reader(Buffer.from([byte]));
  assert.deepEqual(got, ['one', 'two', 'x'.repeat(300)]);
});
test('certificates are accepted by those who trust the authority, and by nobody else', async () => {
  const { pem, contextFor } = createAuthority();
  assert.ok(new crypto.X509Certificate(pem).ca);
  const server = tls.createServer({ SNICallback: (name, done) => done(null, contextFor(name)) }, s => s.end()).on('tlsClientError', () => {}).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const connect = options => new Promise(r => { const s = tls.connect({ port: server.address().port, host: '127.0.0.1', servername: 'site.test', ...options }, () => { s.destroy(); r('ok'); }).on('error', e => r(e.code)); });
  assert.equal(await connect({ ca: pem }), 'ok');
  assert.notEqual(await connect({}), 'ok');
  assert.notEqual(await connect({ ca: createAuthority().pem }), 'ok');
  server.close();
});
test('a request reaches its server unchanged, and the answer comes back', async () => {
  const site = http.createServer((q, a) => { let body = ''; q.on('data', d => { body += d; }).on('end', () => a.end(`${q.method} ${q.url} ${q.headers['x-a']} ${body}`)); }).listen(0, '127.0.0.1');
  await new Promise(r => site.once('listening', r));
  const rows = [];
  const proxy = await startProxy({ inspector: createInspector(), onRow: r => rows.push(r) });
  const host = `127.0.0.1:${site.address().port}`;
  const send = (options, body) => new Promise((resolve, reject) => http.request(options, a => { let t = ''; a.on('data', d => { t += d; }).on('end', () => resolve(t)); }).on('error', reject).end(body));
  assert.equal(await send({ host: '127.0.0.1', port: proxy.port, method: 'POST', path: `http://${host}/p?q=1`, headers: { host, 'x-a': 'z' }, agent: false }, 'hi'), 'POST /p?q=1 z hi');
  assert.deepEqual([rows[0].host, rows[0].bytes, rows[0].path, rows[0].query], ['127.0.0.1', 2, '/p', ['q']]);
  await proxy.close();
  site.close();
});
test('a server with a false certificate is refused, so recording does not make a program less safe', async () => {
  const other = createAuthority();
  const site = tls.createServer({ secureContext: undefined, SNICallback: (n, d) => d(null, other.contextFor(n)) }, s => s.end('HTTP/1.1 200 OK\r\n\r\n')).on('tlsClientError', () => {}).listen(0, '127.0.0.1');
  await new Promise(r => site.once('listening', r));
  const proxy = await startProxy({ inspector: createInspector(), onRow() {} });
  const answer = await new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port: proxy.port, method: 'CONNECT', path: `localhost:${site.address().port}` }).on('connect', (_, socket) => {
      const secure = tls.connect({ socket, servername: 'localhost', ca: proxy.pem }, () => secure.write('GET / HTTP/1.1\r\nhost: localhost\r\n\r\n'));
      secure.once('data', d => { resolve(d.toString().split('\r\n')[0]); secure.destroy(); }).on('error', reject);
    }).on('error', reject).end();
  });
  assert.match(answer, /502/);
  await proxy.close();
  site.close();
});
test('only this computer can connect to the proxy', async () => {
  const proxy = await startProxy({ inspector: createInspector(), onRow() {} });
  const outside = Object.values((await import('node:os')).networkInterfaces()).flat().find(n => n.family === 'IPv4' && !n.internal)?.address;
  if (outside) assert.equal(await new Promise(r => { const s = net.connect({ port: proxy.port, host: outside, timeout: 2000 }, () => { s.destroy(); r('open'); }).on('error', () => r('closed')).on('timeout', () => { s.destroy(); r('closed'); }); }), 'closed');
  await proxy.close();
});
test('strange requests do not end the recording', async () => {
  const rows = [];
  const proxy = await startProxy({ inspector: createInspector(), onRow: r => rows.push(r) });
  const say = text => new Promise(r => { const s = net.connect(proxy.port, '127.0.0.1', () => s.write(text)); let got = ''; s.on('data', d => { got += d.toString('latin1'); }).on('close', () => r(got)).on('error', () => r(got)); setTimeout(() => s.destroy(), 150); });
  await Promise.all(['CONNECT :: HTTP/1.1\r\n\r\n', 'CONNECT [::ffff:1.2.3.4]:443 HTTP/1.1\r\n\r\n\x16\x03\x01', 'GET http://[::1]:1/ HTTP/1.1\r\nhost: x\r\n\r\n', 'GET / HTTP/1.1\r\nhost: x\r\n\r\n', 'GET http://a.test/\xe9 HTTP/1.1\r\nhost: x\r\n\r\n', 'CONNECT a.test:443 HTTP/1.1\r\n\r\nnot tls', '\x00\x01'].map(t => say(Buffer.from(t, 'latin1'))));
  assert.match(await say('GET / HTTP/1.1\r\nhost: x\r\n\r\n'), /400/);
  await proxy.close();
  const deep = '['.repeat(20_000) + ']'.repeat(20_000);
  assert.equal(createInspector().request({ host: 'a', method: 'POST', url: '/', headers: {}, raw: Buffer.from(`[{"name":"a","time":1}]`) }).events, 1);
  const again = await startProxy({ inspector: createInspector(), offline: true, onRow: r => rows.push(r) });
  const code = await new Promise((r, j) => http.request({ host: '127.0.0.1', port: again.port, method: 'POST', path: 'http://a.test/deep', agent: false }, a => { a.resume(); r(a.statusCode); }).on('error', j).end(`[{"name":"a","time":1,"x":${deep}}]`));
  assert.equal(code, 503);
  await again.close();
});
