// Makes certificates for one recording. They are trusted only by the program that is recorded, and the keys are never written to disk.
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';

// ---------- the small part of ASN.1 that a certificate needs ----------

const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  const size = [];
  for (let n = body.length; n; n >>= 8) size.unshift(n & 255);
  return Buffer.concat([Buffer.from([tag, ...(body.length < 128 ? [body.length] : [128 | size.length, ...size])]), body]);
};
const seq = (...parts) => tlv(0x30, ...parts);
const bytes = data => tlv(0x04, data);
const oid = text => {
  const [a, b, ...rest] = text.split('.').map(Number);
  const wide = n => { const out = [n & 127]; while ((n >>= 7)) out.unshift(128 | (n & 127)); return out; };
  return tlv(0x06, Buffer.from([a * 40 + b, ...rest.flatMap(wide)]));
};
const YES = tlv(0x01, Buffer.from([255]));
const SIGNATURE = seq(oid('1.2.840.10045.4.3.2')); // ECDSA with SHA-256
const date = ms => tlv(0x17, Buffer.from(new Date(ms).toISOString().replace(/^\d\d|[-:T]|\.\d+/g, '')));
const name = text => seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(text)))));
const extension = (id, value, critical) => seq(oid(id), ...(critical ? [YES] : []), bytes(value));

const DAY = 86_400_000;
const spki = key => key.export({ type: 'spki', format: 'der' });
const keyId = key => crypto.createHash('sha1').update(spki(key)).digest();

function certificate({ subject, issuer, key, signer, signerKey, extensions }) {
  const serial = Buffer.concat([Buffer.from([1]), crypto.randomBytes(15)]);
  const content = seq(tlv(0xa0, tlv(0x02, Buffer.from([2]))), tlv(0x02, serial), SIGNATURE, name(issuer), seq(date(Date.now() - DAY), date(Date.now() + 2 * DAY)), name(subject), spki(key),
    tlv(0xa3, seq(...extensions, extension('2.5.29.14', bytes(keyId(key))), extension('2.5.29.35', seq(tlv(0x80, keyId(signerKey)))))));
  const der = seq(content, SIGNATURE, tlv(0x03, Buffer.from([0]), crypto.sign('sha256', content, signer)));
  return `-----BEGIN CERTIFICATE-----\n${der.toString('base64').replace(/.{1,64}/g, '$&\n')}-----END CERTIFICATE-----\n`;
}
const newKey = () => crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const address = host => Buffer.from(net.isIPv4(host) ? host.split('.').map(Number) : expand(host));
const expand = host => {
  const [start, end] = host.split('::').map(part => (part ? part.split(':') : []));
  const groups = end ? [...start, ...Array(8 - start.length - end.length).fill('0'), ...end] : start;
  return groups.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
};

/** An authority for one run. pem: what the recorded program must trust. keyHashes: the same, in the form Chromium asks for. */
export function createAuthority() {
  const title = 'Check Everything, this recording only';
  const root = newKey();
  const site = newKey(); // one key for every site, so that Chromium can be told to accept exactly this key
  const pem = certificate({
    subject: title, issuer: title, key: root.publicKey, signer: root.privateKey, signerKey: root.publicKey,
    extensions: [extension('2.5.29.19', seq(YES), true), extension('2.5.29.15', tlv(0x03, Buffer.from([1, 0x06])), true)],
  });
  const key = site.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const made = new Map();
  const contextFor = host => {
    if (!made.has(host)) {
      const cert = certificate({
        subject: host.slice(0, 60), issuer: title, key: site.publicKey, signer: root.privateKey, signerKey: root.publicKey,
        extensions: [extension('2.5.29.15', tlv(0x03, Buffer.from([7, 0x80])), true), extension('2.5.29.37', seq(oid('1.3.6.1.5.5.7.3.1'))), extension('2.5.29.17', seq(net.isIP(host) ? tlv(0x87, address(host)) : tlv(0x82, Buffer.from(host))))],
      });
      made.set(host, tls.createSecureContext({ key, cert }));
    }
    return made.get(host);
  };
  return { pem, contextFor, keyHashes: [site, root].map(k => crypto.createHash('sha256').update(spki(k.publicKey)).digest('base64')) };
}
