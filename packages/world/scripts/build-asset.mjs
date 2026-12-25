// Runs the generator and writes dist/world.bin (gzipped) and dist/world.json (its hash and size),
// plus what the client would otherwise have to work out over the whole map: where the monsters
// live (spawns.json, for offline play) and the painted world map (map.png).
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { generateWorld } from '../dist/generate.js';
import { decodeWorld, encodeWorld } from '../dist/codec.js';
import { spawnMonsters, spawnBeasts, World, WORLD_VERSION } from '../dist/index.js';
import { paintMap } from './paint-map.mjs';

const out = (name) => new URL(`../dist/${name}`, import.meta.url);
const t0 = performance.now();
const bytes = encodeWorld(generateWorld());
const packed = gzipSync(bytes, { level: 9 });
const meta = { hash: createHash('sha256').update(bytes).digest('hex'), version: WORLD_VERSION, bytes: bytes.length, packed: packed.length };
writeFileSync(out('world.bin'), packed);
writeFileSync(out('world.json'), JSON.stringify(meta) + '\n');

const data = decodeWorld(bytes); // the same decoded world the server spawns from
const kinds = [];
const at = [];
const world = new World(data), wild = spawnMonsters(world);
// the herds go on the end, in the server's order, so a creature's place in this list is its number
for (const m of [...wild, ...spawnBeasts(world, new Set(wild.map((s) => s.y * world.W + s.x)))]) {
  if (!kinds.includes(m.kind)) kinds.push(m.kind);
  at.push(kinds.indexOf(m.kind), m.x, m.y);
}
writeFileSync(out('spawns.json'), JSON.stringify({ kinds, at }) + '\n');
const map = paintMap(data);
writeFileSync(out('map.png'), map);
console.log(`world.bin: ${(packed.length / 1024).toFixed(0)} KB gzipped, ${meta.hash.slice(0, 12)}; map.png: ${(map.length / 1024).toFixed(0)} KB; built in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
