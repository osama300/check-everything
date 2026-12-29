// The programs that belong on the picture: only those where something was found, whoever made them. A program without a finding is never named.
// Being able to use the camera or files is ordinary, so it is never a finding here.
import { ASKS } from '../test/traps.mjs';

const RECENT = 30 * 864e5;
/** From the strongest to the weakest. 3: hides a device check, or sends secrets. 2: watches the person or the computer. 1: collects usage data. */
const LEVEL = { secret: 3, ran: 3, started: 3, code: 3, hidden: 3, opened: 2, records: 2, sealed: 2, asks: 2, sent: 2, events: 1, gathers: 1 };
const ORDER = Object.keys(LEVEL);
const STORY = ['ran', 'started', 'code'];
const MANY_KINDS = 4; // of the 6 kinds of details in ASKS


/** One entry for each program, with the strongest finding. `tests` is what latestTests() returns. */
export function findProblems({ items = [], affected = [], tests = {}, stop, date }) {
  const found = [];
  for (const { result, check } of affected) if (STORY.includes(result)) found.push({ app: check.app.name, names: check.app.names, kind: result });
  for (const { name, hidden, data } of items) {
    if (hidden?.level === 'danger') found.push({ app: name, kind: 'hidden' });
    if (data.device?.level === 'sent') found.push({ app: name, kind: 'sent' });
    if (hidden?.level === 'warning') found.push({ app: name, kind: 'gathers' });
  }
  const turnedOff = name => stop?.switches.some(s => s.state === 'off' && [s.program, ...(s.programs || [])].includes(name));
  for (const [app, { on, off }] of Object.entries(tests)) {
    const test = turnedOff(app) ? off : on; // the result that fits the settings of this computer
    if (!test || Date.parse(date) - Date.parse(test.date) >= RECENT) continue;
    if (test.found?.some(f => f.what.startsWith('decoy'))) found.push({ app, kind: 'secret' });
    if (test.openedFiles?.length) found.push({ app, kind: 'opened' });
    if (test.sealed?.length) found.push({ app, kind: 'sealed' });
    if (new Set(test.askedSystem?.map(c => ASKS[c])).size >= MANY_KINDS) found.push({ app, kind: 'asks' });
    if (test.explained?.recording) found.push({ app, kind: 'records' });
    if (test.eventsWithDevice) found.push({ app, kind: 'events', n: test.eventsWithDevice, seconds: test.seconds });
  }
  found.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (b.n || 0) - (a.n || 0));
  return found.filter((p, i) => found.findIndex(q => q.app === p.app || q.names?.includes(p.app)) === i).map(({ names, ...p }) => ({ ...p, level: LEVEL[p.kind] }));
}
/** How much was really checked, so that a zero is not read as more than it is. */
export function coverage({ items = [], tests = {}, date }) {
  return { code: items.length, opened: Object.values(tests).filter(t => t.on && Date.parse(date) - Date.parse(t.on.date) < RECENT).length };
}
