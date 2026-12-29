// The programs that belong on the picture: only those where something was found, whoever made them. A program without a finding is never named.
const RECENT = 30 * 864e5;
const ORDER = ['ran', 'started', 'code', 'hidden', 'records', 'sent', 'events', 'gathers'];
const STORY = ['ran', 'started', 'code'];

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
    if (test.explained?.recording) found.push({ app, kind: 'records' });
    if (test.eventsWithDevice) found.push({ app, kind: 'events', n: test.eventsWithDevice, seconds: test.seconds });
  }
  found.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (b.n || 0) - (a.n || 0));
  return found.filter((p, i) => found.findIndex(q => q.app === p.app || q.names?.includes(p.app)) === i).map(({ names, ...p }) => p);
}
