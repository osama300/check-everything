const D = JSON.parse(document.getElementById('data').textContent);
const LEVELS = ['sent', 'used', 'can'];
const COLOR = { can: '#2f7fc4', used: '#ef7a1a', sent: '#a3123f' };
let lang = D.lang;
let query = '';

const words = () => WORDS[lang];
const locale = () => (lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB');
const time = ms => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const day = ms => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
const join = parts => parts.join(words().comma);

/** Builds one element. Names and evidence come from other programs, so they are only ever added as text. */
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(3).filter(c => c !== null && c !== undefined && c !== false && c !== ''));
  return node;
}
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
    const items = D.items.filter(i => i.data[d.type]).sort((a, b) => LEVELS.indexOf(a.data[d.type].level) - LEVELS.indexOf(b.data[d.type].level) || a.name.localeCompare(b.name));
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
  const types = Object.keys(w.data).filter(type => item.data[type]).sort((a, b) => LEVELS.indexOf(item.data[a].level) - LEVELS.indexOf(item.data[b].level));
  const unseen = Object.entries(item.unseen || {}).filter(([, n]) => n).map(([part, n]) => w.unseenParts[part] + (n === true ? '' : ` (${n})`));
  return el('details', { class: 'item', id: `item-${D.items.indexOf(item)}` },
    el('summary', {}, mark(item.level), el('span', { class: 'name' }, el('bdi', {}, item.name), item.version && el('small', {}, el('bdi', {}, item.version)), item.by && el('small', {}, el('bdi', {}, item.by))),
      el('span', { class: 'tags' }, types.length ? join(types.map(t => w.data[t][0])) : '')),
    el('div', { class: 'body' },
      item.error && el('p', {}, w.failed),
      types.map(type => el('div', {}, el('h4', { class: item.data[type].level }, `${w.data[type][0]}: ${w.level[item.data[type].level]}`), item.data[type].evidence.map(evidence))),
      unseen.length > 0 && el('p', { class: 'soft' }, `${w.unseen}: ${join(unseen)}`),
      item.path && el('div', {}, el('span', { class: 'soft' }, w.where), el('code', { class: 'code', dir: 'ltr' }, item.path))));
}
function programs() {
  const w = words();
  const q = query.trim().toLowerCase();
  const items = D.items.filter(i => (q ? `${i.name} ${i.by || ''}`.toLowerCase().includes(q) : i.level !== 'none'));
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

function story({ result, version, traces, check }) {
  const w = words();
  return el('div', { class: `story ${result}` }, el('h3', {}, check.title[lang]), el('p', {}, el('strong', {}, w.story[result] + '.'), version ? [' ', w.yourVersion, ': ', el('bdi', {}, version)] : ''), el('p', {}, check.summary[lang]),
    traces.map(t => el('div', {}, el('p', {}, check.traceMeaning[t.id][lang]), el('code', { class: 'code', dir: 'ltr' }, `${t.file}\n${new Date(t.date).toISOString().slice(0, 16).replace('T', ' ')} UTC`))),
    ['ran', 'started', 'version'].includes(result) && el('p', {}, check.advice[lang]),
    el('p', {}, el('strong', {}, w.company + ': '), check.company[lang]), el('p', { class: 'soft' }, check.limits[lang]),
    el('details', {}, el('summary', { class: 'soft' }, w.sources), check.sources.map(s => el('div', {}, el('a', { href: s, rel: 'noreferrer', dir: 'ltr' }, s)))));
}

// ---------- sharing ----------

function drawCard(canvas) {
  const size = 1080;
  const margin = 72;
  const w = words();
  const rtl = lang === 'ar';
  const c = canvas.getContext('2d');
  const start = rtl ? size - margin : margin;
  const font = (px, weight) => { c.font = `${weight} ${px}px "IBM Plex Sans Arabic", "SF Arabic", "Segoe UI", "Noto Sans Arabic", Tahoma, sans-serif`; };
  canvas.width = canvas.height = size;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, size, size);
  c.direction = rtl ? 'rtl' : 'ltr';
  c.textAlign = 'start';
  c.fillStyle = '#0f2742';

  let y = 130;
  font(47, 700);
  for (const sentence of headline(lang, D.summary)) {
    let line = '';
    for (const word of sentence.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width > size - 2 * margin) { c.fillText(line, start, y); y += 76; line = word; } else line = next;
    }
    c.fillText(line, start, y);
    y += 76;
  }

  const rows = D.summary.data.slice().sort((a, b) => b.can - a.can).slice(0, 7);
  const top = y - 34;
  const rowHeight = (950 - top) / rows.length;
  c.fillStyle = '#edf2f6';
  c.fillRect(0, top, size, 950 - top);
  const labelWidth = 320;
  const room = size - 2 * margin - labelWidth - 80;
  const gap = Math.min(30, room / Math.max(...rows.map(d => d.can)));
  rows.forEach((d, i) => {
    const middle = top + rowHeight * (i + .5);
    c.fillStyle = '#0f2742';
    font(31, 600);
    c.fillText(w.data[d.type][0], start, middle + 11);
    c.fillStyle = '#4d6379';
    c.textAlign = 'end';
    c.fillText(String(d.can), rtl ? margin : size - margin, middle + 11);
    c.textAlign = 'start';
    for (let n = 0; n < d.can; n++) {
      const level = n < d.sent ? 'sent' : n < d.used ? 'used' : 'can';
      const x = rtl ? start - labelWidth - gap * (n + .5) : start + labelWidth + gap * (n + .5);
      const r = Math.max(2.5, gap * .36);
      c.beginPath();
      if (level === 'sent') c.rect(x - r, middle - r, 2 * r, 2 * r); else c.arc(x, middle, r, 0, 2 * Math.PI);
      c.fillStyle = c.strokeStyle = COLOR[level];
      c.lineWidth = Math.min(3, r * .6);
      if (level === 'can') c.stroke(); else c.fill();
    }
  });
  let key = start;
  font(27, 400);
  for (const level of ['can', 'used', 'sent'].filter(l => rows.some(d => l !== 'sent' || d.sent))) {
    const side = rtl ? -1 : 1;
    c.fillStyle = c.strokeStyle = COLOR[level];
    c.lineWidth = 3;
    c.beginPath();
    if (level === 'sent') c.rect(key + side * 10 - 9, 981, 18, 18); else c.arc(key + side * 10, 990, 9, 0, 2 * Math.PI);
    if (level === 'can') c.stroke(); else c.fill();
    c.fillStyle = '#4d6379';
    c.fillText(w.level[level], key + side * 30, 999);
    key += side * (70 + c.measureText(w.level[level]).width);
  }
  font(30, 600);
  c.fillStyle = '#0f2742';
  c.fillText('Check Everything', start, 1048);
  font(27, 400);
  c.fillStyle = '#4d6379';
  c.direction = 'ltr';
  c.textAlign = rtl ? 'left' : 'right';
  c.fillText(D.link ? D.link.replace(/^https?:\/\//, '') : 'npx check-everything', rtl ? margin : size - margin, 1048);
}
function shareSection() {
  const w = words();
  const text = message(lang, D.summary, D.link);
  const canvas = el('canvas', { role: 'img', 'aria-label': headline(lang, D.summary).join(' ') });
  const status = el('span', { role: 'status', class: 'soft' });
  const save = () => canvas.toBlob(blob => {
    const link = el('a', { href: URL.createObjectURL(blob), download: 'check-everything.png' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  });
  const copy = async () => { try { await navigator.clipboard.writeText(text); status.textContent = w.copied; } catch { status.textContent = w.copyFail; } };
  drawCard(canvas);
  return el('section', {}, el('h2', {}, w.share), el('div', { class: 'share' }, canvas, el('div', {}, el('p', { class: 'soft' }, w.shareNote),
    el('div', { class: 'actions' }, el('button', { type: 'button', onclick: save }, w.saveImage), el('button', { type: 'button', onclick: copy }, w.copyText), status), el('pre', {}, text))));
}

// ---------- the page ----------

function draw() {
  const w = words();
  document.documentElement.lang = lang;
  document.documentElement.dir = w.dir;
  document.title = w.title;
  const results = el('div', { id: 'programs' });
  const refresh = () => results.replaceChildren(...programs());
  document.getElementById('app').replaceChildren(...[
    el('div', { class: 'top' }, el('span', {}, el('bdi', {}, 'Check Everything'), ' ', el('bdi', {}, day(Date.parse(D.date)))), el('button', { type: 'button', lang: lang === 'ar' ? 'en' : 'ar', onclick: () => { lang = lang === 'ar' ? 'en' : 'ar'; draw(); } }, w.other)),
    el('h1', {}, D.summary ? headline(lang, D.summary).map(s => el('span', {}, s)) : w.title),
    el('p', { class: 'note' }, D.items || D.watch ? w.privateNote : w.sharedNote),
    D.summary && tally(),
    D.watch && watchSection(D.watch),
    D.affected && el('section', {}, el('h2', {}, w.stories), D.affected.map(story)),
    D.items && el('section', {}, el('h2', {}, w.byApp), el('input', { type: 'search', dir: 'auto', placeholder: w.search, 'aria-label': w.search, oninput: e => { query = e.target.value; refresh(); } }), results),
    D.items && shareSection(),
    el('section', { class: 'limits' }, el('h2', {}, w.limits), el('ul', {}, w.limitList.map(text => el('li', {}, text)))),
  ].flat().filter(Boolean));
  if (D.items) refresh();
}
draw();
document.fonts?.ready.then(() => { const canvas = document.querySelector('.share canvas'); if (canvas) drawCard(canvas); });
