// Runs beside the live page and looks every few seconds at who is sending. In its own thread, because system commands take time.
import { parentPort, workerData } from 'node:worker_threads';
import { platform } from '../platform/index.mjs';
import { createDelta, nameOf } from '../watch/recorder.mjs';

const PAUSE = { macOS: 2500, Linux: 2000, Windows: 5000 }[platform.name];
const delta = createDelta();
const DAY = 86_400_000;

function look() {
  const now = platform.sample();
  const programs = new Map();
  const entry = row => {
    const { id, name } = nameOf(row);
    if (!programs.has(id)) programs.set(id, { id, name, system: platform.isSystem(row.path), sent: 0, received: 0, servers: new Set(), sensors: new Set() });
    return programs.get(id);
  };
  // This tool's own traffic is only the test passing through it.
  for (const row of now.traffic ? delta(now.traffic.filter(r => r.pid !== process.pid)) : []) { const p = entry(row); p.sent += row.sent; p.received += row.received; }
  for (const row of now.peers) if (row.path || row.name) entry(row).servers.add(row.address);
  for (const row of now.live) entry(row).sensors.add(row.data);
  return { measuresTraffic: !!now.traffic, programs: [...programs.values()].map(p => ({ ...p, servers: [...p.servers], sensors: [...p.sensors] })) };
}
/** The system's own record of camera, microphone and location. */
const readUses = since => platform.history(since).uses.map(u => ({ ...nameOf({ path: u.id?.includes('/') || u.id?.includes('\\') ? u.id : null, name: u.name }), name: u.name, data: u.data, last: u.last }));

/** Two threads run this file: one looks at what is sent, the other reads the record, so that neither waits for the other. */
const work = {
  sending: { pause: PAUSE, run: () => ({ at: Date.now(), ...look() }) },
  uses: { pause: 20_000, run() { const since = readUntil; readUntil = Date.now(); return { uses: readUses(since) }; } },
}[workerData];
let readUntil = Date.now() - DAY;
(function next() {
  try { parentPort.postMessage(work.run()); } catch { /* one missed look does not matter */ }
  setTimeout(next, work.pause);
})();
