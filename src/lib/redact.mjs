// Keeps secrets and personal paths out of every report.
import { HOME } from './system.mjs';

const KEY_SHAPE = /\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|glpat|xox[abpr]|AKIA|AIza|npm|hf|fc|eyJ)[-_A-Za-z0-9.]{12,}/g;
const NAMED_SECRET = /((?:api[-_]?key|token|secret|passw(?:or)?d|authorization|bearer)["']?\s*[=:\s]\s*["']?)[^\s"'&]{6,}/gi;
const LOGIN_IN_ADDRESS = /(:\/\/)[^/\s@]+@/g;
const LONG_ID = /\b(?=[A-Za-z_-]*\d)(?=[\d_-]*[A-Za-z])[A-Za-z0-9_-]{28,}\b/g;

export const redact = value => String(value)
  .replaceAll(HOME, '~')
  .replace(KEY_SHAPE, '[hidden]')
  .replace(NAMED_SECRET, '$1[hidden]')
  .replace(LOGIN_IN_ADDRESS, '$1[hidden]@')
  .replace(LONG_ID, '[hidden]');

/** Text found inside another program: printable characters only, on one line. */
export const printable = text => text.replace(/[^\x20-\x7e]+/g, ' ').replace(/\s+/g, ' ').trim();
