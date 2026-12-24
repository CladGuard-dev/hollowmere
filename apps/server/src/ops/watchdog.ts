/*
 * The platform stops sending players to a server that fails its check but does not restart it. This
 * watches the tick from a second thread, which keeps running even when the game's own loop is stuck.
 */
import { Worker } from 'node:worker_threads';

export const STALL_MS = 60_000;
/** How long a stalled server gets to save and leave on its own before it is killed. */
const GRACE_MS = 30_000;

const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
const { beat, stallMs, graceMs, every } = workerData;
const seen = new Int32Array(beat);
let last = Atomics.load(seen, 0), at = Date.now(), told = 0;
setInterval(() => {
  const n = Atomics.load(seen, 0), now = Date.now();
  if (n !== last) { last = n; at = now; told = 0; return; }
  if (!told && now - at >= stallMs) { told = now; parentPort.postMessage('stalled'); }
  else if (told && now - told >= graceMs) process.kill(process.pid, 'SIGKILL');
}, every);
`;

/** `progress` is any number that grows while the game is working (the tick). */
export function watchdog(progress: () => number, onStall: () => void, stallMs = STALL_MS, graceMs = GRACE_MS) {
  const beat = new SharedArrayBuffer(4);
  const seen = new Int32Array(beat);
  const every = Math.min(1_000, stallMs / 4);
  const feed = setInterval(() => Atomics.store(seen, 0, progress() | 0), every);
  const worker = new Worker(WORKER, { eval: true, workerData: { beat, stallMs, graceMs, every } });
  worker.on('message', onStall);
  feed.unref();
  worker.unref();
  return () => {
    clearInterval(feed);
    void worker.terminate();
  };
}
