// Icons ship as base64 text (the repo snapshot flow is text-only) and are
// decoded into real PNGs in public/icons/ before Vite copies them to dist.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'public', 'icons-src');
const out = join(root, 'public', 'icons');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src)) {
  if (!f.endsWith('.b64')) continue;
  writeFileSync(join(out, f.replace(/\.b64$/, '.png')), Buffer.from(readFileSync(join(src, f), 'utf8').trim(), 'base64'));
}
console.log('icons decoded to public/icons/');
