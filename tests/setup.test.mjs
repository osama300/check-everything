import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIENTS } from '../src/setup/clients.mjs';
import { apply, changeConfig, serverCommand } from '../src/setup/index.mjs';
import { handle, TOOLS } from '../src/mcp.mjs';

const server = { command: 'node', args: ['/x/cli.mjs', 'mcp'] };
const client = id => CLIENTS.find(c => c.id === id);

test('adding and removing leaves every config as it was', () => {
  const json = JSON.stringify({ theme: 'dark', mcpServers: { other: { command: 'a' } } }, null, 2) + '\n';
  const toml = 'model = "x"\n\n[mcp_servers.other]\ncommand = "a"\n';
  for (const c of CLIENTS) {
    const before = c.toml ? toml : c.key[0] === 'mcpServers' ? json : JSON.stringify({ [c.key[0]]: { other: { command: 'a' } } }, null, 2) + '\n';
    const added = changeConfig(c, before, server);
    assert.match(added, /check-everything/, c.id);
    assert.match(added, /other/, c.id);
    assert.equal(changeConfig(c, added, server), null, `${c.id}: adding twice changes nothing`);
    assert.equal(changeConfig(c, added, null), before, `${c.id}: removing brings the old file back`);
  }
});
test('each agent gets the form it expects', () => {
  assert.deepEqual(JSON.parse(changeConfig(client('opencode'), '', server)).mcp['check-everything'].command, ['node', '/x/cli.mjs', 'mcp']);
  assert.ok(JSON.parse(changeConfig(client('opencode'), '{"mcp":{"servers":{}}}', server)).mcp.servers['check-everything']);
  assert.deepEqual(JSON.parse(changeConfig(client('copilot'), '', server)).mcpServers['check-everything'].tools, ['*']);
  assert.ok(JSON.parse(changeConfig(client('vscode'), '', server)).servers['check-everything']);
  assert.match(changeConfig(client('codex'), '', server), /^\[mcp_servers\.check-everything\]\ncommand = "node"\nargs = \["\/x\/cli\.mjs","mcp"\]\n$/);
});
test('a file that cannot be changed safely is left alone', () => {
  assert.throws(() => changeConfig(client('cursor'), '{ // my note\n "mcpServers": {} }', server), /comments/);
  assert.throws(() => changeConfig(client('cursor'), 'not json', server), /not valid/);
});
test('npx copies are temporary, so agents get the npx command', () => {
  assert.equal(serverCommand('/home/a/.npm/_npx/1/node_modules/check-everything/src/cli.mjs', 'linux').command, 'npx');
  for (const system of ['linux', 'win32']) assert.ok(serverCommand('/a/_npx/1/cli.mjs', system).args.includes('github:osama300/check-everything'));
  assert.equal(serverCommand('C:\\a\\_npx\\1\\cli.mjs', 'win32').command, 'cmd');
  assert.equal(serverCommand('/opt/ce/src/cli.mjs').args[1], 'mcp');
  assert.ok(!/Cellar/.test(serverCommand('/opt/ce/src/cli.mjs').command) || !process.env.PATH.includes('homebrew'));
});
test('writing keeps a copy, the permissions and a linked file', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-setup-'));
  process.env.CHECK_EVERYTHING_HOME = path.join(temp, 'home');
  const real = path.join(temp, 'real.json');
  const link = path.join(temp, 'link.json');
  fs.writeFileSync(real, 'old', { mode: 0o600 });
  let file = link;
  try { fs.symlinkSync(real, link); } catch { file = real; } // Windows needs a special right for links
  const backup = apply([{ kind: 'server', client: 'Test Agent', file, text: 'new' }]);
  assert.equal(fs.readFileSync(real, 'utf8'), 'new');
  if (process.platform !== 'win32') assert.equal(fs.statSync(real).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(path.join(backup, 'Test-Agent-real.json'), 'utf8'), 'old');
  fs.rmSync(temp, { recursive: true, force: true });
});
test('MCP server answers', async () => {
  const ask = (method, params) => handle({ jsonrpc: '2.0', id: 1, method, params });
  assert.equal((await ask('initialize', {})).result.serverInfo.name, 'check-everything');
  const { tools } = (await ask('tools/list')).result;
  assert.equal(tools.length, Object.keys(TOOLS).length);
  for (const tool of tools) assert.ok(tool.description && tool.annotations && tool.inputSchema && !tool.run);
  assert.ok(JSON.parse((await ask('tools/call', { name: 'am_i_affected' })).result.content[0].text).length);
  assert.equal((await ask('tools/call', { name: 'toString' })).result.isError, true);
  assert.equal((await ask('nope')).error.code, -32601);
  assert.equal(await handle({ method: 'notifications/initialized' }), null);
});
test('a settings file that cannot be read whole is never replaced', async () => {
  const { readSettings } = await import('../src/setup/index.mjs');
  const fsModule = await import('node:fs'); const os = await import('node:os'); const pathModule = await import('node:path');
  const dir = fsModule.mkdtempSync(pathModule.join(os.tmpdir(), 'ce-large-'));
  const file = pathModule.join(dir, 'a.json');
  assert.equal(readSettings(file), '');
  fsModule.writeFileSync(file, '{"a":1}');
  assert.equal(readSettings(file), '{"a":1}');
  assert.throws(() => readSettings(file, 3), /too large/);
  fsModule.writeFileSync(file, Buffer.from([0xff, 0xfe, 0x7b, 0]));
  assert.throws(() => readSettings(file), /plain text/);
  fsModule.rmSync(dir, { recursive: true, force: true });
});
