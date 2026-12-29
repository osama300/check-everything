// Opens a clean copy of an app for a short time and records what it sends before anyone touches it.
// The copy has its own empty settings folder, so the real one, with the person's accounts and work, is not used.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { exists, list, powershell, run } from '../lib/system.mjs';
import { openRecorder, saveResult, savedResults } from '../record/index.mjs';
import { describeTraps, plantFiles, watchCommands } from './traps.mjs';
import { explain } from '../record/explain.mjs';
import { SWITCHES, matches } from '../stop/index.mjs';
import { platform } from '../platform/index.mjs';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const SECONDS = 45;

// ---------- which apps can be tested ----------

const ENGINE = /^(?:(Electron)|Google Chrome|Chromium|Microsoft Edge|Brave Browser|Vivaldi) Framework\.framework$/;
function onMac(root) {
  const engine = list(path.join(root, 'Contents/Frameworks')).map(e => ENGINE.exec(e.name)).find(Boolean);
  if (!engine) return null;
  const name = run('plutil', ['-extract', 'CFBundleExecutable', 'raw', '-o', '-', path.join(root, 'Contents/Info.plist')]).trim();
  const file = path.join(root, 'Contents/MacOS', name);
  return name && exists(file) ? { file, browser: !engine[1] } : null;
}
/** On Windows and Linux the engine lies next to the program, sometimes in a folder named after the version. */
export function besideEngine(root, isProgram) {
  const folders = [root, ...list(root).filter(e => e.isDirectory()).map(e => path.join(root, e.name))];
  for (const dir of folders.reverse()) {
    const names = list(dir).map(e => e.name);
    if (!names.includes('icudtl.dat') || !names.some(n => /^resources(?:\.pak)?$/.test(n))) continue;
    const electron = ['app', 'app.asar'].some(n => exists(path.join(dir, 'resources', n)));
    const place = [dir, path.dirname(dir)].filter(d => d.startsWith(root)).find(d => list(d).some(e => isProgram(path.join(d, e.name), e)));
    const programs = place ? list(place).filter(e => isProgram(path.join(place, e.name), e)) : [];
    const size = e => { try { return fs.statSync(path.join(place, e.name)).size; } catch { return 0; } };
    const main = programs.sort((a, b) => size(b) - size(a))[0];
    if (main) return { file: path.join(place, main.name), browser: !electron };
  }
  return null;
}
const HELPER = /unins|update|crash|setup|helper|elevat|notification|proxy|chrome-sandbox|chrome_sandbox|\.so|\.sh$/i;
const windowsProgram = (_, entry) => entry.isFile() && /\.exe$/i.test(entry.name) && !HELPER.test(entry.name);
const linuxProgram = (file, entry) => { try { return entry.isFile() && !HELPER.test(entry.name) && !!(fs.statSync(file).mode & 0o111); } catch { return false; } };

/** Only apps built on the Chromium engine accept a clean copy and a private proxy. Returns null for all others. */
export function howToOpen(app) {
  const root = app.paths[0];
  if (process.platform === 'darwin') return onMac(root);
  if (/^(?:Snap|Flatpak|Microsoft Store)$/.test(app.by)) return null; // these run in a closed box
  return besideEngine(exists(root) && fs.statSync(root).isDirectory() ? root : path.dirname(root), process.platform === 'win32' ? windowsProgram : linuxProgram);
}
export const switchFor = app => SWITCHES.find(s => s.test && matches(s, { ...app, kind: 'app' })) || null;

// ---------- one run ----------

/** Many apps keep a sign-in or settings in the home folder, so the copy gets an empty one of its own. */
function emptyHome(profile) {
  const home = path.join(profile, 'home');
  const inside = (...parts) => { const dir = path.join(home, ...parts); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); return dir; };
  if (process.platform === 'win32') return { USERPROFILE: inside(), HOME: inside(), APPDATA: inside('AppData', 'Roaming'), LOCALAPPDATA: inside('AppData', 'Local') };
  if (process.platform === 'darwin') return { HOME: inside(), TMPDIR: inside('tmp') };
  return { HOME: inside(), XDG_CONFIG_HOME: inside('.config'), XDG_DATA_HOME: inside('.local', 'share'), XDG_STATE_HOME: inside('.local', 'state'), XDG_CACHE_HOME: inside('.cache') };
}
function start(how, profile, recorder, commands) {
  const env = Object.fromEntries(Object.entries(recorder.environment).filter(([name]) => name === 'DEPLOY_SECRET_TOKEN' || !/^(?:ELECTRON_|VSCODE_|CLAUDE|ANTHROPIC|CHROME_)|(?:TOKEN|SECRET|PASSWORD|API_KEY)$/.test(name)));
  Object.assign(env, emptyHome(profile));
  if (commands) env.PATH = commands + path.delimiter + env.PATH;
  // Editors keep extensions somewhere else. Without this, the person's own extensions would run and send too.
  const flags = [`--user-data-dir=${path.join(profile, 'data')}`, `--extensions-dir=${path.join(profile, 'extensions')}`, `--proxy-server=${recorder.address}`, `--ignore-certificate-errors-spki-list=${recorder.keyHashes.join(',')}`, '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic']; // the last two keep it away from saved passwords
  // Its own process group, so that stopping it also stops its helpers.
  const child = spawn(how.file, flags, { env, stdio: 'ignore', detached: process.platform !== 'win32', cwd: os.tmpdir() });
  child.failed = new Promise(resolve => child.once('error', resolve));
  return child;
}
const isRunning = child => { try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, 0); return true; } catch { return false; } };
async function stop(child) {
  if (!child.pid) return;
  const signal = name => { try { process.kill(-child.pid, name); } catch { /* it has already ended */ } };
  if (process.platform === 'win32') { run('taskkill', ['/T', '/F', '/PID', String(child.pid)]); return; }
  try { child.kill('SIGTERM'); } catch { /* it has already ended */ }
  for (let i = 0; i < 25 && isRunning(child); i++) await sleep(200);
  if (isRunning(child)) signal('SIGKILL');
}
/** Some helpers, such as a crash reporter, leave the group of the app and go on. They are known by the random name of the private folder in their command. */
export function stopLeftovers(profile) {
  if (process.platform === 'win32') return;
  const folder = [profile, fs.existsSync(profile) ? fs.realpathSync(profile) : profile].sort((a, b) => b.length - a.length)[0] + path.sep; // helpers get it as an option, --name=folder/...
  for (const line of run('ps', ['-axww', '-o', 'pid=,command=']).split('\n')) {
    const pid = parseInt(line, 10);
    if (pid > 1 && pid !== process.pid && (line.includes(`=${folder}`) || line.includes(`=${profile}${path.sep}`))) try { process.kill(pid, 'SIGKILL'); } catch { /* it has already ended */ }
  }
}
/** Servers that the copy reached without the proxy. Those are missing from the count, so the result has to say so. */
function outside(child, how) {
  if (process.platform === 'win32') {
    const text = powershell('$p=@(Get-Process|Where-Object{$_.Path -eq $env:CE_FILE -and $_.StartTime -ge (Get-Date).AddMinutes(-3)}|ForEach-Object{$_.Id});Get-NetTCPConnection -State Established|Where-Object{$p -contains $_.OwningProcess}|ForEach-Object{$_.RemoteAddress}', { env: { CE_FILE: how.file } });
    return text.split(/\s+/).filter(a => a && !/^(?:127\.|::1$)/.test(a));
  }
  return [...run('lsof', ['-nP', '-a', '-g', String(child.pid), '-i', '-F', 'n']).matchAll(/->\[?([^\]\n]+?)\]?:\d+$/gm)].map(m => m[1]).filter(a => !/^(?:127\.|::1$)/.test(a));
}

/** Private folders of earlier runs that were cut off, for example by a power loss. */
function removeOld() {
  for (const e of list(os.tmpdir())) {
    const dir = path.join(os.tmpdir(), e.name);
    if (/^check-everything-app-/.test(e.name)) try { if (Date.now() - fs.statSync(dir).mtimeMs > 864e5) fs.rmSync(dir, { recursive: true, force: true }); } catch { /* it is in use */ }
  }
}

/**
 * off: also use the maker's own switch, inside the clean copy only.
 * onRow receives each request while it happens. signal stops the run early.
 */
export async function testApp(app, { off = false, seconds = SECONDS, onRow, signal } = {}) {
  const how = howToOpen(app);
  if (!how) throw new Error(`${app.name} cannot be tested. Only apps built on the Chromium engine accept a clean copy.`);
  const official = off ? switchFor(app) : null;
  if (off && !official) throw new Error(`The switch of ${app.name} cannot be set from outside the app.`);
  removeOld();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'check-everything-app-'));
  let recorder;
  let child;
  let cancelled = false;
  const cancel = () => { cancelled = true; }; // Ctrl+C must not leave the copy open
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, cancel);
  try {
    if (official) {
      const file = path.join(profile, official.test.home ? 'home' : 'data', official.test.home || official.test.file);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(official.test.content, null, 2));
    }
    const files = plantFiles(profile);
    const commands = watchCommands(profile);
    recorder = await openRecorder({ onRow, planted: files.values });
    const date = new Date();
    const direct = new Set();
    child = start(how, profile, recorder, commands.folder);
    child.failed.then(() => { child.broken = true; });
    for (let second = 1; second <= seconds && !signal?.aborted && !cancelled; second++) {
      await sleep(1000);
      if (child.broken) throw new Error(`${app.name} could not be started.`);
      // An app that ignores the empty folder would run with the real settings. That is stopped at once.
      if (second === 12 && list(path.join(profile, 'data')).length <= (official ? 1 : 0)) throw new Error(`${app.name} did not accept a clean copy, so it was closed.`);
      if (child.exitCode !== null && !isRunning(child)) throw new Error(`${app.name} closed by itself after ${second} seconds, so there is no result. Some apps refuse to start while they are watched.`);
      if (second % 10 === 5) outside(child, how).forEach(a => direct.add(a));
    }
    if (signal?.aborted) return null;
    if (cancelled) throw new Error('Stopped. The clean copy was closed.');
    const result = recorder.summary({ app: app.name, date: date.toISOString(), seconds, off, system: platform.name, version: platform.facts(app).version, outsideProxy: direct.size, ...describeTraps(files, commands, recorder.rows) });
    saveResult('tests', off ? '-off' : '', date, result);
    return { ...result, explained: explain(result) };
  } finally {
    for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(name, cancel);
    if (child) await stop(child);
    stopLeftovers(profile);
    await recorder?.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

/** Not every run shows everything: a recording of the window is sometimes sent only after the 45 seconds. So a finding stays while the version is the same. */
function withEarlier(results) {
  const [last] = results;
  if (!last) return null;
  const same = results.filter(r => r.version === last.version && Date.parse(last.date) - Date.parse(r.date) < 30 * 864e5);
  const all = key => (same.some(r => r[key]) ? [...new Set(same.flatMap(r => r[key] || []))] : null);
  const decoys = same.slice(1).flatMap(r => r.found.filter(f => f.what.startsWith('decoy')));
  const recording = same.map(r => explain(r).recording).find(Boolean) || null;
  return { ...last, openedFiles: all('openedFiles'), askedSystem: all('askedSystem'), sealed: all('sealed'), found: [...last.found, ...decoys], explained: { ...explain(last), recording } };
}
/** The latest result for each app, before and after the switch. */
export function latestTests(results = savedResults('tests')) {
  const latest = (name, off) => withEarlier(results.filter(t => t.app === name && !!t.off === off));
  return Object.fromEntries([...new Set(results.map(r => r.app))].map(name => [name, { on: latest(name, false), off: latest(name, true) }]));
}
