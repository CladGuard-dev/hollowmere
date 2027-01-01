// Packs a generated world into bytes and back. The build writes them (gzipped) to world.bin, which the
// server and the client both load, so neither has to generate five million tiles at start-up.
//
// Layout: 'HMW1', u32 header length, JSON header, then tiles, region, objects and reach (one byte a
// tile each) and the coarse land grid. An object byte is 0 (nothing), UNIQUE (listed in the header) or
// 1 + an index into the header's kinds.
import { dirNameFrom, type GeneratedWorld, type WorldObject } from './generate.js';

const MAGIC = 0x31574d48;
const UNIQUE = 255;
type Header = Pick<GeneratedWorld, 'W' | 'H' | 'landStep' | 'regions' | 'deepwildY' | 'wildSigns' | 'settlements' | 'houses' | 'annexes' | 'quarry' | 'warden' | 'shrines' | 'beforeCourt'> & {
  kinds: WorldObject[];
  unique: [number, WorldObject][];
};

export function encodeWorld(w: GeneratedWorld): Uint8Array {
  const n = w.W * w.H;
  const kinds: WorldObject[] = [];
  const index = new Map<string, number>();
  const unique: [number, WorldObject][] = [];
  const objects = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = w.obj[i];
    if (!o) continue;
    let plain = true;
    for (const key in o) if (key !== 't' && key !== 'k') { plain = false; break; }
    if (!plain) {
      objects[i] = UNIQUE;
      unique.push([i, o]);
      continue;
    }
    const key = `${o.t}:${o.k ?? ''}`;
    let k = index.get(key);
    if (k === undefined) {
      k = kinds.push(o.k === undefined ? { t: o.t } : { t: o.t, k: o.k }) - 1;
      index.set(key, k);
    }
    objects[i] = k + 1;
  }
  if (kinds.length >= UNIQUE) throw new Error('too many object kinds');
  const head: Header = {
    W: w.W, H: w.H, landStep: w.landStep, regions: w.regions, deepwildY: w.deepwildY, wildSigns: w.wildSigns,
    settlements: w.settlements, houses: w.houses, annexes: w.annexes, quarry: w.quarry, warden: w.warden, shrines: w.shrines, beforeCourt: w.beforeCourt, kinds, unique,
  };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const out = new Uint8Array(8 + json.length + n * 4 + w.land.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, json.length, true);
  out.set(json, 8);
  let at = 8 + json.length;
  for (const layer of [w.tiles, w.region, objects, w.reach]) {
    out.set(layer, at);
    at += n;
  }
  for (let i = 0; i < w.land.length; i++) out[at + i] = Math.round(w.land[i]! * 255);
  return out;
}

/** Reads bytes made by encodeWorld (already decompressed). The tile arrays are views into `bytes`. */
export function decodeWorld(bytes: Uint8Array): GeneratedWorld {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('not a Hollowmere world file');
  const length = view.getUint32(4, true);
  const { kinds, unique, ...head } = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length))) as Header;
  const n = head.W * head.H;
  const lw = Math.ceil(head.W / head.landStep), lh = Math.ceil(head.H / head.landStep);
  let at = 8 + length;
  if (bytes.byteLength !== at + n * 4 + lw * lh) throw new Error('the world file is cut short');
  const layer = () => bytes.subarray(at, (at += n));
  const tiles = layer(), region = layer(), objects = layer(), reach = layer();
  const land = new Float32Array(lw * lh);
  for (let i = 0; i < land.length; i++) land[i] = bytes[at + i]! / 255;
  // One frozen instance per plain kind, shared by every tile that holds it.
  const shared = [null, ...kinds.map((k) => Object.freeze(k))] as (WorldObject | null)[];
  const obj = new Array<WorldObject | null>(n);
  for (let i = 0; i < n; i++) obj[i] = shared[objects[i]!] ?? null;
  for (const [i, o] of unique) obj[i] = o;
  const start = head.settlements[0]!;
  return { ...head, tiles, region, reach, land, obj, start, dirName: dirNameFrom(start.x, start.y) };
}

/**
 * For browsers: fetches world.bin and decodes it. The file is gzipped, unless the web server has
 * already unpacked it on the way (some add Content-Encoding for gzip content), so look first.
 */
export async function fetchWorld(url: string): Promise<GeneratedWorld> {
  const g = globalThis as any;
  const res = await g.fetch(url);
  if (!res.ok) throw new Error(`world file: HTTP ${res.status}`);
  let bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new g.Blob([bytes]).stream().pipeThrough(new g.DecompressionStream('gzip'));
    bytes = new Uint8Array(await new g.Response(stream).arrayBuffer());
  }
  return decodeWorld(bytes);
}
