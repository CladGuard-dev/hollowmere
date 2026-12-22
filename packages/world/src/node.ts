// The Node entry point: everything from index.ts, with `new World()` reading the built world.bin.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeWorld } from './codec.js';
import { setWorldSource } from './index.js';
import type { GeneratedWorld } from './generate.js';

export * from './index.js';

let cached: GeneratedWorld | null = null;
let hash: string | null = null;
/** The built world file's hash: the server sends it so a client holding another map finds out. */
export function worldHash(): string {
  return (hash ??= (JSON.parse(readFileSync(new URL('./world.json', import.meta.url), 'utf8')) as { hash: string }).hash);
}
export function readWorldFile(): Uint8Array {
  return gunzipSync(readFileSync(new URL('./world.bin', import.meta.url)));
}
/** The built world. Tiles are never written to at runtime, so one copy serves the whole process. */
export function loadWorld(): GeneratedWorld {
  return (cached ??= decodeWorld(readWorldFile()));
}
setWorldSource(loadWorld);
