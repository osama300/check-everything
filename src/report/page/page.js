const D = JSON.parse(document.getElementById('data').textContent);
const LEVELS = ['sent', 'used', 'can'];
const counted = data => !!data && data.level !== 'named';
const order = level => [...LEVELS, 'named'].indexOf(level);
const COLOR = { can: '#2f7fc4', used: '#ef7a1a', sent: '#a3123f' };
lang = D.lang;
let query = '';

const mark = level => el('span', { class: `mark ${level}`, 'aria-hidden': 'true' });

// ---------- your data ----------

function tally() {
  const w = words();
  const counts = d => ({ sent: d.sent, used: d.used - d.sent, can: d.can - d.used });
  const row = d => [
    el('strong', {}, w.data[d.type][0]),
    el('span', { class: 'marks' }, LEVELS.flatMap(level => Array.from({ length: counts(d)[level] }, () => mark(level)))),
    el('span', { class: 'count' }, String(d.can)),
  ];
  const inside = d => {
    const items = D.items.filter(i => counted(i.data[d.type])).sort((a, b) => order(a.data[d.type].level) - order(b.data[d.type].level) || a.name.localeCompare(b.name));
    return el('div', { class: 'inside' }, el('p', { class: 'note' }, w.data[d.type][1]),
      el('ul', { class: 'names' }, items.map(i => el('li', {}, mark(i.data[d.type].level), el('button', { type: 'button', onclick: () => show(i) }, el('bdi', {}, i.name))))));
  };
  return [
    el('div', { class: 'key' }, LEVELS.slice().reverse().map(level => el('span', { title: w.levelNote[level] }, mark(level), w.level[level]))),
    el('div', { class: 'tally' }, D.summary.data.map(d => (D.items ? el('details', {}, el('summary', { class: 'row' }, row(d)), inside(d)) : el('div', { class: 'row' }, row(d))))),
  ];
}

// ---------- programs ----------

function evidence(e) {
  const w = words();
  const ready = { ...e, lastText: e.last && time(e.last), countText: e.count?.toLocaleString('en'), sizeText: e.bytes && `\u2066${formatBytes(e.bytes)}\u2069`, oldestText: e.oldest && day(e.oldest), whatText: e.what && join(e.what.map(x => w.identity[x] || x)) };
  const code = [e.file, e.names?.join('  '), e.text, ...(e.files || [])].filter(Boolean).join('\n');
  return [el('p', {}, w.source[e.source](ready)), code && el('code', { class: 'code', dir: 'ltr' }, code)];
}
function program(item) {
  const w = words();
  const types = Object.keys(w.data).filter(type => item.data[type]).sort((a, b) => order(item.data[a].level) - order(item.data[b].level));
  const sure = types.filter(type => counted(item.data[type]));
  const unseen = Object.entries(item.unseen || {}).filter(([, n]) => n).map(([part, n]) => w.unseenParts[part] + (n === true ? '' : ` (${n})`));
  return el('details', { class: 'item', id: `item-${D.items.indexOf(item)}` },
    el('summary', {}, mark(item.level), el('span', { class: 'name' }, el('bdi', {}, item.name), item.version && el('small', {}, el('bdi', {}, item.version)), item.by && el('small', {}, el('bdi', {}, item.by))),
      el('span', { class: 'tags' }, join(sure.map(t => w.data[t][0])))),
    el('div', { class: 'body' },
      item.error && el('p', {}, w.failed),
      types.map(type => el('div', {}, el('h4', { class: item.data[type].level }, `${w.data[type][0]}: ${w.level[item.data[type].level]}`), item.data[type].evidence.map(evidence))),
      types.length > 0 && askButton(item, types),
      unseen.length > 0 && el('p', { class: 'soft' }, `${w.unseen}: ${join(unseen)}`),
      item.path && el('div', {}, el('span', { class: 'soft' }, w.where), el('code', { class: 'code', dir: 'ltr' }, item.path))));
}
function programs() {
  const w = words();
  const q = query.trim().toLowerCase();
  const items = D.items.filter(i => (q ? `${i.name} ${i.by || ''}`.toLowerCase().includes(q) : !['none', 'named'].includes(i.level)));
  const groups = Object.keys(w.kinds).map(kind => [kind, items.filter(i => i.kind === kind)]).filter(([, group]) => group.length);
  return groups.length ? groups.flatMap(([kind, group]) => [el('h3', { class: 'kind' }, w.kinds[kind], ` (${group.length})`), ...group.map(program)]) : [el('p', { class: 'note' }, w.nothing)];
}
function show(item) {
  query = '';
  draw();
  const details = document.getElementById(`item-${D.items.indexOf(item)}`);
  details.open = true;
  details.scrollIntoView({ block: 'center' });
  details.querySelector('summary').focus();
}

/** Copies a question that an AI agent can answer with a search on the internet. Nothing is sent from here. */
function askButton(item, types) {
  const w = words();
  const found = join(types.filter(t => counted(item.data[t])).map(t => `${w.data[t][0]} (${w.level[item.data[t].level]})`)) || w.level.named;
  const status = el('span', { role: 'status', class: 'soft' });
  return el('div', {}, el('p', { class: 'soft' }, w.askNote), el('button', { type: 'button', class: 'ask', onclick: () => copyText(w.question(item.name, item.by, found), status) }, w.ask), ' ', status);
}
// ---------- how to stop it ----------

function stopSection({ switches, settings }) {
  const w = words();
  const names = list => join(list.map(n => `\u2068${n}\u2069`));
  return el('section', { id: 'stop' }, el('h2', {}, w.stop), el('p', { class: 'note' }, w.stopNote),
    settings.length > 0 && [el('h3', { class: 'kind' }, w.stopPermissions), el('p', { class: 'note' }, w.stopPermissionsNote),
      settings.map(s => el('div', { class: 'settings' }, el('strong', {}, w.data[s.data][0]), el('span', { class: 'who' }, names(s.programs)), el('a', { href: s.link, title: s.place }, w.openSettings)))],
    el('h3', { class: 'kind' }, w.stopSwitches), el('p', { class: 'note' }, switches.length ? w.stopSwitchesNote : w.noSwitches),
    switches.map(s => el('details', { class: 'switch' }, el('summary', {}, el('strong', {}, el('bdi', {}, s.program)), el('span', { class: 'soft' }, keepOrder(s.stops[lang])), s.state === 'off' && el('span', { class: 'off' }, w.isOff)),
      el('div', { class: 'body' }, el('ol', {}, s.steps[lang].map(step => el('li', {}, keepOrder(step)))), s.keeps && el('p', { class: 'soft' }, `${w.keeps}: ${keepOrder(s.keeps[lang])}`), el('p', {}, el('a', { href: s.source, rel: 'noreferrer', target: '_blank' }, w.official), ' ', el('bdi', { class: 'soft' }, s.checked))))));
}

// ---------- what the tested apps sent ----------

function sentSection(tests, switches) {
  const x = words().explain;
  const sent = Object.entries(tests).filter(([, t]) => t.on?.explained && (t.on.eventsWithDevice || t.on.explained.recording)).sort((a, b) => !!b[1].on.explained.recording - !!a[1].on.explained.recording || b[1].on.events - a[1].on.events);
  return sent.length > 0 && el('section', {}, el('h2', {}, x.title), el('p', { class: 'note' }, x.note),
    sent.map(([name, test], i) => el('details', { class: 'switch', open: i === 0 }, el('summary', {}, el('strong', {}, el('bdi', {}, name)), el('span', { class: 'soft' }, words().live.nEvents(test.on.events))), el('div', { class: 'body' }, ownData(test.on).length > 0 && el('p', {}, el('strong', {}, words().live.own, ' '), join(ownData(test.on)), '.'), explainView(test, switches.filter(s => s.programs.includes(name)))))));
}

// ---------- the watch ----------

function hourChart(hours) {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes, text) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v); if (text) n.textContent = text; return n; };
  const width = 1000;
  const step = width / Math.max(12, hours.length);
  const top = Math.max(1, ...hours.map(h => h.sent));
  const svg = make('svg', { viewBox: `0 0 ${width} 190`, class: 'hours', role: 'img', 'aria-label': words().hourly });
  hours.forEach((hour, i) => { // time always runs from left to right
    if (hour.awayMinutes * 2 > hour.minutes && hour.minutes) svg.append(make('rect', { x: i * step, y: 0, width: step, height: 160, fill: '#edf2f6' }));
    const height = Math.max(hour.sent ? 2 : 0, (hour.sent / top) * 135);
    const bar = make('rect', { x: i * step + step * .15, y: 160 - height, width: Math.min(step * .7, 60), height, fill: '#0f2742' });
    bar.append(make('title', {}, `${new Date(hour.at).getHours()}:00  ${formatBytes(hour.sent)}`));
    svg.append(bar);
    if (hour.sent === top) svg.append(make('text', { x: i * step + step * .15, y: 160 - height - 8, 'font-size': 16, fill: '#0f2742', direction: 'ltr' }, formatBytes(hour.sent)));
    if (i % Math.ceil(hours.length / 12) === 0) svg.append(make('text', { x: i * step + step * .15, y: 182, 'font-size': 15, fill: '#4d6379', direction: 'ltr' }, `${new Date(hour.at).getHours()}:00`));
  });
  return svg;
}
function watchSection(watch) {
  const w = words();
  const size = n => el('bdi', { dir: 'ltr' }, n ? formatBytes(n) : '0');
  const rows = watch.programs.filter(p => p.sent || p.uses.length || p.servers).slice(0, 25);
  const uses = p => join(p.uses.map(u => w.data[u.data][0]));
  return el('section', {}, el('h2', {}, w.watch), el('p', { class: 'note' }, w.watchRange(time(watch.started), time(watch.ended || watch.started + watch.watchedMinutes * 60000)), '. ', watch.running && w.watchRunning, ' ', watch.measuresTraffic ? w.amountOnly : w.noTraffic),
    watch.measuresTraffic && watch.hours.length > 1 && watch.hours.some(h => h.sent) && [el('p', { class: 'soft' }, w.hourly), hourChart(watch.hours), watch.awayMinutes > 0 && el('p', { class: 'soft' }, `▒ ${w.awayMark}`)],
    rows.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, [w.program, w.sent, w.away, w.received, w.servers, w.level.used].map(t => el('th', { scope: 'col' }, t)))),
      el('tbody', {}, rows.map(p => el('tr', {}, el('th', { scope: 'row' }, el('bdi', {}, p.name)), el('td', {}, size(p.sent)), el('td', {}, size(p.sentAway)), el('td', {}, size(p.received)), el('td', {}, String(p.servers)), el('td', { class: 'used' }, uses(p))))))) : el('p', {}, w.nothingSent));
}

// ---------- stories in the news ----------

function hiddenSection(items) {
  const w = words();
  const found = items.filter(i => i.hidden).sort((a, b) => ['danger', 'warning', 'note'].indexOf(a.hidden.level) - ['danger', 'warning', 'note'].indexOf(b.hidden.level));
  return el('section', {}, el('h2', {}, w.hidden), el('p', { class: 'note' }, w.hiddenNote), !found.length && el('p', {}, w.hiddenNone),
    found.map(({ name, hidden }) => el('div', { class: `story ${hidden.level}` }, el('h3', {}, el('bdi', {}, name)), el('p', {}, el('strong', {}, w.hiddenLevel[hidden.level] + '.')),
      hidden.details.length > 0 && [el('p', {}, `${w.gathers}: `, join(hidden.details.map(d => w.details[d]))), el('p', {}, `${w.inFile}:`), el('code', { class: 'code', dir: 'ltr' }, hidden.file)],
      hidden.locked.length > 0 && [el('p', {}, `${w.lockedFile}:`), el('code', { class: 'code', dir: 'ltr' }, hidden.locked.slice(0, 5).join('\n'))])));
}
function story({ result, version, traces, code, check }) {
  const w = words();
  return el('div', { class: `story ${result}` }, el('h3', {}, check.title[lang]), el('p', {}, el('strong', {}, w.story[result] + '.'), version ? [' ', w.yourVersion, ': ', el('bdi', {}, version)] : ''), el('p', {}, check.summary[lang]),
    traces.map(t => el('div', {}, el('p', {}, check.traceMeaning[t.id][lang]), el('code', { class: 'code', dir: 'ltr' }, `${t.file}\n${new Date(t.date).toISOString().slice(0, 16).replace('T', ' ')} UTC`))),
    code && [el('p', {}, `${w.codeFound}:`), el('code', { class: 'code', dir: 'ltr' }, `${code.name}\n${code.file}`)],
    ['ran', 'started', 'code', 'version'].includes(result) && el('p', {}, check.advice[lang]),
    el('p', {}, el('strong', {}, w.company + ': '), check.company[lang]), el('p', { class: 'soft' }, check.limits[lang]),
    el('details', {}, el('summary', { class: 'soft' }, w.sources), check.sources.map(s => el('div', {}, el('a', { href: s, rel: 'noreferrer', dir: 'ltr' }, s)))));
}

// ---------- sharing ----------

/** The three levels, each with its number and its programs. */
function dangerSection() {
  const w = words();
  const shown = card(lang, D.summary, D.problems, D.coverage);
  return el('section', {}, el('h1', {}, w.dangers), el('p', { class: 'note' }, w.dangersNote),
    el('div', { class: 'levels' }, shown.cells.map(cell => el('div', { class: `level l${cell.level}${cell.number ? '' : ' none'}` },
      el('strong', { class: 'number' }, String(cell.number)), el('div', {}, el('h2', {}, cell.text), el('p', { class: 'soft' }, RISK[lang][cell.level][1]),
        cell.number ? el('ul', {}, shown.problems.filter(p => p.level === cell.level).map(p => el('li', {}, el('strong', {}, el('bdi', {}, p.name)), ': ', p.text, '.'))) : el('p', { class: 'soft' }, w.noneAt))))));
}
function shareSection() {
  const w = words();
  const shown = card(lang, D.summary, D.problems, D.coverage);
  return el('section', { class: 'first' }, picture(canvas => drawResult(canvas, shown, D), message(lang, D.summary, D.link, D.problems, D.coverage), shown.problems.length ? w.shareNoteNames : w.shareNote));
}

// ---------- the page ----------

function draw() {
  const w = words();
  document.documentElement.lang = lang;
  document.documentElement.dir = w.dir;
  document.title = w.title;
  const stories = (D.affected || []).filter(s => !['nothing-found', 'not-installed'].includes(s.result));
  const results = el('div', { id: 'programs' });
  const refresh = () => results.replaceChildren(...programs());
  document.getElementById('app').replaceChildren(...[
    el('div', { class: 'top' }, el('span', {}, el('bdi', {}, 'Check Everything'), ' ', el('bdi', {}, day(Date.parse(D.date)))), el('button', { type: 'button', lang: lang === 'ar' ? 'en' : 'ar', onclick: () => { lang = lang === 'ar' ? 'en' : 'ar'; draw(); } }, w.other)),
    D.summary && shareSection(),
    D.summary ? dangerSection() : el('h1', {}, w.title),
    el('p', { class: 'note' }, D.items || D.watch ? w.privateNote : w.sharedNote),
    D.tests && sentSection(D.tests, D.stop.switches),
    D.items && hiddenSection(D.items),
    D.stop && stopSection(D.stop),
    D.watch && watchSection(D.watch),
    stories.length > 0 && el('section', {}, el('h2', {}, w.stories), stories.map(story)),
    D.items && el('section', {}, el('h2', {}, w.byApp), el('input', { type: 'search', dir: 'auto', placeholder: w.search, 'aria-label': w.search, oninput: e => { query = e.target.value; refresh(); } }), results),
    D.summary && el('section', {}, el('details', { class: 'access' }, el('summary', {}, el('h2', {}, w.accessTitle)), el('p', { class: 'note' }, w.accessNote, ' ', headline(lang, D.summary).join(' ')), tally())),
    el('section', { class: 'limits' }, el('h2', {}, w.limits), el('ul', {}, w.limitList.map(text => el('li', {}, text)))),
  ].flat().filter(Boolean));
  if (D.items) refresh();
}
draw();
