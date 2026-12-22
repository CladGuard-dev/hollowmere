// Runs the generator and writes dist/world.bin (gzipped) and dist/world.json (its hash and size).
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { generateWorld } from '../dist/generate.js';
import { encodeWorld } from '../dist/codec.js';

const t0 = performance.now();
const bytes = encodeWorld(generateWorld());
const packed = gzipSync(bytes, { level: 9 });
const meta = { hash: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, packed: packed.length };
writeFileSync(new URL('../dist/world.bin', import.meta.url), packed);
writeFileSync(new URL('../dist/world.json', import.meta.url), JSON.stringify(meta) + '\n');
console.log(`world.bin: ${(packed.length / 1024).toFixed(0)} KB gzipped, ${meta.hash.slice(0, 12)}, built in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
