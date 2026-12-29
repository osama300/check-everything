// Used by the report and by the live page: building elements, copying, and drawing the pictures to share.
let lang = 'en';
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
async function copyText(text, status) {
  try { await navigator.clipboard.writeText(text); status.textContent = words().copied; } catch { status.textContent = words().copyFail; }
}

/** Keeps paths, commands and menu names in their own order inside Arabic text. */
const keepOrder = text => (lang === 'ar' ? text.replace(/[~/"[A-Za-z][^\u0600-\u06FF\u200e\u200f،؛]*[A-Za-z0-9"\]/)+]/g, '\u2066$&\u2069') : text);

/** A picture with its two buttons. draw is called again when the language or the fonts change. */
function picture(draw, text, note) {
  const w = words();
  const canvas = el('canvas', { role: 'img', 'aria-label': text });
  const status = el('span', { role: 'status', class: 'soft' });
  const save = () => canvas.toBlob(blob => {
    const link = el('a', { href: URL.createObjectURL(blob), download: 'check-everything.png' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  });
  const now = lang;
  draw(canvas);
  document.fonts?.ready.then(() => { if (now === lang) draw(canvas); });
  return el('div', { class: 'picture' }, canvas, el('div', { class: 'actions' }, el('button', { type: 'button', onclick: save }, w.saveImage), el('button', { type: 'button', onclick: () => copyText(text, status) }, w.copyText), status, el('span', { class: 'soft' }, note)));
}

const PAPER = { ground: '#e3f0ea', ink: '#0f2742', soft: '#41596e', line: '#a9c4b9', red: '#b3203a', orange: '#b85206', green: '#1f6b3a', foot: '#0f2742' };
const ALARM = { ground: '#a5172f', ink: '#ffffff', soft: '#ffe1e1', line: '#cf6476', red: '#ffffff', orange: '#ffd28a', green: '#ffffff', foot: '#3d0611' };

/** Tools for drawing on the card. Positions are measured from the side where the language starts. */
function openCard(canvas, { title, subtitle, date, link, stamp }) {
  const colors = stamp ? ALARM : PAPER;
  const [width, height, margin] = [1600, 900, 80];
  const rtl = lang === 'ar';
  const c = canvas.getContext('2d');
  Object.assign(canvas, { width, height });
  const x = at => (rtl ? width - at : at);
  const font = (px, weight = 700) => { c.font = `${weight} ${px}px "IBM Plex Sans Arabic", "SF Arabic", "Segoe UI", "Noto Sans Arabic", Tahoma, sans-serif`; };
  const write = (text, at, y, { px, weight, color = colors.ink, room, align = 'start' }) => {
    for (let size = px; ; size -= 2) { font(size, weight); if (!room || size < 20 || c.measureText(text).width <= room) break; }
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(text, x(at), y);
    return c.measureText(text).width;
  };
  const wrap = (text, at, y, { room, step, ...style }) => {
    font(style.px, style.weight);
    const lines = [''];
    for (const word of text.split(' ')) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (c.measureText(next).width > room && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    lines.forEach((line, i) => write(line, at, y + i * step, style));
    return lines.length;
  };
  c.fillStyle = colors.ground;
  c.fillRect(0, 0, width, height);
  c.direction = rtl ? 'rtl' : 'ltr';
  write(title, margin, 128, { px: 74, room: 1080 });
  write(subtitle, margin, rtl ? 196 : 186, { px: 36, weight: 400, color: colors.soft, room: 1080 });

  // The stamp says that a check was made, and when. It never says that something is safe.
  c.save();
  c.translate(x(width - margin - 125), 158);
  c.rotate(-.2);
  c.globalAlpha = .9;
  c.strokeStyle = c.fillStyle = colors.red;
  for (const [r, thick] of [[122, 7], [104, 3]]) { c.lineWidth = thick; c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.stroke(); }
  c.textAlign = 'center';
  font(stamp && rtl ? 62 : rtl ? 46 : 38);
  c.fillText(words()[stamp || 'stamp'], 0, 2);
  c.fillRect(-78, 18, 156, 3);
  c.direction = 'ltr';
  font(30, 600);
  c.fillText(date, 0, 56);
  c.restore();

  c.fillStyle = colors.foot;
  c.fillRect(0, height - 104, width, 104);
  write('Check Everything', margin, height - 38, { px: 38, weight: 600, color: '#ffffff' });
  c.direction = 'ltr';
  write(link ? link.replace(/^https?:\/\//, '') : 'npx check-everything', width - margin, height - 38, { px: 40, color: '#ffffff', align: rtl ? 'left' : 'right' });
  c.direction = rtl ? 'rtl' : 'ltr';
  const rule = (at, y, size, down) => { c.fillStyle = colors.line; if (down) c.fillRect(x(at) - 1, y, 3, size); else c.fillRect(rtl ? x(at + size) : at, y, size, 3); };
  /** Latin digits with a slash or an arrow keep their order in both languages. */
  const digits = (parts, at, y) => {
    c.save();
    c.direction = 'ltr';
    const widths = parts.map(p => { font(p.px, p.weight); return c.measureText(p.text).width + (p.gap || 0); });
    const total = widths.reduce((a, b) => a + b, 0);
    let left = rtl ? x(at) - total : at;
    c.textAlign = 'left';
    parts.forEach((p, i) => { font(p.px, p.weight); c.fillStyle = p.color; c.fillText(p.text, left + (p.gap || 0) / 2, y); left += widths[i]; });
    c.restore();
    return total;
  };
  return { colors, width, margin, write, wrap, rule, digits };
}

/** The result of the whole check. Names only the programs where something was found. */
function drawResult(canvas, card, { date, link }) {
  const { colors, width, margin, write, wrap, rule, digits } = openCard(canvas, { title: card.title, subtitle: card.subtitle, date: date.slice(0, 10), link, stamp: card.problems.length ? (card.danger ? 'dangerStamp' : 'warningStamp') : null });
  const [first, ...others] = card.problems;
  if (others.length) {
    const shown = card.problems.length > 3 ? card.problems.slice(0, 2) : card.problems;
    shown.forEach((p, i) => {
      const name = write(p.name, margin, 326 + i * 74, { px: 50, room: 560 });
      write(p.text, margin + name + 26, 324 + i * 74, { px: 36, weight: 500, color: colors.soft, room: width - 2 * margin - name - 26 });
    });
    if (shown.length < card.problems.length) digits([{ text: `+${card.problems.length - 2}`, px: 54, color: colors.ink }], margin, 474);
  } else if (first) {
    write(first.name, margin, 362, { px: 124, room: width - 2 * margin });
    write(first.text, margin, 456, { px: 56, weight: 600, room: width - 2 * margin });
  } else {
    const size = digits([{ text: String(card.number), px: 290, color: colors.red }, { text: `/${card.total}`, px: 120, color: colors.ink, gap: 14 }], margin, 462);
    const at = margin + size + 50;
    wrap(card.text, at, card.text.length > 34 ? 350 : 400, { px: 58, room: width - margin - at, step: 78 });
  }
  rule(margin, 516, width - 2 * margin);
  const column = (width - 2 * margin) / (card.cells.length + .5); // the first one holds the longest text
  card.cells.forEach((cell, i) => {
    const edge = margin + (i ? (i + .5) * column : 0);
    const left = edge + (i ? 30 : 0);
    if (i) rule(edge, 540, 136, true);
    write(String(cell.number), left, 606, { px: 76, color: cell.used ? colors.orange : colors.ink });
    wrap(cell.text, left, 648, { px: 29, weight: 500, room: (i ? column : column * 1.5) - 50, step: 36, color: colors.soft });
  });
  if (first) {
    rule(margin, 704, width - 2 * margin);
    const size = digits([{ text: `${card.number}/${card.total}`, px: 44, color: colors.ink }], margin, 766);
    write(card.text, margin + size + 20, 764, { px: 40, weight: 600, room: width - 2 * margin - size - 20 });
  }
}

/** One test of one app: before, and after its switch. */
function drawTest(canvas, card) {
  const { width, margin, write, wrap, rule } = openCard(canvas, { title: card.title, subtitle: card.subtitle, date: card.date.slice(0, 10) });
  const half = (width - 2 * margin) / 2;
  const both = card.after !== null;
  const room = both ? half - 50 : width - 2 * margin;
  const n = x => x.toLocaleString('en');
  write(n(card.before), margin, 500, { px: 250, color: card.before ? PAPER.red : PAPER.green, room });
  wrap(card.beforeText, margin, 575, { px: 44, room, step: 56 });
  if (both) {
    rule(margin + half, 290, 340, true);
    write(n(card.after), margin + half + 50, 500, { px: 250, color: card.after ? PAPER.red : PAPER.green, room });
    wrap(card.afterText, margin + half + 50, 575, { px: 44, room, step: 56 });
  }
  if (card.note) { rule(margin, 690, width - 2 * margin); write(card.note, margin, 755, { px: 40, weight: 500, color: PAPER.soft, room: width - 2 * margin }); }
}

/** The data of this computer that was in the messages, in words. */
function ownData({ found }) {
  const w = words();
  return [...new Set(found.filter(f => f.what !== 'decoySecret').map(f => w.identity[f.what.replace(/ \d+$/, '')] + (f.form === 'plain' ? '' : ` (${w.live.hashed})`)))];
}
/** What one app sent, who received it, why, and what stops it. `action` is a button of the live page, or nothing. */
function explainView({ on, off }, switches, action = null) {
  const w = words();
  const x = w.explain;
  const { recording, kinds, to, notFound } = on.explained;
  const n = value => value.toLocaleString('en');
  const mine = switches.find(s => s.canApply) || switches[0];
  return el('div', { class: 'explain' },
    recording && el('p', { class: 'alarm' }, x.recording(recording.company)),
    kinds.length > 0 && [el('h4', {}, x.kinds), el('ul', {}, kinds.map(k => el('li', {}, el('strong', {}, `${x.kind[k.kind][0]} (${n(k.n)}): `), x.kind[k.kind][1])))],
    el('h4', {}, x.to), el('ul', {}, to.filter(t => t.events || t.bytes).slice(0, 6).map(t => el('li', {}, el('bdi', {}, t.company || t.host), ': ', x.service[t.service], t.events ? ` (${n(t.events)})` : ''))),
    mine?.why && [el('h4', {}, x.why), el('p', {}, keepOrder(mine.why[lang]), ' ', el('a', { href: mine.source, rel: 'noreferrer', target: '_blank' }, w.official))],
    notFound.length > 0 && el('p', { class: 'soft' }, x.notFound, ' ', join(notFound.map(f => w.identity[f])), '.'),
    mine && [el('h4', {}, x.fix),
      off && el('p', {}, el('strong', {}, x.tested(n(on.events), n(off.events))), recording && !off.explained.recording ? ` ${x.recordingStopped}` : '', off.events > 0 ? ` ${x.stillSends}` : ''),
      off && ownData(off).length > 0 && el('p', {}, x.stillFound, ' ', join(ownData(off)), '.'),
      action || (mine.canApply && mine.state !== 'off' && [el('p', {}, x.command), el('code', { class: 'code', dir: 'ltr' }, `npx check-everything off "${mine.programs?.[0] || mine.program}"`)]),
      mine.state === 'off' && el('p', { class: 'off' }, w.isOff),
      mine.keeps && el('p', { class: 'soft' }, keepOrder(mine.keeps[lang]))]);
}
