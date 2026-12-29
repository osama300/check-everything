// The live page. It is served to this computer only, and every request needs a secret that is made anew each time.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { platform } from '../platform/index.mjs';
import { howToOpen, latestTests, switchFor, testApp } from '../test/index.mjs';
import { SWITCHES, matches, stateOf } from '../stop/index.mjs';
import { planOff, turnOff } from '../stop/apply.mjs';
import { WORDS } from '../report/words.mjs';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const ALONE = 10 * 60_000; // the page has been closed for this long, so there is nobody to serve

/** Adds up what the sampler sees, and joins it with the list of installed apps. */
export function createState(apps, { saved = latestTests(), describe = describeApp } = {}) {
  const rows = new Map(apps.map(a => [a.paths[0], { id: a.paths[0], ...describe(a) }]));
  const roots = apps.map(a => a.paths[0]).sort((a, b) => b.length - a.length);
  const sep = path.sep;
  const find = ({ id, name }) => {
    const root = roots.find(r => id === r || id.startsWith(r + sep)) || [...rows.values()].find(r => r.name === name)?.id;
    if (!rows.has(root || id)) rows.set(id, { id, name, now: 0, connected: 0, sensors: [] });
    return rows.get(root || id);
  };
  let measuresTraffic = true;
  const startedAt = Date.now();
  return {
    rows,
    see({ at, programs, uses, measuresTraffic: measures }) {
      if (uses) { for (const u of uses) { const row = find(u); row.uses = { ...row.uses, [u.data]: Math.max(u.last, row.uses?.[u.data] || 0) }; } return; }
      measuresTraffic = measures;
      for (const row of rows.values()) Object.assign(row, { now: 0, connected: 0, sensors: [] });
      for (const p of programs) {
        const row = find(p);
        row.system ||= p.system;
        row.sent = (row.sent || 0) + p.sent;
        row.received = (row.received || 0) + p.received;
        row.now += p.sent;
        row.connected += p.servers.length;
        row.sensors = [...new Set([...row.sensors, ...p.sensors])];
        if (p.sent) row.lastSent = at;
      }
    },
    view: () => ({ startedAt, measuresTraffic, programs: [...rows.values()].filter(r => !r.system).map(r => ({ ...r, tests: saved[r.name] || null })) }),
    keep(result) { saved[result.app] = { ...saved[result.app], [result.off ? 'off' : 'on']: result, ...(result.off ? {} : { off: null }) }; },
  };
}
function describeApp(app) {
  const official = SWITCHES.filter(s => matches(s, { ...app, kind: 'app' }));
  return { ...switchesOf(app, official), name: app.name, testable: !!howToOpen(app), canSwitch: !!switchFor(app) };
}
function switchesOf(app, official = SWITCHES.filter(s => matches(s, { ...app, kind: 'app' }))) {
  return { plan: planOff({ ...app, kind: 'app' }), switches: official.map(s => ({ program: s.program, stops: s.stops, keeps: s.keeps || null, steps: s.steps, source: s.source, checked: s.checked, state: stateOf(s), why: s.why || null, canApply: !!s.apply })) };
}

export function renderLive(lang) {
  const parts = { LANG: lang, DIR: WORDS[lang].dir, TITLE: WORDS[lang].live.title, STYLE: read('../report/page/page.css') + read('./live.css'), WORDS: read('../report/words.mjs').replace(/^export /gm, ''), SCRIPT: read('../report/page/shared.js') + read('./live.js') };
  return read('./live.html').replace(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
}

const same = (a, b) => { const [x, y] = [a, b].map(v => crypto.createHash('sha256').update(String(v || '')).digest()); return crypto.timingSafeEqual(x, y); };

export async function serveLive({ lang = 'en', openReport = null, state = createState(platform.apps()), sample = true, test = testApp, apply = turnOff, onClosed = () => {} } = {}) {
  const secret = crypto.randomBytes(24).toString('base64url');
  const apps = new Map(sample ? platform.apps().map(a => [a.paths[0], a]) : [...state.rows].map(([id, r]) => [id, { name: r.name, paths: [id] }]));
  let run = null; // one test at a time, because two would share the computer and disturb each other
  let report = 'idle';
  let lastSeen = Date.now();
  let port;

  function startTest({ id, off }) {
    const app = apps.get(id);
    if (!app) throw new Error('Unknown program.');
    if (run?.running) throw new Error('Another test is running.');
    const stop = new AbortController();
    const mine = run = { id, app: app.name, off: !!off, running: true, startedAt: Date.now(), events: 0, requests: 0, bytes: 0, feed: [], stop };
    const onRow = row => {
      if (!row.host) return;
      mine.events += row.events;
      mine.requests++;
      mine.bytes += row.bytes;
      const names = Object.entries(row.names).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
      mine.feed = [{ n: mine.requests, second: Math.round((row.at - mine.startedAt) / 1000), host: row.host, events: row.events, bytes: row.bytes, names, device: row.eventsWithDevice > 0 }, ...mine.feed].slice(0, 60);
    };
    mine.done = test(app, { off: mine.off, onRow, signal: stop.signal })
      .then(result => { if (result) state.keep(result); }, error => { mine.error = error.message; })
      .finally(() => { mine.running = false; });
  }
  const actions = {
    test: startTest,
    stop: () => run?.stop.abort(),
    off({ id }) {
      const app = apps.get(id);
      if (!app) throw new Error('Unknown program.');
      apply({ ...app, kind: 'app' });
      Object.assign(state.rows.get(id), switchesOf(app));
    },
    report() {
      if (!openReport || report === 'working') return;
      report = 'working';
      openReport().then(() => { report = 'done'; }, () => { report = 'failed'; });
    },
  };

  const server = http.createServer(async (request, response) => {
    const answer = (code, type, body) => response.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-resource-policy': 'same-origin' }).end(body);
    const json = (code, value) => answer(code, 'application/json', JSON.stringify(value));
    // A website cannot reach this page: it does not know the secret, and a name that points here is refused.
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host)) { answer(403, 'text/plain', 'Forbidden'); return; }
    if (request.method === 'GET' && request.url === '/') { answer(200, 'text/html; charset=utf-8', renderLive(lang)); return; }
    if (!same(request.headers['x-secret'], secret)) { answer(403, 'text/plain', 'Forbidden'); return; }
    lastSeen = Date.now();
    if (request.method === 'GET' && request.url === '/state') {
      const { stop, done, ...shown } = run || {};
      json(200, { ...state.view(), run: run && shown, report, canReport: !!openReport });
      return;
    }
    const action = request.method === 'POST' && Object.hasOwn(actions, request.url.slice(1)) && actions[request.url.slice(1)];
    if (!action) { answer(404, 'text/plain', 'Not found'); return; }
    let body = '';
    for await (const chunk of request) { body += chunk; if (body.length > 10_000) { request.destroy(); return; } }
    try { action(body ? JSON.parse(body) : {}); json(200, {}); } catch (error) { json(400, { error: error.message }); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  port = server.address().port;

  // Linux keeps no record of past use, so there is nothing to read there.
  const workers = !sample ? [] : ['sending', ...(platform.name === 'Linux' ? [] : ['uses'])].map(workerData => new Worker(new URL('./sampler.mjs', import.meta.url), { workerData }));
  for (const worker of workers) worker.on('message', message => state.see(message)).on('error', () => {});
  const timer = setInterval(() => { if (Date.now() - lastSeen > ALONE && !run?.running) close(); }, 30_000);
  let closing;
  const close = () => closing ||= (async () => {
    clearInterval(timer);
    run?.stop.abort();
    await run?.done;
    await Promise.all(workers.map(w => w.terminate()));
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    onClosed();
  })();
  return { url: `http://127.0.0.1:${port}/#${secret}`, port, secret, close };
}
