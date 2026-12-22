// Fetching the world file: real progress on the loading screen, and retries for a flaky phone signal.
import { decodeWorld } from '@hollowmere/world';

const TRIES = 4;

async function once(url, meta, progress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const parts = [];
  let got = 0, total = meta.packed;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // some hosts unpack gzip on the way, so count against whichever size is arriving
    if (!got) total = value[0] === 0x1f && value[1] === 0x8b ? meta.packed : meta.bytes;
    parts.push(value);
    got += value.length;
    progress(Math.min(1, got / total));
  }
  const blob = new Blob(parts);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const body = head[0] === 0x1f && head[1] === 0x8b ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob;
  const bytes = new Uint8Array(await new Response(body).arrayBuffer());
  if (bytes.length !== meta.bytes) throw new Error('the world file is cut short or out of date');
  return decodeWorld(bytes);
}

/** `say(text, fraction)` reports progress; fraction is null when there is nothing to measure. */
export async function loadWorldFile(url, meta, say) {
  for (let n = 0; ; n++) {
    try {
      return await once(url, meta, (f) => say(`Unrolling the map… ${Math.round(f * 100)}%`, f));
    } catch (e) {
      if (n === TRIES - 1) throw e;
      const wait = 2 ** n;
      say(`The map did not arrive. Trying again in ${wait}s…`, null);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
}
