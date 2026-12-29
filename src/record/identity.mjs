// This computer's own identifiers, so that a recording can look for them in outgoing traffic.
// The values stay in memory and in one private temporary file. Reports hold only their names.
import os from 'node:os';
import crypto from 'node:crypto';
import { powershell, readText, run } from '../lib/system.mjs';

function machine() {
  if (process.platform === 'win32') {
    return {
      machineId: /MachineGuid\s+REG_SZ\s+(\S+)/.exec(run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64']))?.[1],
      serial: powershell('(Get-CimInstance Win32_BIOS).SerialNumber').trim(),
    };
  }
  if (process.platform === 'darwin') {
    const text = run('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice']);
    return { machineId: /"IOPlatformUUID" = "([^"]+)/.exec(text)?.[1], serial: /"IOPlatformSerialNumber" = "([^"]+)/.exec(text)?.[1] };
  }
  return { machineId: (readText('/etc/machine-id') || readText('/var/lib/dbus/machine-id')).trim(), serial: readText('/sys/class/dmi/id/product_serial').trim() };
}

const COMMON = /^(root|user|admin|administrator|localhost|ubuntu|default string|to be filled by o\.e\.m\.|system serial number|none|0+|not specified)$/i;

/** items: values to look for. skipped: names of values that are missing, short or common, which would match by accident. hide: values to remove from any report. */
export function collectIdentity() {
  const networks = Object.values(os.networkInterfaces()).flat().filter(n => n && !n.internal);
  const values = {
    ...machine(), computerName: os.hostname(), userName: os.userInfo().username, homeFolder: os.homedir(), currentFolder: process.cwd(),
    processor: os.cpus()[0]?.model?.trim(), gitEmail: run('git', ['config', '--get', 'user.email']).trim(),
  };
  const several = (name, list) => [...new Set(list)].forEach((value, i) => { values[i ? `${name} ${i + 1}` : name] = value; });
  several('networkCard', networks.map(n => n.mac).filter(m => m !== '00:00:00:00:00:00'));
  several('localAddress', networks.filter(n => n.family === 'IPv4').map(n => n.address));

  const items = {};
  const skipped = [];
  for (const [name, value] of Object.entries(values)) {
    if (value && value.length >= 6 && !COMMON.test(value)) items[name] = value; else skipped.push(name);
  }
  const hide = Object.entries(values).filter(([name, value]) => value && value.length >= 3 && name !== 'processor' && !COMMON.test(value)).map(([, value]) => value);
  return { items, skipped, hide };
}

/** Every form in which a value may appear: as it is, in capital letters, without separators, and as a hash. */
export function searchForms(items) {
  const out = new Map();
  for (const [label, value] of Object.entries(items)) {
    const add = (text, form) => { if (!out.has(`${label}|${text}`)) out.set(`${label}|${text}`, { label, form, text }); };
    const bare = value.replace(/[-:]/g, '');
    const forms = [value, value.toLowerCase(), value.toUpperCase(), bare, bare.toLowerCase(), bare.toUpperCase()].filter(f => f.length >= 6);
    for (const f of forms) { add(f, 'plain'); add(JSON.stringify(f).slice(1, -1), 'plain'); add(encodeURIComponent(f), 'plain'); }
    for (const f of forms) for (const kind of ['sha256', 'sha1', 'md5', 'sha512']) {
      const digest = crypto.createHash(kind).update(f).digest();
      add(digest.toString('hex'), `${kind} hash`);
      add(digest.toString('base64').replace(/=+$/, ''), `${kind} hash`);
      add(digest.toString('base64url'), `${kind} hash`);
    }
  }
  return [...out.values()];
}
