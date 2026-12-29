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
  return Buffer.concat([head, json, Buffer.alloc(padded - json.length), Buffer.from(Object.values(files).join(''))]);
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
