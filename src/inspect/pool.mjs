// Inspects many programs at once, each in its own worker thread.
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { list } from '../lib/system.mjs';
import { inspectCode } from './code.mjs';

if (!isMainThread) {
  parentPort.on('message', async job => {
    try {
      if (job.history) { parentPort.postMessage((await import('../platform/index.mjs')).platform.history(job.history)); return; }
      const facts = job.facts ? (await import('../platform/index.mjs')).platform.facts(job) : {};
      parentPort.postMessage({ facts, ...inspectCode(job.paths) });
    } catch (error) { parentPort.postMessage({ error: error.code || error.message }); }
  });
}

/** Reads the system's own record of past use without holding up the inspection. */
export const historyInBackground = since => new Promise(resolve => {
  const worker = new Worker(new URL(import.meta.url));
  const finish = result => { worker.terminate(); resolve(result.error ? { uses: [], traffic: null } : result); };
  worker.on('message', finish);
  worker.on('error', error => finish({ error }));
  worker.postMessage({ history: since });
});

/** A rough size from the number of entries near the top. Large programs go first, so none is left running alone at the end. */
function weight(paths) {
  let entries = 0;
  const visit = (dir, depth) => {
    if (entries > 5000) return;
    const found = list(dir);
    entries += found.length;
    if (depth) for (const e of found) if (e.isDirectory()) visit(path.join(dir, e.name), depth - 1);
  };
  for (const p of paths) visit(p, 5);
  return entries;
}

export async function inspectMany(jobs, onDone = () => {}) {
  const results = new Array(jobs.length);
  const queue = jobs.map((job, i) => [weight(job.paths), i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  // Each worker can hold one large file, so the number of workers also depends on the memory of the computer.
  const size = Math.max(1, Math.min(jobs.length, os.cpus().length - 1, Math.floor(os.totalmem() / 2 ** 31), 8));
  let done = 0;

  const work = () => new Promise(resolve => {
    let worker, current;
    const start = () => {
      worker = new Worker(new URL(import.meta.url));
      worker.on('message', result => finish(result));
      worker.on('error', error => { start(); finish({ error: error.code || error.message }); });
    };
    const finish = result => { results[current] = result; onDone(++done, jobs.length); next(); };
    const next = () => {
      if (!queue.length) { worker.terminate(); resolve(); return; }
      current = queue.shift();
      worker.postMessage(jobs[current]);
    };
    start();
    next();
  });
  if (jobs.length) await Promise.all(Array.from({ length: size }, work));
  return results;
}
