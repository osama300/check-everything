// The live page. It asks the local server once a second and changes only what is different, so buttons keep their place and focus.
lang = document.documentElement.lang;
// Kept for this tab only, and taken out of the address so that it does not stay in the history.
if (location.hash) { sessionStorage.setItem('secret', location.hash.slice(1)); history.replaceState(null, '', '/'); }
const secret = sessionStorage.getItem('secret') || '';
const SECONDS = 45;
let S = null;
let query = '';
let onlyActive = false;
let chosen = null; // the program whose test is shown
let testKey = '';
const lines = new Map();
const nodes = {};

async function ask(address, body) {
  const answer = await fetch(address, { method: body ? 'POST' : 'GET', headers: { 'x-secret': secret }, body: body && JSON.stringify(body) });
  const value = await answer.json();
  if (!answer.ok) throw new Error(value.error);
  return value;
}
const size = n => `\u2066${formatBytes(n)}\u2069`;
const number = n => n.toLocaleString('en');
/** Events are the clearest count. A program that sends none that can be recognised is counted by its requests. */
const unit = (on, off) => (on?.events || off?.events ? 'events' : 'requests');

// ---------- the test ----------

async function startTest(id, off) {
  chosen = id;
  try { await ask('/test', { id, off }); } catch (error) { nodes.problem.textContent = error.message; }
  await refresh();
  nodes.test.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function score(value, text) {
  return el('div', {}, el('div', { class: `big${value === 0 ? ' zero' : ''}` }, el('bdi', {}, number(value))), el('p', {}, text));
}
function running(run) {
  const w = words().live;
  const by = unit(run);
  const passed = Math.min(SECONDS, Math.round((Date.now() - run.startedAt) / 1000));
  return [
    el('h2', {}, w.testing(run.app)), el('p', {}, w.dontTouch),
    el('div', { class: 'score' }, score(run[by], w[by])),
    el('div', { class: 'bar' }, el('i', { style: `inline-size:${passed / SECONDS * 100}%` })),
    el('div', { class: 'actions' }, el('button', { type: 'button', class: 'plain', onclick: () => ask('/stop', {}) }, w.cancel)),
    el('ul', { class: 'feed', tabindex: '0', 'aria-label': w.feed }, run.feed.map(f => el('li', {}, el('span', { class: 'soft' }, w.second(f.second)), el('bdi', { dir: 'ltr' }, f.host), el('span', {}, f.events ? w.nEvents(f.events) : size(f.bytes)), f.names.length > 0 && el('small', {}, el('bdi', { dir: 'ltr' }, f.names.join(', ')))))),
  ];
}
function facts(result) {
  const w = words();
  const l = w.live;
  const hosts = result.hosts.filter(h => h.events || h.bytes).slice(0, 5).map(h => `\u2066${h.host}\u2069`);
  const own = ownData(result);
  return el('ul', { class: 'facts' },
    result.eventsWithDevice > 0 && el('li', {}, l.withDevice(number(result.eventsWithDevice), number(result.events))),
    own.length > 0 && el('li', {}, el('strong', {}, l.own), ' ', join(own)),
    hosts.length > 0 && el('li', {}, l.sentTo, ' ', join(hosts)),
    el('li', {}, l.amount(size(result.bytes), number(result.requests))),
    result.couldNotSeeInside.length > 0 && el('li', {}, l.closed(result.couldNotSeeInside.length)),
    result.outsideProxy > 0 && el('li', {}, l.outside(result.outsideProxy)));
}
function finished(row) {
  const w = words().live;
  const { on, off } = row.tests;
  const by = unit(on, off);
  const busy = !!S.run?.running;
  const text = testMessage(lang, row.name, on, off, by);
  return [
    el('h2', {}, w.result(row.name)),
    el('div', { class: 'score' }, on && score(on[by], `${w[by]} ${w.untouched}`), off && score(off[by], w.after)),
    facts(on || off),
    el('div', { class: 'actions' },
      row.canSwitch && el('button', { type: 'button', disabled: busy, onclick: () => startTest(row.id, true) }, w.turnOff),
      el('button', { type: 'button', class: 'plain', disabled: busy, onclick: () => startTest(row.id, false) }, w.again)),
    row.canSwitch && el('p', { class: 'soft' }, w.copyOnly),
    on?.explained && explainView({ on, off }, row.switches, offForReal(row)),
    row.switches.length > 0 && el('div', {}, el('h3', { class: 'kind' }, w.forReal), row.switches.map(switchBox)),
    on && picture(canvas => drawTest(canvas, { ...testCard(lang, row.name, on, off, by), date: (off || on).date }), text, w.nameShown),
  ];
}
let asking = null; // the app whose change is shown and waits for a yes
let problemOff = '';
/** Shows what will change in the real settings, and changes it only after a second press. */
function offForReal(row) {
  const x = words().explain;
  const again = () => { testKey = ''; drawTestPart(); };
  if (!row.plan) return null;
  if (row.plan.already) return el('p', { class: 'off' }, x.applied);
  if (asking !== row.id) return el('div', { class: 'actions' }, el('button', { type: 'button', onclick: () => { asking = row.id; problemOff = ''; again(); } }, x.apply));
  return el('div', {}, el('p', {}, x.plan, row.plan.closeFirst && ` ${x.closeFirst}`), el('code', { class: 'code', dir: 'ltr' }, row.plan.changes.map(c => `${c.file}\n  ${c.key}: ${JSON.stringify(c.value)}`).join('\n')),
    problemOff && el('p', { class: 'problem' }, el('bdi', {}, problemOff)),
    el('div', { class: 'actions' }, el('button', { type: 'button', onclick: async () => { try { await ask('/off', { id: row.id }); asking = null; } catch (error) { problemOff = error.message; } await refresh(); again(); } }, x.yes), el('button', { type: 'button', class: 'plain', onclick: () => { asking = null; again(); } }, x.no)));
}
function switchBox(s) {
  const w = words();
  return el('details', { class: 'switch' }, el('summary', {}, el('strong', {}, el('bdi', {}, s.program)), el('span', { class: 'soft' }, keepOrder(s.stops[lang])), s.state === 'off' && el('span', { class: 'off' }, w.isOff)),
    el('div', { class: 'body' }, el('ol', {}, s.steps[lang].map(step => el('li', {}, keepOrder(step)))), s.keeps && el('p', { class: 'soft' }, `${w.keeps}: ${keepOrder(s.keeps[lang])}`), el('p', {}, el('a', { href: s.source, rel: 'noreferrer', target: '_blank' }, w.official))));
}
function drawTestPart() {
  const run = S.run;
  if (run?.running) chosen = run.id;
  const row = S.programs.find(p => p.id === chosen);
  const live = run?.running && run.id === chosen;
  const failed = run && !run.running && run.id === chosen && run.error;
  // A finished result is drawn once, so an opened list stays open and the picture stays still.
  const key = live ? '' : JSON.stringify([lang, chosen, failed, row?.tests?.on?.date, row?.tests?.off?.date, S.run?.running]);
  if (key && key === testKey) return;
  testKey = key;
  const parts = live ? running(run) : failed ? [el('h2', {}, words().live.result(run.app)), el('p', { class: 'problem' }, run.error)] : row?.tests ? finished(row) : [];
  const scroll = nodes.test.querySelector('.feed')?.scrollTop;
  nodes.test.hidden = !parts.length;
  nodes.test.replaceChildren(...parts.flat().filter(Boolean));
  if (live && scroll) nodes.test.querySelector('.feed').scrollTop = scroll;
}

// ---------- the list ----------

function lineFor(row) {
  if (lines.has(row.id)) return lines.get(row.id);
  const cells = { extra: el('span', {}), now: el('td', { class: 'sent' }), sent: el('td', {}), servers: el('td', { class: 'wide' }), action: el('td', {}) };
  const node = el('tr', {}, el('th', { scope: 'row' }, el('bdi', {}, row.name), cells.extra), cells.now, cells.sent, cells.servers, cells.action);
  const line = { node, cells, key: '' };
  lines.set(row.id, line);
  return line;
}
function updateLine(row) {
  const w = words();
  const l = w.live;
  const line = lineFor(row);
  const busy = !!S.run?.running;
  const by = unit(row.tests?.on, row.tests?.off);
  const key = JSON.stringify([lang, row.now, row.sent, row.connected, row.sensors, row.uses, busy, row.tests?.on?.date, row.tests?.off?.date, S.measuresTraffic]);
  if (key === line.key) return line.node;
  const actionKey = JSON.stringify([lang, busy, !!row.tests]);
  const inUse = (row.sensors || []).filter(x => w.data[x]);
  const used = Object.entries(row.uses || {}).filter(([data]) => w.data[data] && !inUse.includes(data));
  line.key = key;
  line.node.className = row.now ? 'active' : '';
  line.cells.extra.replaceChildren(...[
    inUse.length > 0 && el('span', { class: 'sensor' }, l.usingNow(join(inUse.map(x => w.data[x][0])))),
    used.length > 0 && el('span', { class: 'sensor' }, l.usedToday(join(used.map(([data]) => w.data[data][0])))),
    row.tests?.on && el('span', { class: 'result' }, l.lastTest, ' ', el('bdi', { dir: 'ltr' }, [row.tests.on, row.tests.off].filter(Boolean).map(t => number(t[by])).join(' → ')), ` ${l[by]}`),
  ].filter(Boolean));
  line.cells.now.textContent = !S.measuresTraffic ? (row.connected ? l.connected : '') : row.now ? size(row.now) : row.connected ? l.connected : '';
  line.cells.sent.textContent = row.sent ? size(row.sent) : '';
  line.cells.servers.textContent = row.connected || '';
  if (line.actionKey !== actionKey) {
    line.actionKey = actionKey;
    line.cells.action.replaceChildren(row.testable
      ? el('button', { type: 'button', class: 'try', disabled: busy, 'aria-label': `${row.tests ? l.open : l.test}: ${row.name}`, onclick: () => { if (row.tests && !busy) { chosen = row.id; drawTestPart(); nodes.test.scrollIntoView({ block: 'start' }); } else startTest(row.id, false); } }, row.tests ? l.open : l.test)
      : el('span', { class: 'soft' }, l.notTestable));
  }
  return line.node;
}
function drawList() {
  const q = query.trim().toLowerCase();
  const rows = S.programs.filter(p => (!q || p.name.toLowerCase().includes(q)) && (!onlyActive || p.connected || p.sent))
    .sort((a, b) => !!b.sent - !!a.sent || (b.sent || 0) - (a.sent || 0) || !!b.testable - !!a.testable || a.name.localeCompare(b.name));
  const wanted = rows.map(updateLine);
  // While the pointer or the keyboard is in the list, the order stays, so that nobody presses the wrong button.
  const hold = nodes.body.matches(':hover') || nodes.body.contains(document.activeElement);
  const shown = [...nodes.body.children];
  if (!hold || wanted.length !== shown.length || wanted.some(n => !shown.includes(n))) if (wanted.some((n, i) => n !== shown[i]) || wanted.length !== shown.length) nodes.body.replaceChildren(...wanted);
  nodes.none.hidden = rows.length > 0;
  const active = S.programs.filter(p => p.sent).length;
  nodes.count.textContent = S.measuresTraffic ? words().live.count(active, S.programs.length) : words().noTraffic;
}

// ---------- the page ----------

function drawPage() {
  const w = words();
  const l = w.live;
  Object.assign(document.documentElement, { lang, dir: w.dir });
  document.title = l.title;
  lines.clear();
  testKey = 'new';
  Object.assign(nodes, {
    test: el('section', { class: 'test', hidden: true }), problem: el('p', { class: 'problem', role: 'alert' }), body: el('tbody', {}), none: el('p', { class: 'soft', hidden: true }, w.nothing), count: el('p', { class: 'note' }),
    report: el('button', { type: 'button', class: 'plain', onclick: () => ask('/report', {}).then(refresh) }, l.fullReport), reportNote: el('span', { class: 'soft', role: 'status' }),
  });
  document.getElementById('app').replaceChildren(
    el('div', { class: 'top' }, el('bdi', {}, 'Check Everything'), el('button', { type: 'button', lang: lang === 'ar' ? 'en' : 'ar', onclick: () => { lang = lang === 'ar' ? 'en' : 'ar'; drawPage(); if (S) draw(); } }, w.other)),
    el('h1', {}, l.title), el('p', { class: 'note' }, l.intro), nodes.problem, nodes.test,
    el('section', {}, el('h2', {}, l.now), nodes.count,
      el('div', { class: 'tools' }, el('input', { type: 'search', dir: 'auto', value: query, placeholder: w.search, 'aria-label': w.search, oninput: e => { query = e.target.value; drawList(); } }), el('label', {}, el('input', { type: 'checkbox', checked: onlyActive, onchange: e => { onlyActive = e.target.checked; drawList(); } }), l.onlyActive)),
      el('div', { class: 'scroll' }, el('table', { class: 'list' }, el('thead', {}, el('tr', {}, [w.program, l.sending, l.sentSince].map(t => el('th', { scope: 'col' }, t)), el('th', { scope: 'col', class: 'wide' }, w.servers), el('th', { scope: 'col' }, l.testColumn))), nodes.body)), nodes.none),
    el('section', {}, el('h2', {}, l.moreTitle), el('p', { class: 'note' }, l.moreNote), el('div', { class: 'actions' }, nodes.report, nodes.reportNote)),
    el('section', { class: 'limits' }, el('h2', {}, w.limits), el('ul', {}, l.limits.map(t => el('li', {}, t)))));
}
function draw() {
  drawTestPart();
  drawList();
  nodes.report.disabled = !S.canReport || S.report === 'working';
  nodes.reportNote.textContent = words().live.reportState[S.report] || '';
}
let failures = 0;
async function refresh() {
  try { S = await ask('/state'); failures = 0; nodes.problem.textContent = ''; } catch { if (++failures > 2) nodes.problem.textContent = words().live.ended; return; }
  draw();
}
drawPage();
(async function loop() { await refresh(); setTimeout(loop, 1000); })();
