import path from 'node:path';
import { home, exists, list, realPath, run, runBoth } from '../lib/system.mjs';

// ---------- installed programs ----------

function apps() {
  const found = new Map();
  const visit = (dir, depth) => {
    for (const entry of list(dir)) {
      const full = path.join(dir, entry.name);
      if (entry.name.endsWith('.app')) {
        const real = realPath(full);
        if (!isSystem(real)) found.set(real, { name: entry.name.slice(0, -4), paths: [real] });
      } else if (entry.isDirectory() && depth && !entry.name.startsWith('.')) visit(full, depth - 1);
    }
  };
  visit('/Applications', 2);
  visit(home('Applications'), 2);
  return [...found.values()];
}

// Apple requires a reason text for each permission, so the key being present means the app may ask for that data.
const DECLARES = [
  ['NSCamera', 'camera'], ['NSMicrophone', 'microphone'], ['NSSpeechRecognition', 'microphone'], ['NSLocation', 'location'], ['NSContacts', 'contacts'],
  ['NSCalendars', 'calendar'], ['NSReminders', 'calendar'], ['NSPhotoLibrary', 'photos'], ['NSScreenCapture', 'screen'], ['NSBluetooth', 'nearby'],
  ['NSLocalNetwork', 'nearby'], ['NSDesktopFolder', 'files'], ['NSDocumentsFolder', 'files'], ['NSDownloadsFolder', 'files'],
];
// Browsers save a web page as a tiny program of its own. It holds no code worth inspecting.
const WEB_SHORTCUT = /^(?:com\.(?:google\.Chrome|microsoft\.edgemac|brave\.Browser|openai\.atlas\.web)|org\.chromium\.Chromium)\S*\.app\./;

export function parsePlist(xml) {
  const value = key => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)`).exec(xml)?.[1] || null;
  const keys = [...xml.matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)].map(m => m[1]);
  const bundle = value('CFBundleIdentifier');
  return {
    version: value('CFBundleShortVersionString') || value('CFBundleVersion'),
    bundle,
    declares: [...new Set(DECLARES.filter(([prefix]) => keys.some(k => k.startsWith(prefix))).map(([, data]) => data))],
    shortcut: WEB_SHORTCUT.test(bundle || ''),
  };
}
export function parseSigner(text) {
  const first = /Authority=(.+)/.exec(text)?.[1] || '';
  if (/^Apple Mac OS Application Signing|^Apple iPhone OS/.test(first)) return 'App Store';
  return /^Developer ID Application: (.+?)(?: \([A-Z0-9]{10}\))?$/.exec(first)?.[1] || null;
}
function facts(app) {
  const plist = path.join(app.paths[0], 'Contents/Info.plist');
  const info = parsePlist(exists(plist) ? run('plutil', ['-convert', 'xml1', '-o', '-', plist]) : '');
  return { ...info, by: parseSigner(runBoth('codesign', ['-dvv', app.paths[0]])) };
}

// ---------- access the person has granted ----------

const SERVICES = {
  Camera: 'camera', Microphone: 'microphone', SpeechRecognition: 'microphone', AddressBook: 'contacts', Calendar: 'calendar', Reminders: 'calendar', Photos: 'photos',
  ScreenCapture: 'screen', ListenEvent: 'keyboard', Accessibility: 'keyboard', BluetoothAlways: 'nearby',
  SystemPolicyAllFiles: 'files', SystemPolicyDocumentsFolder: 'files', SystemPolicyDesktopFolder: 'files', SystemPolicyDownloadsFolder: 'files',
};
/** Works only when the terminal has Full Disk Access. Otherwise the list is empty and the report says so. */
function allowed() {
  const query = "select replace(service,'kTCCService',''), client from access where auth_value=2";
  return [home('Library/Application Support/com.apple.TCC/TCC.db'), '/Library/Application Support/com.apple.TCC/TCC.db']
    .flatMap(db => run('sqlite3', ['-readonly', db, query]).split('\n'))
    .map(line => line.split('|'))
    .filter(([service, client]) => client && SERVICES[service])
    .map(([service, client]) => ({ id: client, data: SERVICES[service] }));
}

// ---------- use that macOS recorded ----------

const SENSORS = { mic: 'microphone', cam: 'camera', loc: 'location', screen: 'screen' };
const timeOf = line => Date.parse(line.slice(0, 23).replace(' ', 'T'));

/** macOS logs the full list behind the coloured dots in the menu bar each time it changes. */
export function parseSensors(log) {
  const uses = new Map();
  let active = new Set();
  for (const line of log.split('\n')) {
    const text = /SystemStatus update: \[(.*)\]\s*$/.exec(line)?.[1];
    if (text === undefined) continue;
    const at = timeOf(line);
    const now = new Set();
    for (const [, sensor, name, id] of text.matchAll(/\[(\w+)\] (.+?) \(([\w.-]+)\)/g)) {
      const data = SENSORS[sensor];
      if (!data) continue;
      const key = `${id}|${data}`;
      now.add(key);
      const use = uses.get(key) || { id, name, data, first: at, last: at, times: 0 };
      if (!active.has(key)) use.times++;
      use.last = at;
      uses.set(key, use);
    }
    for (const key of active) if (!now.has(key)) uses.get(key).last = at;
    active = now;
  }
  return [...uses.values()];
}

/** Requests that macOS answered with "allowed". Checks that a program makes only to see its own status are left out. */
export function parseRequests(log) {
  const requests = new Map();
  const uses = new Map();
  for (const line of log.split('\n')) {
    const id = /msgID=([\d.]+)/.exec(line)?.[1];
    if (!id) continue;
    if (line.includes('AUTHREQ_CTX')) {
      const data = SERVICES[/service="?kTCCService(\w+)/.exec(line)?.[1]];
      if (data && line.includes('preflight=no')) requests.set(id, { data });
    } else if (line.includes('AUTHREQ_ATTRIBUTION')) {
      const request = requests.get(id);
      const who = /(?:responsible|accessing)=\{TCCDProcess: identifier=([^,]+),.*?(?:responsible_path|binary_path)=([^,}]+)/.exec(line);
      if (request && who) Object.assign(request, { id: who[1], path: who[2] });
    } else if (line.includes('AUTHREQ_RESULT') && requests.has(id)) {
      const { id: app, path: file, data } = requests.get(id);
      requests.delete(id);
      if (!app || isSystem(file) || !/authValue=2\b/.test(line)) continue;
      const at = timeOf(line);
      const key = `${app}|${data}`;
      const use = uses.get(key) || { id: app, path: file, name: path.basename(rootOf(file), '.app'), data, first: at, last: at, times: 0 };
      use.times++;
      use.last = at;
      uses.set(key, use);
    }
  }
  return [...uses.values()];
}

/** Reading the list of requests takes long, so a full scan leaves it out and the watch reads it one hour at a time. */
function history(since, { requests: withRequests = false } = {}) {
  const start = new Date(since - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ');
  const read = predicate => run('/usr/bin/log', ['show', '--start', start, '--style', 'compact', '--predicate', predicate], { timeout: 180000 });
  const sensors = parseSensors(read('subsystem == "com.apple.controlcenter" AND category == "sensor-indicators" AND eventMessage BEGINSWITH "Sorted active"'));
  const requests = !withRequests ? [] : parseRequests(read('subsystem == "com.apple.TCC" AND (eventMessage BEGINSWITH "AUTHREQ_CTX" OR eventMessage BEGINSWITH "AUTHREQ_ATTRIBUTION" OR eventMessage BEGINSWITH "AUTHREQ_RESULT")'));
  // The camera and microphone are taken from the menu bar list, because a request alone does not mean that recording started.
  return { uses: [...sensors, ...requests.filter(r => !['camera', 'microphone', 'screen'].includes(r.data))], traffic: null };
}

// ---------- what is happening now ----------

export function parseNettop(text) {
  return text.split('\n').slice(1).map(line => /^(.+)\.(\d+),(\d+),(\d+),?$/.exec(line.trim())).filter(Boolean)
    .map(([, name, pid, received, sent]) => ({ key: `${pid}:${name}`, name, pid: +pid, sent: +sent, received: +received }));
}
export function parseLsof(text) {
  const out = [];
  let pid;
  for (const line of text.split('\n')) {
    if (line[0] === 'p') pid = +line.slice(1);
    const address = line[0] === 'n' && /->\[?([^\]]+?)\]?:\d+$/.exec(line)?.[1];
    if (address && !/^(127\.|::1$|fe80:)/i.test(address)) out.push({ pid, address });
  }
  return out;
}
function sample() {
  const paths = new Map(run('ps', ['-axo', 'pid=,comm=']).split('\n').map(l => /^\s*(\d+)\s+(.+)$/.exec(l)).filter(Boolean).map(m => [+m[1], m[2]]));
  const idle = /"HIDIdleTime" = (\d+)/.exec(run('ioreg', ['-c', 'IOHIDSystem', '-r', '-d1']))?.[1];
  const withPath = rows => rows.map(r => ({ ...r, path: paths.get(r.pid) || null }));
  return {
    idle: idle ? Number(idle) / 1e9 : null,
    traffic: withPath(parseNettop(run('nettop', ['-P', '-L', '1', '-x', '-J', 'bytes_in,bytes_out']))),
    peers: withPath(parseLsof(run('lsof', ['-nP', '-i', '-F', 'pn']))),
    live: [], // macOS keeps its own record, read by history()
  };
}

// ---------- which program does a file belong to ----------

function isSystem(file) { return /^\/(?:System|usr\/(?:bin|sbin|libexec|lib)|sbin|bin|Library\/Apple)\//.test(file || ''); }
function rootOf(file) { return /^(.*?\.app)(?:\/|$)/.exec(file || '')?.[1] || file; }

export const mac = { name: 'macOS', every: 15, apps, facts, allowed, history, sample, rootOf, isSystem };
