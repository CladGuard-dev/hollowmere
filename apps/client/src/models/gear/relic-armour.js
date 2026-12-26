// The guardians' armour (game-data sanctum.ts). Each set is cut like the eighth-tier kit it matches and
// smithed in its own god's colours: its palette stands in for that tier's while a piece is being built.
import * as metal from './metal.js';
import * as fabric from './fabric.js';
import * as hide from './hide.js';
import { METAL_LOOK } from './tiers.js';

/** Sun-forged plate: the colours its sculpted parts take for people seen close (see figure.js). */
export const SUN = { plate: 0x8a5a1c, edge: 0xd09a3a, deep: 0x2a1406, patch: 0x6e3a10, under: 0x3a1c10, cloth: 0x4a140c, strap: 0x24140c, accent: 0xb8701c, glow: 0xff7a1a };

const SETS = {
  // Sun-forged: burnt gold plate over ember-red cloth, with fire in the seams
  sun: { base: metal, table: METAL_LOOK, tier: 8, paint: SUN },
  // Dusk-woven: near-black violet cloth, with a cold purple thread of light
  shadow: { base: fabric, table: fabric.LOOK, tier: 8, paint: { cloth: 0x2a1c3e, fold: 0x1a1128, trim: 0x6a4a96, under: 0x17121f, leather: 0x16111c, accent: 0x3e1e52, plate: 0x302844, edge: 0x7a5cb0, glow: 0x8a3cf0 } },
  // Gale-step: pale storm-grey hide with a line of blue light
  storm: { base: hide, table: hide.HIDE_LOOK, tier: 8 },
};
const STORM = { hide: 0x56646e, leather: 0x56646e, plate: 0x8a9aa6, edge: 0xb8ccd8, trim: 0x8adcff, strap: 0x222a32, accent: 0x6a8294, horn: 0xc8d4dc, glow: 0x3aa8ff };

/** Runs one of the base module's builders with the set's colours in place of the tier's, then puts them back. */
function dressed(w, fn) {
  const set = SETS[w.kind] || SETS.sun, own = set.table[set.tier];
  const paint = set.paint || Object.fromEntries(Object.entries(own).map(([k, v]) => [k, STORM[k] ?? v]).concat([['glow', STORM.glow]]));
  set.table[set.tier] = paint;
  try { return fn(set.base, { ...w, tier: set.tier }); } finally { set.table[set.tier] = own; }
}

export const under = (w, part) => dressed(w, (m, g) => m.under(g, part));
export const handTone = (w) => dressed(w, (m, g) => m.handTone(g));
export const head = (P, w, x) => dressed(w, (m, g) => m.head(P, g, x));
export const body = (P, w, x) => dressed(w, (m, g) => m.body(P, g, x));
export const hips = (T, w, s, x) => dressed(w, (m, g) => m.hips(T, g, s, x));
export const arm = (U, F, w, s, ax, x, gloved) => dressed(w, (m, g) => m.arm(U, F, g, s, ax, x, gloved));
export const hands = (F, w, s, ax, x) => dressed(w, (m, g) => m.hands(F, g, s, ax, x));
export const legs = (T, S, w, s, x, k) => dressed(w, (m, g) => m.legs(T, S, g, s, x, k));
export const feet = (S, w, s, x, k) => dressed(w, (m, g) => m.feet(S, g, s, x, k));
export const shield = (P, w, ax, x) => dressed(w, (m, g) => m.shield(P, g, ax, x));
export const cape = (P, w, x) => dressed(w, (m, g) => m.cape(P, g, x));
