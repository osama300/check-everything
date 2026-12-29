// What each system prints, and how it is read. The samples are shortened copies of real or documented output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLsof, parseNettop, parsePlist, parseRequests, parseSensors, parseSigner } from '../src/platform/mac.mjs';
import { fromFileTime, parseApps, parseStore, parseTraffic } from '../src/platform/windows.mjs';
import { parseDesktopFile, parseMicrophone, parsePermissions, parseSs } from '../src/platform/linux.mjs';

test('macOS: permissions, signer and web shortcuts', () => {
  const info = parsePlist('<key>CFBundleIdentifier</key><string>com.example.app</string><key>CFBundleShortVersionString</key><string>2.1</string><key>NSCameraUsageDescription</key><string>calls</string>');
  assert.deepEqual(info, { version: '2.1', bundle: 'com.example.app', declares: ['camera'], shortcut: false });
  assert.equal(parsePlist('<key>CFBundleIdentifier</key><string>com.google.Chrome.app.abc</string>').shortcut, true);
  assert.equal(parseSigner('Authority=Developer ID Application: Example Inc. (ABCDE12345)\nAuthority=Apple Root CA'), 'Example Inc.');
});

test('macOS: camera and microphone from the menu bar list', () => {
  const line = (time, list) => `2026-12-29 ${time}.000 Df ControlCenter[1:2] [com.apple.controlcenter:sensor-indicators] Sorted active attributions from SystemStatus update: [${list}]`;
  const uses = parseSensors([line('10:00:00', '[mic] Meet App (com.example.meet)'), line('10:05:00', '[mic] Meet App (com.example.meet), [cam] Meet App (com.example.meet)'), line('10:30:00', ''), line('11:00:00', '[mic] Meet App (com.example.meet)')].join('\n'));
  const microphone = uses.find(u => u.data === 'microphone');
  assert.equal(microphone.times, 2);
  assert.equal(microphone.name, 'Meet App');
  const camera = uses.find(u => u.data === 'camera');
  assert.equal(camera.last - camera.first, 25 * 60000);
});

test('macOS: a check of the own status is not use', () => {
  const log = (id, preflight, value) => [
    `2026-12-29 10:00:00.000 I tccd AUTHREQ_CTX: msgID=${id}, function=TCCAccessRequest, service="kTCCServiceAddressBook", preflight=${preflight},`,
    `2026-12-29 10:00:00.000 I tccd AUTHREQ_ATTRIBUTION: msgID=${id}, attribution={responsible={TCCDProcess: identifier=com.example.mail, pid=1, responsible_path=/Applications/Mail2.app/Contents/MacOS/Mail2, binary_path=/x}}`,
    `2026-12-29 10:00:00.000 I tccd AUTHREQ_RESULT: msgID=${id}, authValue=${value}, authReason=4`].join('\n');
  assert.equal(parseRequests(log('1.1', 'yes', 2)).length, 0);
  assert.equal(parseRequests(log('1.2', 'no', 0)).length, 0);
  assert.deepEqual(parseRequests(log('1.3', 'no', 2)).map(u => [u.name, u.data, u.times]), [['Mail2', 'contacts', 1]]);
});

test('macOS: traffic of names with spaces and dots, and addresses', () => {
  assert.deepEqual(parseNettop(',bytes_in,bytes_out,\nGoogle Chrome H.31203,500,20,\nnode.js.7,1,2,').map(r => [r.name, r.pid, r.sent]), [['Google Chrome H', 31203, 20], ['node.js', 7, 2]]);
  assert.deepEqual(parseLsof('p10\nn10.0.0.2:5000->93.184.216.34:443\nn127.0.0.1:1->127.0.0.1:2\np11\nn[2001:db8::1]:5->[2001:db8::2]:443\nn*:53'), [{ pid: 10, address: '93.184.216.34' }, { pid: 11, address: '2001:db8::2' }]);
});

test('Windows: programs, without folders that many programs share', () => {
  const apps = parseApps(JSON.stringify([
    { name: 'Zoom', version: '6', by: 'Zoom', dir: 'C:\\Program Files\\Zoom\\' }, { name: 'Shared', dir: 'C:\\Program Files' }, { name: 'Tool', icon: '"C:\\Users\\a\\AppData\\Tool\\tool.exe",0' },
    { name: 'System', dir: 'C:\\Windows\\System32' }, { name: 'Gone', dir: 'C:\\Gone\\App' }]), dir => !/Gone/.test(dir));
  assert.deepEqual(apps.map(a => [a.name, a.paths[0]]), [['Zoom', 'C:\\Program Files\\Zoom'], ['Tool', 'C:\\Users\\a\\AppData\\Tool']]);
  assert.deepEqual(parseApps('not json'), []);
});

test('Windows: use of camera and microphone', () => {
  assert.equal(fromFileTime('133799904000000000'), Date.UTC(2024, 11, 30, 0, 0, 0));
  const [desktop, store] = parseStore(JSON.stringify([
    { c: 'webcam', p: 'C:#Program Files#Zoom#bin#Zoom.exe', v: 'Allow', a: '133799904000000000', z: '0' }, { c: 'microphone', p: 'App_8wekyb3d8bbwe', v: 'Deny', a: '0', z: '0' }, { c: 'unknown', p: 'x', v: 'Allow', a: '0', z: '0' }]));
  assert.equal(desktop.id, 'C:\\Program Files\\Zoom\\bin\\Zoom.exe');
  assert.deepEqual([desktop.name, desktop.data, desktop.allowed, desktop.stop], ['Zoom', 'camera', true, 0]);
  assert.equal(store.allowed, false);
});

test('Windows: traffic, one or many networks, or not available', () => {
  assert.equal(parseTraffic(''), null);
  assert.deepEqual(parseTraffic('[]'), []);
  assert.deepEqual(parseTraffic(JSON.stringify([{ id: 'a', name: 'A', sent: '10', received: '1' }, { id: 'a', name: 'A', sent: '5', received: '1' }])), [{ id: 'a', name: 'A', sent: 15, received: 2 }]);
});

test('Linux: menu entries, connections, microphone and permissions', () => {
  assert.deepEqual(parseDesktopFile('[Desktop Entry]\nType=Application\nName=Code\nExec=env A=1 /usr/share/code/code --new-window %F'), { name: 'Code', program: '/usr/share/code/code' });
  assert.equal(parseDesktopFile('Type=Application\nNoDisplay=true\nExec=x'), null);
  const [node, other] = parseSs([
    'ESTAB 0 0 10.0.0.5:51234 1.2.3.4:443 users:(("node (a)",pid=4242,fd=23)) uid:1000 ino:5 sk:1f cgroup:/x cubic bytes_sent:18231 bytes_retrans:120 bytes_acked:18112 bytes_received:90211',
    'ESTAB 0 0 [::ffff:10.0.0.5]:22 [2001:db8::9]:5000 ino:6 sk:20 cubic', 'ESTAB 0 0 127.0.0.1:1 127.0.0.1:2 sk:21'].join('\n'));
  assert.deepEqual([node.key, node.name, node.pid, node.address, node.sent, node.received], ['1f', 'node (a)', 4242, '1.2.3.4', 18111, 90211]);
  assert.deepEqual([other.pid, other.address, other.sent], [null, '2001:db8::9', 0]);
  assert.deepEqual(parseMicrophone('[{"corked":false,"properties":{"application.name":"Firefox","application.process.id":"42"}},{"corked":true,"properties":{}}]'), [{ pid: 42, name: 'Firefox', data: 'microphone' }]);
  assert.deepEqual(parsePermissions('Table\tObject\tApp\tPermissions\tData\ndevices\tcamera\torg.example.Cam\tyes\t0x00\ndevices\tcamera\torg.example.No\tno\t0x00', 'camera'), [{ id: 'org.example.Cam', data: 'camera' }]);
});
