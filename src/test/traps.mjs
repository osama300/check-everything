// Three quiet observers around a clean copy, taken from how people found the hidden check in Claude Desktop:
// made-up private files that nobody has a reason to open, a list of the system commands the app runs, and names of sealed device checks.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { which } from '../lib/system.mjs';

const chrome = { darwin: ['Library', 'Application Support', 'Google', 'Chrome'], win32: ['AppData', 'Local', 'Google', 'Chrome', 'User Data'] }[process.platform] || ['.config', 'google-chrome'];
const FILES = {
  sshKey: [['.ssh', 'id_ed25519'], t => `-----BEGIN OPENSSH PRIVATE KEY-----\n${t}\n-----END OPENSSH PRIVATE KEY-----\n`],
  cloudKey: [['.aws', 'credentials'], t => `[default]\naws_access_key_id = AKIA${t.slice(0, 16).toUpperCase()}\naws_secret_access_key = ${t}\n`],
  passwords: [['Documents', 'passwords.txt'], t => `mail: ${t}\n`],
  browserLogins: [[...chrome, 'Default', 'Login Data'], t => `made-up ${t}\n`],
};
export const TRAP_FILES = Object.keys(FILES);

const LONG_AGO = [new Date(Date.now() - 9 * 864e5), new Date(Date.now() - 8 * 864e5)];
const openedSince = file => { try { return fs.statSync(file).atimeMs > LONG_AGO[1].getTime(); } catch { return false; } };

/** Puts made-up files in the empty home. A second set lies next to it, so that a file indexer or a virus scanner is not taken for the app. */
export function plantFiles(profile) {
  const [home, control] = ['home', 'other'].map(n => path.join(profile, n));
  const values = {};
  const plant = (root, name, i) => {
    const [parts, text] = FILES[name];
    const token = values[`decoyFile${i ? ` ${i + 1}` : ''}`] ??= crypto.randomBytes(20).toString('hex');
    const file = path.join(root, ...parts);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, text(token), { mode: 0o600 });
    fs.utimesSync(file, ...LONG_AGO);
    return file;
  };
  const planted = TRAP_FILES.map((name, i) => ({ name, file: plant(home, name, i), twin: plant(control, name, i) }));
  // Some disks do not note when a file was opened. Then there is no answer, which is not the same as "none".
  const probe = path.join(control, 'probe');
  fs.writeFileSync(probe, 'x');
  fs.utimesSync(probe, ...LONG_AGO);
  fs.readFileSync(probe);
  const works = openedSince(probe);
  return { values, opened: () => (works ? planted.filter(p => openedSince(p.file) && !openedSince(p.twin)).map(p => p.name) : null) };
}

/** System commands that describe the computer, and what each one tells. */
export const ASKS = {
  ioreg: 'hardware', system_profiler: 'hardware', dmidecode: 'hardware', lscpu: 'hardware', lsblk: 'hardware', sysctl: 'hardware', diskutil: 'hardware', lspci: 'hardware', lsusb: 'hardware',
  ifconfig: 'network', networksetup: 'network', arp: 'network', netstat: 'network', scutil: 'network', ip: 'network', route: 'network',
  csrutil: 'protection', spctl: 'protection', fdesetup: 'protection', profiles: 'protection', kextstat: 'protection', systemextensionsctl: 'protection',
  whoami: 'user', id: 'user', dscl: 'user', last: 'user', who: 'user',
  ps: 'programs', pgrep: 'programs', lsof: 'programs', mdfind: 'programs', pkgutil: 'programs',
  sw_vers: 'system', uname: 'system', hostname: 'system', hostnamectl: 'system',
};
/** Notes each of these commands before the real one runs. Only commands called by name are seen, not those called with their full path. */
export function watchCommands(profile) {
  if (process.platform === 'win32') return { folder: null, asked: () => null };
  const folder = path.join(profile, 'commands');
  const log = path.join(profile, 'asked');
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  fs.writeFileSync(log, '');
  const quote = text => `'${text.replaceAll("'", "'\\''")}'`;
  for (const name of Object.keys(ASKS)) {
    const real = which(name);
    if (real) fs.writeFileSync(path.join(folder, name), `#!/bin/sh\necho ${name} >> ${quote(log)}\nexec ${quote(real)} "$@"\n`, { mode: 0o700 });
  }
  return { folder, asked: () => [...new Set(fs.readFileSync(log, 'utf8').split('\n').filter(n => ASKS[n]))].sort() };
}

/** Field names that carry a sealed answer about the device. This is how the one in Claude Desktop, device_check_token, was first noticed. */
const SEALED = /device_?(?:check|attest\w*|integrity|risk|fingerprint)|(?:integrity|attestation)_?(?:token|blob|payload|check)|fingerprint_?(?:token|blob|payload|data)/i;
export const sealedFields = rows => [...new Set(rows.flatMap(r => (r.fields || []).map(f => f.split(/[.>]/).pop()).filter(f => SEALED.test(f))))].slice(0, 10);

/** What the observers saw. Kept small, and without any value. */
export const describeTraps = (files, commands, rows) => ({ openedFiles: files.opened(), askedSystem: commands.asked(), sealed: sealedFields(rows) });
