/**
 * The Deepwild line as it reads on the ground: a burnt, dead strip with stakes, thorn stones and bones
 * along it. Built with the chunk that holds the line, as one mesh, so it costs one draw call there and
 * nothing anywhere else. THREE is the global r128 build.
 */
import { pack, HIDE, CLOTH, HORN, PLATE } from './models/kit.js';

const WOOD = 0x2b1e14, CHAR = 0x17110d, STONE = 0x34302d, BONE = 0xa89d84, RAG = 0x6e1c14, IRON = 0x3b3a3c;

/** How burnt the ground is at (x, z): 0 away from the line, up to 1 along it, with a ragged edge. */
export function scorch(x, z, lineZ, noise) {
  const d = Math.abs(z - lineZ);
  if (d > 3) return 0;
  const half = 0.9 + noise(x * 0.45, z * 0.45, 61) * 1.5;
  return Math.max(0, Math.min(1, (half + 0.45 - d) / 0.7));
}

/**
 * @param x0, x1  the tiles of the line this chunk covers; (ox, oz) is the chunk's corner
 * @param at      { lineZ, open(x, y): nothing is built or paved there, height(wx, wz), hash(x, y, n) }
 * @returns a geometry in chunk space, or null if there is nothing to stand here
 */
export function borderGeo(x0, x1, ox, oz, { lineZ, open, height, hash }) {
  const P = pack([ox, 0, oz], 0.12);
  const ground = (x, z) => height(x, z) - 0.03;

  const stake = (x, z, seed) => {
    const y = ground(x, z), h = 0.75 + hash(seed, 1, 211) * 0.6, lx = (hash(seed, 2, 211) - 0.5) * 0.45, lz = (hash(seed, 3, 211) - 0.3) * 0.4;
    const tip = [x + lx, y + h, z + lz];
    P.tube([[x, y, z, 0.085], [x + lx * 0.6, y + h * 0.62, z + lz * 0.6, 0.065], [tip[0], tip[1], tip[2], 0.052]], 5, hash(seed, 4, 211) > 0.5 ? WOOD : CHAR, HIDE);
    P.spike(tip, [tip[0] + lx * 0.25, tip[1] + 0.24, tip[2] + lz * 0.25], 0.052, 0x5a4632, HIDE, 5);
    const kind = hash(seed, 5, 211);
    if (kind > 0.74) { // a torn red rag tied below the point
      const at = [x + lx * 0.85, y + h * 0.88, z + lz * 0.85];
      P.tube([[at[0], at[1], at[2], 0.085], [at[0], at[1] + 0.09, at[2], 0.082]], 6, RAG, CLOTH);
      P.tri([at[0] + 0.05, at[1] + 0.08, at[2]], [at[0] + 0.45, at[1] - 0.06, at[2] + 0.05], [at[0] + 0.07, at[1] - 0.2, at[2]], RAG, CLOTH);
    } else if (kind > 0.66) skull(tip[0], tip[1] + 0.2, tip[2], 1);
  };
  const skull = (x, y, z, k) => {
    P.lump([x, y, z], 0.13 * k, 0.12 * k, 0.14 * k, BONE, HORN, 0.14, 3);
    P.box(0.11 * k, 0.07 * k, 0.09 * k, [x, y - 0.11 * k, z + 0.06 * k], BONE, HORN, null, 0.85);
    for (const s of [-1, 1]) P.box(0.045 * k, 0.045 * k, 0.04 * k, [x + s * 0.05 * k, y - 0.005, z + 0.125 * k], CHAR, HORN);
  };
  const bones = (x, z, seed) => {
    const y = ground(x, z) + 0.05;
    skull(x + 0.25, y + 0.07, z, 1.05);
    for (let i = 0; i < 4; i++) {
      const a = hash(seed, i, 223) * 6.283, cx = x + (hash(seed, i, 227) - 0.5) * 0.8, cz = z + (hash(seed, i, 229) - 0.5) * 0.7;
      const b = [cx + Math.cos(a) * 0.2, y, cz + Math.sin(a) * 0.2], c = [cx - Math.cos(a) * 0.2, y + 0.02, cz - Math.sin(a) * 0.2];
      P.tube([[...b, 0.03], [...c, 0.03]], 4, BONE, HORN);
      P.lump(b, 0.05, 0.045, 0.05, BONE, HORN, 0.2, i);
    }
  };
  // a heap of dark stone with iron-hard thorns growing out of it
  const thorns = (x, z, seed) => {
    const y = ground(x, z), r = 0.26 + hash(seed, 1, 233) * 0.18;
    P.lump([x, y + r * 0.45, z], r * 1.25, r * 0.8, r, STONE, HIDE, 0.34, seed % 17);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + hash(seed, i, 239), h = 0.3 + hash(seed, i, 241) * 0.45;
      P.spike([x + Math.cos(a) * r * 0.5, y + r * 0.6, z + Math.sin(a) * r * 0.4], [x + Math.cos(a) * (r + h * 0.6), y + r * 0.7 + h * 0.75, z + Math.sin(a) * (r + h * 0.4)], 0.045, i % 2 ? IRON : CHAR, PLATE);
    }
  };
  const rubble = (x, z, seed) => {
    const r = 0.07 + hash(seed, 1, 251) * 0.11;
    P.lump([x, ground(x, z) + r * 0.3, z], r * 1.3, r * 0.6, r, hash(seed, 2, 251) > 0.6 ? STONE : CHAR, HIDE, 0.35, seed % 13);
  };

  for (let x = x0; x < x1; x++) {
    for (const half of [0.25, 0.75]) {
      const seed = x * 4 + (half > 0.5 ? 1 : 0), px = x + half + (hash(x, seed, 263) - 0.5) * 0.3, pz = lineZ + (hash(x, seed, 269) - 0.5) * 0.7;
      if (!open(Math.floor(px), Math.floor(pz))) continue;
      const r = hash(x, seed, 271);
      if (r < 0.36) stake(px, pz, seed);
      else if (r < 0.52) thorns(px, pz, seed);
      else if (r < 0.57) bones(px, pz, seed);
      else rubble(px, pz, seed);
    }
    for (let i = 0; i < 2; i++) {
      const px = x + hash(x, i, 277), pz = lineZ + (hash(x, i, 281) - 0.5) * 1.8;
      if (open(Math.floor(px), Math.floor(pz))) rubble(px, pz, x * 7 + i);
    }
  }
  return P.empty ? null : P.build();
}
