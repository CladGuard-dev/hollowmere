// Icons and page art ship as base64 text (the repo snapshot flow is
// text-only) and are decoded from assets-src/ into real images in public/ before Vite builds.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const decode = (srcDir, outDir, ext) => {
  const src = join(root, 'assets-src', srcDir);
  const out = join(root, 'public', outDir);
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(src)) {
    if (!f.endsWith('.b64')) continue;
    writeFileSync(join(out, f.replace(/\.b64$/, ext)), Buffer.from(readFileSync(join(src, f), 'utf8').trim(), 'base64'));
  }
};
decode('icons', 'icons', '.png');
decode('art', 'art', '.jpg');
console.log('icons and art decoded');
