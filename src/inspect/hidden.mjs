// Looks for a hidden device check without knowing its name, with the steps people used to find the one in Claude Desktop:
// code that gathers many details about the computer in one place, and an encrypted file that the app opens by itself.
import fs from 'node:fs';
import path from 'node:path';

const { details, near, limit } = JSON.parse(fs.readFileSync(new URL('../../rules/hidden.json', import.meta.url), 'utf8'));
const KINDS = Object.entries(details).map(([kind, patterns]) => [kind, new RegExp(patterns.join('|'), 'g')]);
const DECRYPTS = /createDecipheriv|subtle\.decrypt/;
const FILE_NAME = /["'`/]([\w-][\w.-]{2,80}\.[a-z]\w{0,7})["'`]/gi;
const SCRIPT = /\.[mc]?js$/i;

// Formats that look random because they are compressed, signed or trained, and say so by their name or first bytes.
const COMMON = /\.(skill|docx?|xlsx?|pptx?|od[tsp]|klib|pdf|woff2?|dict|onnx|tflite|safetensors|gguf|pb|model|weights|sig|sigstore|cer|crt|pem|der|p7[bs]|mo|qm|wasm|pak|node|so|dylib|dll|exe|asar|map|icns|car|nib|plist|sqlite|db|thumb|pkg|tbz|z|crx|xpi|vsix|msi|cab|rpm|deb|snap|appimage|blockmap|bundle|class|pyc)$/i;
const MAGIC = ['PK', '\x1f\x8b', 'BZh', '\xfd7zXZ', '7z\xbc\xaf', '\x28\xb5\x2f\xfd', '%PDF', 'bplist', '\x89PNG', '\xff\xd8\xff', 'GIF8', 'RIFF', 'OggS', 'fLaC', 'ID3', 'wOF', 'xar!', 'MZ', '\x7fELF', '\xcf\xfa\xed\xfe', '\xca\xfe\xba\xbe', '\0asm', 'Cr24', 'SQLite', 's8ch', 'JL\x1a', '\x78\x9c', '\x78\xda', '\x78\x01', 'pbz', 'Rar!'];

/** Bits of surprise in each byte. Encrypted data comes close to 8. */
export function randomness(bytes) {
  const counts = new Uint32Array(256);
  for (const byte of bytes) counts[byte]++;
  let bits = 0;
  for (const n of counts) if (n) bits -= (n / bytes.length) * Math.log2(n / bytes.length);
  return bits;
}
const PART = 16384;
export function looksEncrypted(name, content) {
  if (content.length < PART || content.length > 2 ** 26 || COMMON.test(name) || SCRIPT.test(name)) return false;
  const start = content.toString('latin1', 0, 8);
  if (MAGIC.some(m => start.startsWith(m)) || content.toString('latin1', 4, 8) === 'ftyp') return false;
  return [0, (content.length - PART) >> 1, content.length - PART].every(at => randomness(content.subarray(at, at + PART)) > 7.97);
}

/** The largest number of different kinds of detail within a short stretch of code. */
export function gathered(text) {
  const hits = KINDS.flatMap(([kind, pattern]) => [...text.matchAll(pattern)].map(m => [m.index, kind])).sort((a, b) => a[0] - b[0]);
  const inside = new Map();
  let best = [];
  for (let end = 0, start = 0; end < hits.length; end++) {
    inside.set(hits[end][1], (inside.get(hits[end][1]) || 0) + 1);
    for (; hits[end][0] - hits[start][0] > near; start++) {
      const left = inside.get(hits[start][1]) - 1;
      if (left) inside.set(hits[start][1], left); else inside.delete(hits[start][1]);
    }
    if (inside.size > best.length) best = [...inside.keys()];
  }
  return best;
}

export function createHiddenSearch() {
  let most = { details: [], file: null };
  let decrypts = false;
  const encrypted = [];
  const named = new Set();
  return {
    look(file, content, text) {
      if (looksEncrypted(file, content)) encrypted.push(file);
      if (!SCRIPT.test(file)) return;
      decrypts ||= DECRYPTS.test(text);
      for (const m of text.matchAll(FILE_NAME)) named.add(m[1]);
      const found = gathered(text);
      if (found.length > most.details.length) most = { details: found, file };
    },
    /** null, or what was found. "danger" needs both signs together, as in the story. */
    result() {
      const locked = decrypts ? encrypted.filter(file => named.has(path.posix.basename(file))) : [];
      const gathers = most.details.length >= limit;
      if (!gathers && !locked.length) return null;
      return { level: gathers && locked.length ? 'danger' : gathers ? 'warning' : 'note', ...(gathers ? most : { details: [], file: null }), locked };
    },
  };
}
