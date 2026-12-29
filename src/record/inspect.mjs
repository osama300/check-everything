// Reads one outgoing message. It keeps field names, event names and the labels of matched identifiers, never values.
import zlib from 'node:zlib';

const MAX = { maxOutputLength: 2 ** 26 };
const BASE64 = /^[A-Za-z0-9+/_-]{24,}={0,2}$/;
const NAME = /^[@$_A-Za-z][A-Za-z0-9_.$:[\]-]{0,59}$/; // what a field name looks like. Paths, emails and sentences do not
const OPAQUE = /^(?:sk|pk|sdk|key|tok|ghp|xox[a-z])[-_].{8,}$|^(?=.*\d)[A-Za-z0-9_%.=-]{16,}$|^[0-9a-f-]{12,}$|^\d{5,}$/;
const DEVICE_FIELD = /"[^"]*(?:device|machine|install(?:ation)?|hardware|anonymous|stable|fingerprint)[_-]?u?u?id"\s*:/i;
const EVENT_NAME = ['name', 'event', 'eventName', 'event_name', 'eventType', 'event_type'];
const EVENT_TIME = /^(?:time|ts|timestamp|time_?stamp|event_?time|created_?at|client_?timestamp|client_?time|sent_?at|original_?timestamp|date)$/i;

const attempt = work => { try { return work(); } catch { return null; } };
const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);

/** Yields every readable layer: the body, compressed bodies, and text hidden in base64. */
function* layers(raw, depth = 0) {
  yield raw;
  if (depth >= 3 || raw.length < 3) return;
  const start = raw.readUInt16BE(0);
  const open = start === 0x1f8b ? zlib.gunzipSync : raw[0] === 0x78 ? zlib.inflateSync : start === 0x28b5 ? zlib.zstdDecompressSync : null;
  const inner = open && attempt(() => open(raw, MAX));
  if (inner) yield* layers(inner, depth + 1);
  if (raw.length < 2 ** 24) {
    const text = raw.toString('latin1').trim();
    if (BASE64.test(text)) yield* layers(Buffer.from(text, 'base64'), depth + 1);
  }
}
function parse(text) {
  const one = attempt(() => [JSON.parse(text)]);
  if (one) return one;
  // One record on each line. A request that was too long to keep whole ends in half a line, so that one may fail.
  const lines = text.split('\n').filter(l => l.trim());
  const all = lines.flatMap(l => attempt(() => [JSON.parse(l)]) || []);
  return all.length && all.length >= lines.length - 1 ? all : [];
}

export function createInspector({ needles = [], hidden = [] } = {}) {
  const latin = text => Buffer.from(text).toString('latin1');
  const search = needles.map(n => ({ label: n.label, form: n.form, exact: n.form.endsWith('hash'), text: n.form.endsWith('hash') ? n.text : latin(n.text).toLowerCase() }));
  const folders = search.filter(n => n.label === 'currentFolder' && n.form === 'plain').map(n => n.text).sort((a, b) => b.length - a.length);
  const secrets = hidden.map(h => h.toLowerCase());

  /** Programs sometimes use private data as a field name or as part of an address, so anything unusual is hidden. */
  const safe = name => {
    const low = name.toLowerCase();
    return !NAME.test(name) || OPAQUE.test(name) || secrets.some(s => s === low || (s.length >= 5 && low.includes(s))) ? '{hidden}' : name;
  };
  const safePath = text => text.split('/').map(part => part && safe(part)).join('/').slice(0, 200);

  function find(blob, where, hits) {
    const text = blob.toString('latin1');
    const low = text.toLowerCase();
    // The home folder is part of the current folder, so it counts only where it appears by itself.
    const alone = folders.reduce((rest, folder) => rest.replaceAll(folder, ''), low);
    for (const n of search) if ((n.exact ? text : n.label === 'homeFolder' ? alone : low).includes(n.text)) hits.add(`${n.label}|${n.form}|${where}`);
  }
  function walk(value, at, names, strings, depth = 0) {
    if (depth > 12 || names.size > 400) return;
    if (Array.isArray(value)) value.slice(0, 50).forEach(v => walk(v, `${at}[]`, names, strings, depth + 1));
    else if (isObject(value)) {
      for (const [key, inner] of Object.entries(value)) {
        const field = at ? `${at}.${safe(key)}` : safe(key);
        names.add(field);
        walk(inner, field, names, strings, depth + 1);
      }
    } else if (typeof value === 'string' && value.length >= 24) {
      strings.push([at, value]);
      const inner = /^[{[]/.test(value) && attempt(() => JSON.parse(value));
      if (inner) walk(inner, `${at}>`, names, strings, depth + 1);
    }
  }
  /** An event is one record in a list or stream that has a name and a time. This is how programs report what happened in them. */
  function collectEvents(docs, events) {
    const visit = (value, inList, depth) => {
      if (depth > 6) return;
      if (Array.isArray(value)) { value.forEach(v => visit(v, true, depth + 1)); return; }
      if (!isObject(value)) return;
      // Some programs put the name and the time one level deeper, for example in "event_data".
      const name = inList && [value, ...Object.entries(value).filter(([k, v]) => /event/i.test(k) && isObject(v)).map(([, v]) => v)].filter(v => Object.keys(v).some(k => EVENT_TIME.test(k))).map(v => EVENT_NAME.map(k => v[k]).find(n => typeof n === 'string' && n)).find(Boolean);
      if (name) events.push({ name: safePath(name), device: DEVICE_FIELD.test(JSON.stringify(value)) });
      else Object.values(value).forEach(v => visit(v, false, depth + 1));
    };
    docs.forEach(doc => visit(doc, true, 0));
  }
  function body(raw, where) {
    const [names, hits, events] = [new Set(), new Set(), []];
    let readable = !raw.length;
    for (const layer of layers(raw)) {
      find(layer, where, hits);
      const text = layer.toString('utf8');
      if (!text.includes('\ufffd')) readable = true;
      const docs = parse(text);
      const strings = [];
      docs.slice(0, 200).forEach(doc => walk(doc, '', names, strings));
      collectEvents(docs, events);
      for (const [at, value] of strings) {
        for (const inner of [...layers(Buffer.from(value))].slice(1)) {
          find(inner, where, hits);
          parse(inner.toString('utf8')).forEach(doc => walk(doc, `${at}>`, names, []));
        }
      }
    }
    return { fields: [...names].sort().slice(0, 200), hits, events, readable };
  }

  const row = (host, method, size, { fields, hits, events, readable }, more = {}) => ({
    at: Date.now(), host: host.slice(0, 120), method, path: '', query: [], ...more, bytes: size, fields, readable,
    events: events.length, eventsWithDevice: events.filter(e => e.device).length, names: count(events.map(e => e.name)),
    found: [...hits].map(h => { const [what, form, where] = h.split('|'); return { what, form, where }; }),
  });
  return {
    request({ host, method, url, headers, raw }) {
      const encoding = String(headers['content-encoding'] || '');
      const plain = (/^br$/i.test(encoding) && attempt(() => zlib.brotliDecompressSync(raw, MAX))) || raw;
      const result = body(plain, 'body');
      const [address, query = ''] = url.split('?');
      find(Buffer.from(url), 'address', result.hits);
      find(Buffer.from(Object.entries(headers).filter(([k]) => !/^(?:authorization|x-api-key|cookie|proxy-authorization)$/i.test(k)).map(([k, v]) => `${k}: ${v}`).join('\n')), 'headers', result.hits);
      return row(host, method, raw.length, result, { path: safePath(address), query: [...new Set([...new URLSearchParams(query).keys()].map(safe))].slice(0, 40) });
    },
    message: ({ host, raw }) => row(host, 'WEBSOCKET', raw.length, body(raw, 'message')),
  };
}
const count = names => names.reduce((all, name) => { all[name] = (Object.hasOwn(all, name) ? all[name] : 0) + 1; return all; }, Object.create(null));
