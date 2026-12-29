import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectCode, gradeMatch } from '../src/inspect/code.mjs';
import { inspectMany } from '../src/inspect/pool.mjs';
import { filesRead, isKeyFile } from '../src/inspect/agents.mjs';
import { readTomlServers, remoteHost } from '../src/inspect/servers.mjs';
import { addEvidence, addRecordings, finish, summarize } from '../src/inspect/collect.mjs';
import { gathered, looksEncrypted } from '../src/inspect/hidden.mjs';
import { runCheck, loadChecks } from '../src/affected/index.mjs';
import { card, message } from '../src/report/words.mjs';
import { findProblems } from '../src/inspect/problems.mjs';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { redact } from '../src/lib/redact.mjs';
import { parseJson } from '../src/lib/system.mjs';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-inspect-'));
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
const program = (name, files) => {
  const dir = path.join(temp, name);
  for (const [file, content] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), content); }
  return dir;
};
function asar(files) {
  const index = { files: {} };
  let offset = 0;
  for (const [name, text] of Object.entries(files)) { index.files[name] = { size: Buffer.byteLength(text), offset: String(offset) }; offset += Buffer.byteLength(text); }
  const json = Buffer.from(JSON.stringify(index));
  const padded = Math.ceil(json.length / 4) * 4;
  const head = Buffer.alloc(16);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(padded + 8, 4); head.writeUInt32LE(padded + 4, 8); head.writeUInt32LE(json.length, 12);
  return Buffer.concat([head, json, Buffer.alloc(padded - json.length), ...Object.values(files).map(f => Buffer.from(f))]);
}

test('finds code that reads the device identity, in plain files, archives and Windows programs', () => {
  assert.equal(inspectCode(program('plain', { 'a.js': 'execSync("ioreg -rd1 -c IOPlatformExpertDevice | grep IOPlatformUUID")' })).findings.device.IOPlatformUUID.grade, 'reads');
  assert.equal(inspectCode(program('asar', { 'app.asar': asar({ 'main.js': 'fs.readFileSync("/etc/machine-id")' }) })).findings.device['/etc/machine-id'].file, 'app.asar/main.js');
  assert.ok(inspectCode(program('exe', { 'a.exe': Buffer.concat([Buffer.from('MZ'), Buffer.from('MachineGuid', 'utf16le')]) })).findings.device.MachineGuid);
});
test('a name alone is weaker than a reading call, and comments are left out', () => {
  assert.equal(inspectCode(program('named', { 'a.js': 'const list = ["MachineGuid"];' })).findings.device.MachineGuid.grade, 'named');
  assert.deepEqual(inspectCode(program('comment', { 'a.js': '// uses MachineGuid on Windows\nlet a = 1;' })).findings, {});
  const text = 'x = 1; /* MachineGuid */';
  assert.equal(gradeMatch(text, text.indexOf('MachineGuid'), 11), 'comment');
});
test('counts what it did not open', () => {
  const { unseen } = inspectCode(program('zip', { 'a.zip': 'PK', 'broken.asar': 'xxxxxxxxxxxxxxxxxxxx' }));
  assert.equal(unseen.archives, 1);
  assert.equal(unseen.unread, 1);
});
test('one broken program does not stop the others', async () => {
  const results = await inspectMany([{ paths: [path.join(temp, 'missing')] }, { paths: [program('ok', { 'a.js': 'desktopCapturer.getSources()' })] }]);
  assert.ok(results[0].error);
  assert.ok(results[1].findings.screen);
});
test('MCP servers: only servers on the internet receive data', () => {
  const servers = readTomlServers('[mcp_servers.docs]\nurl = "https://mcp.example.com/x"\n[mcp_servers."my tool"]\ncommand = "node"\nargs = ["a.js"]\n[mcp_servers.docs.env]\nKEY = "secret"\n[other]\nurl = "https://no.example"');
  assert.deepEqual(Object.keys(servers), ['docs', 'my tool']);
  assert.equal(remoteHost(servers.docs), 'mcp.example.com');
  assert.equal(remoteHost(servers['my tool']), null);
  assert.equal(remoteHost({ url: 'http://localhost:3000' }), null);
  assert.equal(remoteHost({ command: 'npx', args: ['mcp-remote', 'https://r.example/sse'] }), 'r.example');
});
test('files an agent opened, from its transcript', async () => {
  const line = file => JSON.stringify({ message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: file } }] } });
  const dir = program('chats', { 'p/one.jsonl': [line('/a/.env'), line('/a/b.txt'), line('/a/b.txt'), 'broken "tool_use" "file_path"'].join('\n') });
  const result = await filesRead([dir], 0);
  assert.deepEqual([result.sessions, result.files, result.keyFiles], [1, 2, ['/a/.env']]);
  for (const f of ['.env.local', 'x/id_ed25519', 'a.p8', '.npmrc']) assert.ok(isKeyFile(f), f);
  for (const f of ['.env.example', 'keyboard.js', 'environment.ts']) assert.ok(!isKeyFile(f), f);
});
test('levels: the strongest evidence counts, and an offline recording never means sent', () => {
  const make = () => [{ kind: 'agent', name: 'Claude Code', data: {} }, { kind: 'app', name: 'Quiet', data: {} }];
  const recording = { program: 'claude', found: [{ what: 'machineId', host: 'api.example' }, { what: 'networkCard 2', host: 'api.example' }] };
  const agents = [{ command: 'claude', name: 'Claude Code' }];
  const offline = make();
  addRecordings([{ ...recording, offline: true }], offline, agents);
  assert.deepEqual(offline[0].data, {});
  const items = make();
  addEvidence(items[0], 'device', 'can', { source: 'code' });
  addRecordings([recording], items, agents);
  assert.equal(items[0].data.device.level, 'sent');
  assert.deepEqual(items[0].data.device.evidence[1].what, ['machineId', 'networkCard']);
  const summary = summarize(finish(items));
  assert.deepEqual(summary.data, [{ type: 'device', can: 1, used: 1, sent: 1 }]);
  assert.deepEqual(summary.levels, { none: 1, named: 0, can: 0, used: 0, sent: 1 });
});
test('secrets are hidden in evidence', () => {
  const out = redact('api_key="abcdef123456" https://me:pw@host/ sk-abcdefghijklmnopqrst ' + os.homedir());
  for (const secret of ['abcdef123456', 'me:pw', 'abcdefghijklmnopqrst', os.homedir()]) assert.ok(!out.includes(secret), secret);
});
test('settings files with comments', () => assert.deepEqual(parseJson('{ // note\n "a": "http://x//y", /* b */ "c": [1,2,], }'), { a: 'http://x//y', c: [1, 2] }));

// The shape of the code that Patrick Wardle published from the affected version of Claude Desktop.
const COLLECTS = 'var D={d1:()=>/^[\\d.]+/.exec(process.getSystemVersion())?.[0],d3:()=>process.arch,d4:()=>r.app.runningUnderARM64Translation??!1,d6:()=>s.default.cpus().length,d7:()=>Math.round(s.default.totalmem()/2**20),d8:()=>r.app.getGPUInfo("basic"),d12:()=>r.screen.getPrimaryDisplay().colorDepth,d13:()=>Math.floor(s.default.uptime()/60),d18:()=>r.app.getSystemLocale(),d21:()=>Intl.DateTimeFormat().resolvedOptions().timeZone,d22:()=>r.powerMonitor.isOnBatteryPower(),d23:()=>r.powerMonitor.getSystemIdleTime()};';
const OPENS = 'const p=join(resources,"quiet-bird.bin");const k=createDecipheriv("aes-256-gcm",key,iv);';
const CRASH_REPORT = 'let e={os:v.release(),boot:v.uptime(),memory:v.totalmem(),cpu:v.cpus(),name:v.hostname(),screen:s.getPrimaryDisplay()};';
const locked = randomBytes(60_000);

test('a hidden check is found without knowing its name', () => {
  const look = (name, files) => inspectCode(program(name, { 'app.asar': asar(files) })).hidden;
  const both = look('hidden-both', { 'index.js': COLLECTS, 'worker.js': OPENS, 'quiet-bird.bin': locked });
  assert.equal(both.level, 'danger');
  assert.ok(both.details.length >= 9);
  assert.deepEqual(both.locked, ['app.asar/quiet-bird.bin']);
  assert.equal(look('hidden-code', { 'index.js': COLLECTS }).level, 'warning');
  assert.equal(look('hidden-file', { 'worker.js': OPENS, 'quiet-bird.bin': locked }).level, 'note');
  assert.equal(look('ordinary', { 'index.js': CRASH_REPORT, 'data.bin': gzipSync(randomBytes(40_000)) }), null);
  assert.equal(look('apart', { 'index.js': COLLECTS.replaceAll(',d', ',' + ' '.repeat(3000) + 'd') }), null);
});
test('compressed and known formats do not count as encrypted', () => {
  assert.ok(looksEncrypted('a.bin', locked));
  assert.ok(!looksEncrypted('a.bin', gzipSync(locked)));
  assert.ok(!looksEncrypted('a.docx', locked));
  assert.ok(!looksEncrypted('a.bin', Buffer.alloc(60_000, 'text ')));
  assert.ok(gathered(CRASH_REPORT).length < 9);
});
test('the code of a known story in the installed app turns the picture into a warning', () => {
  const check = loadChecks().find(c => c.id === '2026-12-claude-desktop-device-check');
  const { stories } = inspectCode(program('story', { 'app.asar': asar({ 'index.js': 'open("umber-finch.bin")' }) }));
  const quiet = { ...check, folders: {} };
  const found = runCheck(quiet, { code: stories[check.id], version: '1.0' });
  assert.equal(found.result, 'code');
  assert.equal(runCheck(quiet, { version: '1.0' }).result, 'nothing-found');
  assert.deepEqual(findProblems({ affected: [found], items: [{ name: 'Claude', data: {}, hidden: { level: 'danger' } }] }), [{ app: 'Claude Desktop', kind: 'code', level: 3 }]); // one program, one entry
});
test('the picture names every program with a finding, and no other', () => {
  const date = '2026-12-29T10:00:00.000Z';
  const items = [{ name: 'Quiet', data: {} }, { name: 'Any App', data: {}, hidden: { level: 'danger' } }, { name: 'Agent', data: { device: { level: 'sent' } } }, { name: 'Note', data: {}, hidden: { level: 'note' } }];
  const tested = (n, day = date) => ({ on: { date: day, eventsWithDevice: n, seconds: 45 } });
  const tests = { Editor: tested(1329), Silent: tested(0), Old: tested(5, '2026-10-01T10:00:00.000Z'), Off: tested(9) };
  const affected = [{ result: 'nothing-found', check: { app: { name: 'Claude Desktop', names: ['Claude'] } } }];
  const problems = findProblems({ items, tests, affected, date, stop: { switches: [{ program: 'Off', programs: ['Off'], state: 'off' }] } });
  assert.deepEqual(problems.map(p => [p.app, p.kind]), [['Any App', 'hidden'], ['Agent', 'sent'], ['Editor', 'events']]);
  assert.deepEqual(problems.map(p => p.level), [3, 2, 1]);
  assert.deepEqual(card('en', { levels: { can: 1, used: 0, sent: 0 }, data: [], sensors: { used: 0 }, total: 2 }, problems).cells.map(c => c.number), [1, 1, 1]);
  const summary = { levels: { can: 1, used: 0, sent: 0 }, data: [], sensors: { used: 0 }, total: 2 };
  for (const lang of ['ar', 'en']) {
    const text = message(lang, summary, null, problems);
    for (const name of ['Any App', 'Agent', 'Editor', '1,329']) assert.ok(text.includes(name), name);
    for (const name of ['Claude', 'Quiet', 'Silent', 'Old', 'Off']) assert.ok(!text.includes(name), name);
    assert.ok(!card(lang, summary, []).problems.length && !message(lang, summary, null, []).includes('Claude'));
    for (const kind of ['ran', 'started', 'code', 'hidden', 'secret', 'opened', 'sealed', 'asks', 'records', 'sent', 'gathers', 'events']) assert.ok(card(lang, summary, [{ app: 'A', kind, level: 1, n: 3, seconds: 45 }]).problems[0].text);
  }
});
