// A private proxy on this computer. The recorded program sends its requests here, they are read, and then passed on unchanged.
// It checks the certificate of the real server as strictly as any program does.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { createAuthority } from './certificates.mjs';

const KEEP = 2 ** 24; // bytes of one request that are read. The rest is passed on and only counted
const HOP = /^(?:proxy-.*|connection|keep-alive|te|trailer|upgrade)$/i;
const quiet = () => {}; // programs close connections all the time

const parseTarget = (text, port) => { const m = /^(?:\[([^\]]+)\]|([^:]+))(?::(\d+))?$/.exec(text || ''); return m && { host: (m[1] || m[2]).toLowerCase(), port: Number(m[3]) || port }; };

/** Collects whole messages that a program sends over a WebSocket. */
export function createFrameReader(onMessage) {
  let waiting = Buffer.alloc(0);
  let parts = [];
  let tooLarge = false;
  return chunk => {
    if (tooLarge) return;
    waiting = Buffer.concat([waiting, chunk]);
    while (waiting.length >= 2) {
      let size = waiting[1] & 127;
      let at = 2;
      if (size === 126) { if (waiting.length < 4) return; size = waiting.readUInt16BE(2); at = 4; } else if (size === 127) { if (waiting.length < 10) return; size = Number(waiting.readBigUInt64BE(2)); at = 10; }
      if (size > KEEP) { tooLarge = true; waiting = Buffer.alloc(0); return; } // the connection goes on, but it is no longer read
      const mask = waiting[1] & 128 ? waiting.subarray(at, at + 4) : null;
      if (mask) at += 4;
      if (waiting.length < at + size) return;
      const data = Buffer.from(waiting.subarray(at, at + size));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      const code = waiting[0] & 15;
      if (code < 8) { parts.push(data); if (waiting[0] & 128) { onMessage(Buffer.concat(parts)); parts = []; } }
      waiting = waiting.subarray(at + size);
    }
  };
}

/** onRow receives what the inspector makes of each request. offline: nothing is passed on. upstream: a proxy that this computer already uses. */
export async function startProxy({ inspector, onRow, offline = false, upstream = null }) {
  const authority = createAuthority();
  const sockets = new Set();
  const agents = { http: new http.Agent({ keepAlive: true }), https: new https.Agent({ keepAlive: true }) };

  function throughUpstream(target, done) {
    const proxy = new URL(upstream);
    const auth = proxy.username ? { 'proxy-authorization': `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}` } : {};
    http.request({ host: proxy.hostname, port: proxy.port || 80, method: 'CONNECT', path: `${target.host}:${target.port}`, headers: auth })
      .on('connect', (answer, socket) => (answer.statusCode === 200 ? done(null, target.secure ? tls.connect({ socket, servername: net.isIP(target.host) ? '' : target.host }) : socket) : done(new Error('The proxy of this computer refused the connection')))).on('error', done).end();
  }
  function forward(target, request, headers) {
    const options = { host: target.host, port: target.port, method: request.method, path: target.path, headers, servername: net.isIP(target.host) ? '' : target.host };
    if (upstream) Object.assign(options, { agent: false, createConnection: (_, done) => { throughUpstream(target, done); } });
    else options.agent = headers.upgrade ? false : target.secure ? agents.https : agents.http;
    return (target.secure ? https : http).request(options);
  }
  /** Where a request goes: inside an encrypted connection the target is known from it, otherwise the address holds it. */
  function targetOf(request) {
    const known = request.socket.target;
    if (known) { known.used = true; return { ...known, path: request.url }; }
    try { const url = new URL(request.url); return { host: url.hostname.replace(/^\[|\]$/g, ''), port: Number(url.port) || 80, path: url.pathname + url.search, secure: false }; } catch { return null; }
  }
  /** A request that cannot be read is still counted. It must never end the recording. */
  const inspect = (kind, message) => {
    try { return inspector[kind](message); } catch { return { at: Date.now(), host: message.host, method: message.method || 'WEBSOCKET', path: '', query: [], bytes: message.raw.length, fields: [], readable: false, events: 0, eventsWithDevice: 0, names: {}, found: [] }; }
  };
  const tryForward = (...parts) => { try { return forward(...parts); } catch { return null; } };
  const cleanHeaders = headers => Object.fromEntries(Object.entries(headers).filter(([k]) => !HOP.test(k)));

  function onRequest(request, response) {
    const target = targetOf(request);
    if (!target) { response.writeHead(400).end(); return; }
    const chunks = [];
    let size = 0;
    const ahead = offline ? null : tryForward(target, request, cleanHeaders(request.headers));
    if (!offline && !ahead) { response.writeHead(400).end(); return; }
    request.on('data', chunk => { if (size < KEEP) chunks.push(chunk); size += chunk.length; });
    request.on('end', () => {
      onRow({ ...inspect('request', { host: target.host, method: request.method, url: target.path, headers: request.headers, raw: Buffer.concat(chunks) }), bytes: size });
      // 404 for reading lets most programs carry on. 503 says that a service is not available.
      if (offline) response.writeHead(request.method === 'GET' ? 404 : 503, { 'content-type': 'application/json' }).end('{"error":"offline recording"}');
    });
    request.on('error', quiet);
    if (!ahead) return;
    ahead.on('response', answer => { response.writeHead(answer.statusCode, answer.statusMessage, cleanHeaders(answer.headers)); answer.on('error', () => response.destroy()); answer.pipe(response); });
    ahead.on('error', () => { if (response.headersSent) response.destroy(); else response.writeHead(502).end(); });
    response.on('close', () => { if (!response.writableFinished) ahead.destroy(); });
    request.pipe(ahead);
  }

  function onUpgrade(request, socket, head) {
    const target = targetOf(request);
    socket.on('error', quiet);
    if (!target) { socket.destroy(); return; }
    onRow(inspect('request', { host: target.host, method: request.method, url: target.path, headers: request.headers, raw: Buffer.alloc(0) }));
    if (offline) { socket.end('HTTP/1.1 503 Service Unavailable\r\ncontent-length: 0\r\n\r\n'); return; }
    // Without extensions the messages are not compressed, so they can be read.
    const { 'sec-websocket-extensions': _, ...headers } = request.headers;
    const ahead = tryForward(target, request, headers);
    if (!ahead) { socket.destroy(); return; }
    const answerHead = answer => `HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}\r\n${answer.rawHeaders.map((x, i) => (i % 2 ? `${x}\r\n` : `${x}: `)).join('')}\r\n`;
    ahead.on('upgrade', (answer, far, farHead) => {
      far.on('error', quiet);
      socket.write(answerHead(answer));
      if (farHead.length) socket.write(farHead);
      const read = createFrameReader(raw => onRow(inspect('message', { host: target.host, raw })));
      const pass = chunk => { read(chunk); far.write(chunk); };
      if (head.length) pass(head);
      socket.on('data', pass);
      far.pipe(socket);
      socket.on('close', () => far.destroy());
      far.on('close', () => socket.destroy());
    });
    ahead.on('response', answer => { socket.write(answerHead(answer)); answer.pipe(socket); });
    ahead.on('error', () => socket.destroy());
    ahead.end();
  }

  const inner = http.createServer(onRequest).on('upgrade', onUpgrade).on('clientError', (_, socket) => socket.destroy());
  const outer = http.createServer(onRequest).on('upgrade', onUpgrade).on('clientError', (_, socket) => socket.destroy());
  for (const server of [inner, outer]) Object.assign(server, { requestTimeout: 0, headersTimeout: 0, timeout: 0 });
  outer.on('connection', socket => { sockets.add(socket); socket.on('error', quiet); socket.on('close', () => sockets.delete(socket)); });

  outer.on('connect', (request, socket, head) => {
    const target = parseTarget(request.url, 443);
    socket.on('error', quiet);
    if (!target) { socket.destroy(); return; }
    socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
    const begin = first => {
      socket.pause();
      socket.unshift(first);
      if (first[0] !== 0x16) { // not encrypted: either plain requests, or something this tool cannot read and does not pass on
        if (!/^[A-Z]{3,10} /.test(first.toString('latin1', 0, 12))) { onRow({ refused: target.host }); socket.destroy(); return; }
        socket.target = { ...target, secure: false };
        inner.emit('connection', socket);
        return;
      }
      const secure = new tls.TLSSocket(socket, { isServer: true, secureContext: authority.contextFor(target.host), ALPNProtocols: ['http/1.1'] });
      let agreed = false;
      secure.target = { ...target, secure: true };
      secure.on('error', () => { if (!agreed) onRow({ refused: target.host }); agreed = true; });
      secure.on('secure', () => { agreed = true; inner.emit('connection', secure); });
      secure.on('close', () => { if (agreed && !secure.target.used) onRow({ silent: target.host }); });
    };
    if (head.length) begin(head); else socket.once('data', begin);
  });

  await new Promise((resolve, reject) => { outer.once('error', reject); outer.listen(0, '127.0.0.1', resolve); });
  return {
    port: outer.address().port, pem: authority.pem, keyHashes: authority.keyHashes,
    close: () => new Promise(resolve => { outer.close(resolve); sockets.forEach(s => s.destroy()); Object.values(agents).forEach(a => a.destroy()); }),
  };
}
