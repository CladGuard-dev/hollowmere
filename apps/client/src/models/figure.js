// Players and townsfolk, and everything they wear. Each moving part is one geometry: body, clothes, props and
// worn armour are written into the bone that carries them, so dressing up costs no extra draw calls.
// All coordinates are model space (feet at y = 0, facing +z); pack() moves them to the bone's pivot.
import { ARMOUR } from './gear/index.js';
import { quiver } from './gear/ranged.js';
import { fit } from './gear/cape.js';
import { SUN } from './gear/relic-armour.js';
import { sculpt } from './body.js';
import { metalOf } from './gear/tiers.js';
import { pack, dye, tone, CLOTH, SKIN, HIDE, FUR, PLATE, MAIL, HORN, GLOW } from './kit.js';

export const HEAD_SCALE = 1.1, HEAD_Y = 1.545, HIP_Y = 0.92, KNEE = 0.44, ELBOW = 0.3, SHOULDER_Y = 1.42, CAPE_Y = 1.47;
export const shoulderX = (female) => (female ? 0.2 : 0.232);

const LEATHER = 0x3c2a1c, DARK = 0x16100c, IRON = 0x5c5f64, BRASS = 0x8d7136, WOOD = 0x54391f, BOOT = 0x2b2019;
const OCT = 8;

/* ---------- body shapes ---------- */
// [y, half width, half depth, z]
const MALE = [[0.88, 0.148, 0.103, 0], [1.02, 0.128, 0.09, 0], [1.17, 0.158, 0.106, 0.008], [1.31, 0.212, 0.13, 0.012], [1.43, 0.228, 0.113, 0], [1.497, 0.2, 0.093, -0.005], [1.55, 0.062, 0.062, 0]];
const FEMALE = [[0.88, 0.17, 0.11, 0], [1.03, 0.11, 0.08, 0], [1.17, 0.132, 0.096, 0.008], [1.3, 0.17, 0.128, 0.022], [1.42, 0.19, 0.1, 0], [1.49, 0.165, 0.08, -0.005], [1.545, 0.054, 0.056, 0]];
const rings = (tbl, grow = 0, from = 0, to = 9) => tbl.filter((r) => r[0] >= from && r[0] <= to).map(([y, rx, rz, z]) => [0, y, z, rx + grow, rz + grow]);
/** Width/depth/offset of the trunk at height y. */
function girth(tbl, y) {
  let i = 0;
  while (i < tbl.length - 2 && y > tbl[i + 1][0]) i++;
  const a = tbl[i], b = tbl[i + 1], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}
const front = (tbl, y, grow = 0) => { const [, rz, z] = girth(tbl, y); return z + (rz + grow) * 0.93; };

// head rings [height above the neck pivot, half width, half depth, z]
const SKULL = [[0.035, 0.036, 0.038, 0.047], [0.066, 0.074, 0.072, 0.022], [0.12, 0.087, 0.091, 0.008], [0.18, 0.093, 0.099, 0], [0.235, 0.086, 0.094, -0.006], [0.272, 0.052, 0.062, -0.012]];
function skull(y) {
  if (y >= 0.272) { const k = Math.max(0.12, 1 - (y - 0.272) / 0.028); return [0.052 * k, 0.062 * k, -0.012]; }
  return girth(SKULL, y);
}
/** A shell over the skull reaching down to low(angle) (0 = face, PI = nape): hair, hoods, helms. */
function shell(P, low, grow, col, surf, { top = 0.3, z = 0, flare = 0, n = 12, a0 = 0, a1 = Math.PI * 2, H = HEAD_Y } = {}) {
  const closed = a1 - a0 > 6, m = closed ? n : n + 1;
  const ring = (f) => Array.from({ length: m }, (_, k) => {
    const a = a0 + (a1 - a0) * k / n, bottom = low(Math.atan2(Math.sin(a), Math.cos(a))), y = bottom + (top - bottom) * f;
    const [rx, rz, cz] = skull(Math.max(0.066, y)), out = y < 0.09 ? flare * (0.09 - y) * 4 : 0;
    return [Math.sin(a) * (rx + grow + out), H + y, cz + z + Math.cos(a) * (rz + grow + out)];
  });
  P.skin([0, 0.3, 0.55, 0.8, 0.93, 1].map(ring), col, surf, { capA: false, loop: closed });
}
/** Interpolates a low() edge from front, side and back heights. */
const edge = (f, s, b) => (a) => { const t = Math.abs(a) / (Math.PI / 2); return t < 1 ? f + (s - f) * t * t : s + (b - s) * (t - 1); };

/* ---------- sculpted flesh ---------- */
/** What each zone of a sculpted part is painted: the character's own colours, then whatever this part wears. */
function paints(c, over = {}) {
  const skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92), hair = dye(c.hair ?? 0x3a2416, 0.78, 0.75);
  const flush = ((Math.min(255, ((skin >> 16) & 255) * 0.99) & 255) << 16) | ((((skin >> 8) & 255) * 0.9) << 8) | ((skin & 255) * 0.89);
  const rose = (Math.min(255, ((skin >> 16) & 255) * 0.93) << 16) | (((((skin >> 8) & 255) * 0.76) | 0) << 8) | (((skin & 255) * 0.76) | 0);
  const base = {
    skin: [skin, SKIN], flush: [flush, SKIN], lip: [c.female ? rose : tone(flush, 0.86), SKIN], brow: [tone(hair, 0.7), FUR], white: [0x8f8880, SKIN], iris: [0x3a2414, HORN],
    hair: [hair, FUR], boot: [BOOT, HIDE], trim: [tone(BOOT, 1.45), HIDE], sole: [DARK, HIDE], ...over,
  };
  return (zone) => base[zone] || base.skin;
}

/* Heavy metal is sculpted plate: iron in assets-src/people/plate.py, the other tiers' own helms, shoulders,
   chests and knees in tiers.py. Everything else is still smithed in gear/. */
/* the sun god's plate is the top tier's sculpt in burnt gold, with fire where the void's light runs */
const forged = (c, w) => !!(c.detail && w && w.heavy && (w.fam === 'metal' || (w.fam === 'relic' && w.kind === 'sun')));
const part = (w, piece, iron) => (w.tier === 3 ? iron : `t${w.tier}_${piece}`);
function harness(P, name, w, opt) {
  const m = w.fam === 'relic' ? SUN : metalOf(w.tier), tint = { plate: [m.plate, PLATE], edge: [tone(m.edge, 0.68), PLATE], deep: [m.deep, HIDE], strap: [m.strap, HIDE], accent: [m.accent, PLATE], cloth: [m.cloth, CLOTH], patch: [m.patch, PLATE], glow: [m.glow || m.accent, GLOW(1.6)] };
  sculpt(P, name, (zone) => tint[zone] || tint.plate, opt);
}

/** What no forged metal has: a crown of rays standing behind the sun-forged helm. */
function sunburst(P) {
  const Y = HEAD_Y + 0.15;
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.34, len = i % 2 ? 0.25 : 0.33, at = (r) => [Math.sin(a) * r, Y + Math.cos(a) * r, -0.15];
    P.spike(at(0.12), at(len), 0.018, SUN.edge);
    P.tube([[...at(0.15), 0.006], [...at(len * 0.82), 0.002]].map(([x, y, z, r]) => [x, y, z - 0.016, r]), 3, SUN.glow, GLOW(1.7), { capA: false, capB: false });
  }
}

/* ---------- head ---------- */
function head(P, c) {
  const H = HEAD_Y, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92), shade = tone(skin, 0.8), hair = dye(c.hair ?? 0x3a2416, 0.78, 0.75);
  const f = (y) => { const [, rz, z] = skull(y); return z + rz * 0.924; };
  if (c.detail) sculpt(P, c.female ? 'head_f' : 'head_m', paints(c), { at: [0, H, 0], lite: c.detail === 'lite' });
  else {
  P.tube([[0, H - 0.04, -0.008, c.female ? 0.043 : 0.056], [0, H + 0.085, -0.004, c.female ? 0.04 : 0.05]], OCT, shade, SKIN);
  const jaw = c.female ? 0.9 : 1;
  P.tube(SKULL.map(([y, rx, rz, z]) => [0, H + y, z, y < 0.1 ? rx * jaw : rx, rz]), OCT, skin, SKIN);
  // brow ridge, sunk eyes, nose, mouth: big enough planes to read on a phone
  P.box(0.138, 0.022, 0.03, [0, H + 0.178, f(0.178) - 0.008], tone(skin, 0.9), SKIN, [-0.12, 0, 0]);
  for (const s of [-1, 1]) {
    P.box(0.036, 0.022, 0.012, [s * 0.035, H + 0.153, f(0.154) - 0.002], tone(skin, 0.74), SKIN);
    P.box(0.02, 0.018, 0.008, [s * 0.034, H + 0.153, f(0.154) + 0.006], 0x17100c, [0.35, 0, 0]);
    P.box(0.046, 0.011, 0.012, [s * 0.038, H + 0.176, f(0.176) + 0.007], tone(hair, 0.8), CLOTH, [0, 0, s * (c.female ? 0.08 : 0.17)]); // low at the nose: level and hard, never worried
    P.box(0.018, 0.046, 0.034, [s * 0.095, H + 0.145, -0.006], shade, SKIN);
  }
  const top = [0, H + 0.172, f(0.172) + 0.002], tip = [0, H + 0.11, f(0.11) + 0.03], l = [-0.021, H + 0.103, f(0.103)], r = [0.021, H + 0.103, f(0.103)], inside = [0, H + 0.13, 0.05];
  P.tri(top, l, tip, skin, SKIN, inside); P.tri(top, tip, r, tone(skin, 0.93), SKIN, inside); P.tri(l, r, tip, tone(skin, 0.68), SKIN, inside);
  P.box(c.female ? 0.036 : 0.044, 0.011, 0.01, [0, H + 0.075, f(0.075) + 0.001], tone(skin, c.female ? 0.66 : 0.58), SKIN);
  }
  if (c.detail && c.beard) sculpt(P, c.longBeard ? 'beard_long' : 'beard', paints(c, { hair: [dye(c.beard, 0.76, 0.7), FUR] }), { at: [0, H, 0], lite: c.detail === 'lite' });
  else if (c.beard) {
    const b = dye(c.beard, 0.76, 0.7), yTop = edge(0.062, 0.12, 0.12), n = 8;
    const ring = (lvl) => Array.from({ length: n + 1 }, (_, k) => {
      const a = -1.75 + 3.5 * k / n, hi = yTop(a), lo = 0.012 + Math.abs(a) * 0.028 + (k % 2) * 0.008, y = lo + (hi - lo) * lvl;
      const [rx, rz, cz] = skull(Math.max(0.066, y)), g = 0.012 + (1 - lvl) * 0.006;
      return [Math.sin(a) * (rx + g), H + y, cz + Math.cos(a) * (rz + g)];
    });
    P.skin([ring(0), ring(0.5), ring(1)], b, FUR, { capA: false, capB: false, loop: false });
    P.tube([[0, H + 0.052, 0.088, 0.05, 0.028], [0, H + (c.longBeard ? -0.06 : 0.005), c.longBeard ? 0.11 : 0.085, 0.044, 0.022], [0, H + (c.longBeard ? -0.17 : -0.025), c.longBeard ? 0.125 : 0.075, 0.008]], 5, b, FUR);
  }
  if (c.moustache ? !(c.detail && c.beard) : c.beard && !c.detail) for (const s of [-1, 1]) P.box(0.042, 0.017, 0.022, [s * 0.025, H + 0.09, f(0.09) + 0.006], dye(c.beard || c.hair, 0.7, 0.7), FUR, [0, s * 0.3, s * 0.32]);
}

function hairdo(P, c, under) {
  const H = HEAD_Y, hair = dye(c.hair ?? 0x3a2416, 0.78, 0.75), st = c.bald ? 3 : c.hairStyle ?? (Math.abs((c.tunic ^ c.hair) % 5) % 3);
  if (st === 3) return;
  if (c.detail && !under) return sculpt(P, `hair${st}_${c.female ? 'f' : 'm'}`, paints(c, { trim: [LEATHER, HIDE] }), { at: [0, H, 0], lite: c.detail === 'lite' });
  const jag = (e, amt) => (a) => e(a) + (Math.abs(a) < 1 ? Math.sin(a * 9) * amt : 0);
  if (under) { // only what shows beneath a hat or helm
    if (st === 1 || c.female) shell(P, edge(0.09, 0.0, -0.09), 0.014, hair, FUR, { a0: 1.45, a1: 4.83, top: 0.12, flare: 0.05 });
    return;
  }
  if (st === 1) {
    shell(P, jag(edge(0.228, c.female ? -0.02 : 0.03, -0.09), 0.008), 0.016, hair, FUR, { flare: 0.09 });
    if (c.female) P.tube([[0, H + 0.07, -0.09, 0.08, 0.04], [0, H - 0.1, -0.13, 0.085, 0.032], [0, H - 0.22, -0.13, 0.03, 0.015]], 6, hair, FUR);
  } else if (st === 2) {
    shell(P, edge(0.238, c.female ? 0.13 : 0.19, c.female ? 0.07 : 0.13), c.female ? 0.018 : 0.014, tone(hair, 0.9), FUR);
    P.lump([0, H + 0.302, -0.055], 0.047, 0.042, 0.05, hair, FUR, 0.18, 4, 0);
    P.tube([[0, H + 0.272, -0.047, 0.03], [0, H + 0.29, -0.053, 0.027]], 6, LEATHER, HIDE);
  } else {
    shell(P, jag(edge(0.226, c.female ? 0.055 : 0.14, c.female ? 0.02 : 0.085), 0.012), c.female ? 0.018 : 0.012, hair, FUR, { flare: c.female ? 0.06 : 0 });
    if (!c.female) P.box(0.11, 0.022, 0.035, [0.012, H + 0.248, 0.07], hair, FUR, [0.35, 0.1, -0.1]);
  }
}

/* ---------- hats and helms ---------- */
function brim(P, y, r, col, surf, droop = 0.012) {
  P.tube([[0, HEAD_Y + y - droop, -0.004, r], [0, HEAD_Y + y + 0.006, -0.006, r * 0.62]], 10, col, surf, { capA: false, capB: false });
}
function hat(P, c) {
  const H = HEAD_Y, felt = (h) => dye(h, 0.75, 0.6);
  if (c.hood) { const col = dye(c.hood, 0.72, 0.65); shell(P, edge(0.232, -0.02, -0.03), 0.028, col, CLOTH, { top: 0.305 }); P.tube([[0, H + 0.25, -0.07, 0.07], [0, H + 0.17, -0.17, 0.012]], 6, col, CLOTH); }
  if (c.flatcap) { const col = felt(c.hat ?? c.tunic); shell(P, edge(0.222, 0.215, 0.19), 0.022, col, CLOTH, { top: 0.305 }); P.box(0.12, 0.014, 0.06, [0, H + 0.222, 0.112], tone(col, 0.75), CLOTH, [0.28, 0, 0]); }
  if (c.strawhat) { const col = 0x8f7440; brim(P, 0.232, 0.22, col, FUR, 0.035); shell(P, edge(0.23, 0.23, 0.23), 0.02, tone(col, 1.08), FUR, { top: 0.315 }); }
  if (c.broadhat) { const col = felt(0x4a3826); brim(P, 0.23, 0.2, col, HIDE, 0.018); shell(P, edge(0.228, 0.228, 0.228), 0.018, col, HIDE, { top: 0.33 }); P.tube([[0, H + 0.236, -0.006, 0.112, 0.118], [0, H + 0.262, -0.008, 0.108, 0.115]], 10, 0x2a1d14, HIDE, { capA: false, capB: false }); }
  if (c.tallhat) { const col = felt(0x1d1c20); brim(P, 0.228, 0.15, col, CLOTH, 0.002); P.tube([[0, H + 0.228, -0.006, 0.098, 0.105], [0, H + 0.39, -0.012, 0.085, 0.092]], 10, col, CLOTH); P.tube([[0, H + 0.24, -0.006, 0.103, 0.11], [0, H + 0.265, -0.007, 0.1, 0.108]], 10, 0x4a2a22, CLOTH, { capA: false, capB: false }); }
  if (c.helm) { const m = 0x6d737a; openHelm(P, { c: m, t: tone(m, 0.7), tier: 3 }); P.tube([[0, H + 0.29, -0.06, 0.012, 0.02], [0, H + 0.36, -0.03, 0.016, 0.05], [0, H + 0.3, 0.06, 0.008, 0.014]], 4, 0x6a2420, CLOTH); }
}
function openHelm(P, w) {
  const H = HEAD_Y;
  shell(P, edge(0.203, 0.125, 0.085), 0.02, w.c, PLATE, { top: 0.305 });
  P.tube([[0, H + 0.3, -0.012, 0.028], [0, H + 0.345 + w.tier * 0.004, -0.015, 0.004]], 6, w.c, PLATE);
  shell(P, edge(0.198, 0.19, 0.19), 0.028, w.t, PLATE, { top: 0.225 });
  P.box(0.022, 0.085, 0.016, [0, H + 0.165, 0.123], w.t, PLATE);
  for (const s of [-1, 1]) P.box(0.016, 0.09, 0.055, [s * 0.108, H + 0.11, 0.015], w.c, PLATE, [0, 0, s * 0.08]);
}
/* ---------- trunk ---------- */
/** A skirt or coat tail hanging from the waist. */
function skirt(P, tbl, col, surf, to, flare = 0.035, grow = 0, hem) {
  const [rx, rz] = girth(tbl, 0.98);
  P.tube([[0, 0.99, 0, rx + grow + 0.006, rz + grow + 0.008], [0, (0.99 + to) / 2, 0, 0.172 + grow, 0.122 + grow], [0, to, 0, 0.165 + flare + grow, 0.12 + flare * 0.6 + grow]], 10, col, surf, { capA: false, capB: false });
  if (hem) P.tube([[0, to + 0.028, 0, 0.165 + flare + grow + 0.002, 0.121 + flare * 0.6 + grow + 0.002], [0, to - 0.002, 0, 0.166 + flare + grow + 0.004, 0.122 + flare * 0.6 + grow + 0.004]], 10, hem, surf, { capA: false, capB: false });
}
function belt(P, tbl, col, grow, buckle = BRASS) {
  const [rx, rz] = girth(tbl, 1.0);
  P.tube([[0, 0.962, 0, rx + grow + 0.012, rz + grow + 0.012], [0, 1.018, 0, rx + grow + 0.01, rz + grow + 0.01]], 10, col, HIDE);
  P.box(0.056, 0.05, 0.02, [0, 0.99, rz + grow + 0.016], buckle, PLATE);
}
const strap = (P, tbl, col, grow, dir = 1) => {
  const pts = [[-0.15, 1.44], [-0.05, 1.3], [0.04, 1.16], [0.12, 1.02]].map(([x, y]) => [x * dir, y, front(tbl, y, grow) + 0.006, 0.024, 0.008]);
  P.tube(pts, 4, col, HIDE);
};
/** Ragged fur collar across the shoulders. */
function mantleFur(P, col, n, r, y) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r * 0.66;
    P.lump([x, y - Math.abs(Math.sin(a)) * 0.03, z], 0.055, 0.042 + (i % 3) * 0.01, 0.048, tone(col, i % 2 ? 1 : 0.82), FUR, 0.45, i + 3);
  }
}
/** A short shoulder cape, as townsfolk wear over a hood. */
function mantle(P, col, surf, drop, r, hem) {
  P.tube([[0, 1.545, -0.006, 0.072, 0.07], [0, 1.49, -0.008, 0.185, 0.118], [0, 1.49 - drop, -0.006, r, 0.15]], 10, col, surf, { capA: false, capB: false });
  if (hem) P.tube([[0, 1.49 - drop + 0.024, -0.006, r + 0.001, 0.151], [0, 1.49 - drop - 0.004, -0.006, r + 0.004, 0.154]], 10, hem, surf, { capA: false, capB: false });
}

function trunk(P, c, tbl, cloth, W, x) {
  const b = W.body, female = !!c.female, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92);
  const G = b && ARMOUR[b.fam], u = G && G.under(b, 'body');
  const trouser = dye(c.legs ?? 0x3b3328, 0.85, 0.65), sex = female ? 'f' : 'm', lite = c.detail === 'lite';
  if (c.detail) {
    const shirt = [u ? u.col : cloth, u ? u.surf : CLOTH];
    sculpt(P, `trunk_${sex}`, paints(c, { shirt, vee: shirt }), { lite });
    sculpt(P, `pelvis_${sex}`, paints(c, { legs: [trouser, CLOTH] }), { lite });
    if (forged(c, b)) harness(P, part(b, 'chest', `iron_cuirass_${sex}`), b, { lite, k: female && b.tier !== 3 ? 0.9 : 1 });
  } else {
  P.tube(rings(tbl), OCT, u ? u.col : cloth, u ? u.surf : CLOTH);
  // hips, so there is never daylight between the legs and the trunk
  P.tube([[0, 0.9, 0, female ? 0.162 : 0.142, 0.1], [0, 0.83, 0, female ? 0.14 : 0.12, 0.085]], OCT, trouser, CLOTH);
  }
  if (!b) {
    const hem = tone(cloth, 0.68), longer = c.robe ? 0.82 : female && !c.pants ? 0.74 : 0.79;
    const dressed = c.cloak || c.furCollar || c.pack || c.tabard;
    const townsfolk = !!c.outfit; // the shoulder piece is the player's: townsfolk keep a plain collar
    if (c.detail) {
      sculpt(P, `skirt_${sex}`, paints(c, { shirt: [cloth, CLOTH], trim: [tone(cloth, 1.18), CLOTH] }), { lite });
      if (!dressed && !townsfolk) sculpt(P, `yoke_${sex}`, paints(c, { leather: [tone(LEATHER, 0.72), HIDE], trim: [0x54402e, HIDE] }), { lite });
    } else skirt(P, tbl, cloth, CLOTH, longer, female ? 0.045 : 0.03, 0, hem);
    // open collar and lacing
    if (!c.detail) P.tri([-0.036, 1.512, front(tbl, 1.512) + 0.006], [0.036, 1.512, front(tbl, 1.512) + 0.006], [0, 1.415, front(tbl, 1.415) + 0.006], tone(skin, 0.82), SKIN, [0, 1.45, 0]);
    if (!c.detail) for (const s of [-1, 1]) P.box(0.022, 0.12, 0.014, [s * 0.026, 1.465, front(tbl, 1.465) + (c.detail ? 0.011 : 0.006)], hem, CLOTH, [-0.3, 0, -s * 0.38]);
    if (!c.detail || dressed || townsfolk) P.tube([[0, 1.515, -0.004, 0.092, 0.078], [0, 1.555, -0.004, 0.066, 0.066]], OCT, hem, CLOTH, { capA: false, capB: false });
    belt(P, tbl, LEATHER, 0);
    P.box(0.07, 0.085, 0.055, [female ? 0.135 : 0.13, 0.93, 0.085], tone(LEATHER, 1.15), HIDE, [0, 0.55, 0]);
    if (c.outfit !== 'smith' && !c.apron && !c.robe) strap(P, tbl, tone(LEATHER, 0.9), 0);
  } else if (!forged(c, b)) G.body(P, b, x);

  /* townsfolk dressing */
  if (c.apron) {
    const col = dye(c.apron, 0.8, 0.65);
    P.tube([[0, 1.36, front(tbl, 1.36) + 0.008, 0.085, 0.008], [0, 1.18, front(tbl, 1.18) + 0.016, 0.105, 0.008], [0, 1.0, front(tbl, 1.0) + 0.026, 0.13, 0.008], [0, 0.68, 0.158, 0.15, 0.008]], 4, col, c.outfit === 'smith' ? HIDE : CLOTH);
    for (const s of [-1, 1]) P.box(0.018, 0.2, 0.012, [s * 0.075, 1.445, front(tbl, 1.445) - 0.002], tone(col, 0.65), HIDE, [-0.25, 0, s * 0.16]);
  }
  if (c.pack) {
    P.box(0.3, 0.38, 0.17, [0, 1.22, -0.23], tone(LEATHER, 1.2), HIDE, [0.06, 0, 0], 0.86);
    P.box(0.31, 0.11, 0.19, [0, 1.38, -0.235], LEATHER, HIDE, [0.06, 0, 0], 0.8);
    P.tube([[-0.2, 1.485, -0.22, 0.062], [0.2, 1.485, -0.22, 0.062]], OCT, 0x5a4634, CLOTH);
    P.tube([[0.19, 1.2, -0.22, 0.05], [0.19, 1.04, -0.22, 0.045]], 7, IRON, PLATE);
    for (const s of [-1, 1]) P.box(0.03, 0.34, 0.016, [s * 0.11, 1.34, front(tbl, 1.34) + 0.004], LEATHER, HIDE, [-0.12, 0, 0]);
  }
  if (W.ranged || W.back?.quiver) quiver(P, W, x);
  else if (c.quiver) {
    const q = { c: LEATHER, t: 0x6a5030, tier: 1 };
    P.tube([[0.1, 1.04, -0.19, 0.052], [-0.06, 1.46, -0.2, 0.066]], 7, q.c, HIDE);
    P.tube([[-0.052, 1.44, -0.2, 0.071], [-0.066, 1.475, -0.2, 0.071]], 7, q.t, HIDE);
    for (let i = 0; i < 4; i++) { const x = -0.1 + i * 0.028, z = -0.215 + (i % 2) * 0.035; P.box(0.01, 0.19, 0.01, [x - 0.008 * i * 0.3, 1.55, z], WOOD, CLOTH, [0, 0, 0.36]); P.box(0.036, 0.07, 0.008, [x - 0.04, 1.645 - i * 0.004, z], q.glow || 0x8d8878, q.glow ? GLOW(1.6) : CLOTH, [0, i * 0.6, 0.36]); }
    strap(P, tbl, tone(LEATHER, 0.8), 0.028, -1);
  }
  if (c.cloak) mantle(P, dye(c.cloak, 0.72, 0.65), CLOTH, 0.13, female ? 0.245 : 0.27, tone(dye(c.cloak, 0.72, 0.65), 0.7));
  if (c.furCollar) mantleFur(P, 0x4a3626, 15, 0.19, 1.505);
  if (c.chain) for (let i = 0; i <= 10; i++) { const u = i / 10 - 0.5, y = 1.46 - (0.25 - u * u) * 0.62; P.box(0.026, 0.02, 0.014, [u * 0.24, y, front(tbl, y) + 0.01], i === 5 ? 0xb8923e : BRASS, PLATE, [0, 0, i * 0.7]); }
  if (c.chain) P.box(0.055, 0.055, 0.016, [0, 1.285, front(tbl, 1.285) + 0.014], 0xb8923e, PLATE, [0, 0, 0.78]);
  if (c.vest) { const col = dye(c.vest, 0.8, 0.6); for (const s of [-1, 1]) P.tube([[s * 0.085, 1.48, front(tbl, 1.48) - 0.004, 0.038, 0.01], [s * 0.07, 1.25, front(tbl, 1.25) + 0.008, 0.055, 0.01], [s * 0.065, 1.03, front(tbl, 1.03) + 0.008, 0.055, 0.01]], 4, col, CLOTH); }
  if (c.rosary) { for (let i = 0; i <= 12; i++) { const u = i / 12 - 0.5, y = 1.47 - (0.25 - u * u) * 0.85; P.box(0.016, 0.016, 0.016, [u * 0.16, y, front(tbl, y) + 0.01], 0x2a1a10, HORN, [0.6, 0.6, 0]); } P.box(0.014, 0.07, 0.01, [0, 1.22, front(tbl, 1.22) + 0.012], BRASS, PLATE); P.box(0.044, 0.014, 0.01, [0, 1.228, front(tbl, 1.228) + 0.012], BRASS, PLATE); }
  if (c.tabard) { const col = dye(c.tabard, 0.8, 0.7); for (const s of [1, -1]) { P.box(0.17, 0.44, 0.012, [0, 1.25, s > 0 ? 0.148 : -0.125], col, CLOTH, [s * 0.04, 0, 0]); P.box(0.19, 0.34, 0.012, [0, 0.86, s * 0.147], col, CLOTH, [s * -0.07, 0, 0], 0.88); } P.box(0.06, 0.06, 0.01, [0, 1.3, 0.158], 0x9d8a5a, CLOTH, [0, 0, 0.78]); }
}

/* ---------- arms ---------- */
function arm(U, F, c, s, cloth, W, ctx, gripping) {
  const female = !!c.female, x = s * shoulderX(female), Y = SHOULDER_Y, E = SHOULDER_Y - ELBOW, k = female ? 0.86 : c.outfit === 'smith' ? 1.14 : 1;
  const b = W.body, g = W.hands, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92), B = b && ARMOUR[b.fam], G = g && ARMOUR[g.fam], u = B && B.under(b, 'arm');
  const bare = c.bareArms && !b, sleeve = u ? u.col : cloth;
  const sSurf = u ? u.surf : CLOTH;
  if (u?.grain) U.grain = F.grain = u.grain;
  // a domed, near-vertical upper arm: its cap is the round of the shoulder
  const flesh = { mirror: s, k, at: [x, 0, 0], lite: c.detail === 'lite' }, tint = paints(c, { shirt: [sleeve, sSurf], trim: [tone(cloth, 0.65), CLOTH], leather: [u ? sleeve : LEATHER, u ? sSurf : HIDE] });
  if (c.detail) sculpt(U, bare ? 'uparm_bare' : 'uparm', tint, flesh);
  else U.tube([[x - s * 0.034, Y + 0.05, 0, 0.022 * k, 0.03 * k], [x - s * 0.016, Y + 0.031, 0, 0.05 * k, 0.058 * k], [x, Y - 0.008, 0, 0.066 * k, 0.07 * k], [x + s * 0.004, Y - 0.11, 0, 0.059 * k], [x, E - 0.012, 0, 0.047 * k]], OCT, (i) => (bare && i > 2 ? skin : sleeve), bare ? SKIN : sSurf);
  if (bare) U.tube([[x, Y - 0.008, 0, 0.07 * k, 0.074 * k], [x + s * 0.004, Y - 0.11, 0, 0.066 * k]], OCT, cloth, CLOTH, { capB: false });
  const rolled = c.rolled && !b;
  if (c.detail) sculpt(F, bare || rolled ? 'forearm_bare' : 'forearm', bare || rolled || g ? paints(c, { shirt: [sleeve, sSurf], trim: [sleeve, sSurf] }) : tint, flesh);
  else F.tube([[x, E + 0.025, 0, 0.046 * k], [x, E - 0.07, 0, 0.052 * k], [x, E - 0.235, 0.004, 0.032 * k]], OCT, bare || rolled ? skin : sleeve, bare || rolled ? SKIN : sSurf);
  U.grain = F.grain = 0.09;
  if (rolled) F.tube([[x, E + 0.015, 0, 0.061], [x, E - 0.045, 0, 0.058]], OCT, tone(cloth, 1.1), CLOTH);
  else if (!b && !bare && !g && !c.detail) F.tube([[x, E - 0.17, 0.003, 0.046 * k], [x, E - 0.228, 0.004, 0.042 * k]], OCT, tone(cloth, 0.65), CLOTH);
  // hand: palm, curled fingers and a thumb; a heavy gauntlet replaces it whole, a light one is laid over it
  if (forged(c, g)) harness(F, 'iron_gauntlet', g, { at: [x, 0, 0], mirror: s, lite: c.detail === 'lite' });
  else if (g?.heavy) G.hands(F, g, s, x, ctx);
  else if (c.detail) {
    sculpt(F, gripping ? 'hand' : 'hand_rest', g ? () => [G.handTone(g), HIDE] : paints(c), { at: [x, 0, 0], mirror: s, grow: g ? 1.12 : 1.06, about: [0, E - 0.24, 0], lite: c.detail === 'lite' });
    if (g) G.hands(F, g, s, x, ctx);
  } else {
    const hc = g ? G.handTone(g) : skin, hs = g ? HIDE : SKIN, hk = g ? 1.1 : 1;
    F.box(0.042 * hk, 0.068 * hk, 0.062 * hk, [x, E - 0.268, 0.008], hc, hs, null, 1.0, 0.85);
    F.box(0.04 * hk, 0.04 * hk, 0.042 * hk, [x - s * 0.006, E - 0.315, 0.02], tone(hc, 0.86), hs, [-0.35, 0, 0]);
    F.box(0.022 * hk, 0.052 * hk, 0.024 * hk, [x - s * 0.02, E - 0.272, 0.042], hc, hs, [0.35, 0, -s * 0.2]);
    if (g) G.hands(F, g, s, x, ctx);
  }
  if (forged(c, b)) {
    const opt = { at: [x, 0, 0], mirror: s, lite: c.detail === 'lite' };
    harness(U, part(b, 'shoulder', 'iron_pauldron'), b, opt);
    harness(F, 'iron_vambrace', b, opt);
    if (b.tier > 3) harness(F, `t${b.tier}_fore`, b, opt);
  } else if (B) B.arm(U, F, b, s, x, ctx, !!g);
  if (c.mailSleeve && !b) U.tube([[x, Y + 0.02, 0, 0.08], [x + s * 0.004, Y - 0.08, 0, 0.068]], OCT, IRON, MAIL, { capA: false, capB: false });
}
/* ---------- legs ---------- */
function leg(T, S, c, s, cloth, W, ctx) {
  const female = !!c.female, x = s * 0.095, Y = HIP_Y, K = HIP_Y - KNEE, L = W.legs, F = W.feet, k = female ? 0.93 : 1;
  const trouser = dye(c.legs ?? 0x3b3328, 0.85, 0.65), LG = L && ARMOUR[L.fam], FG = F && ARMOUR[F.fam], u = LG && LG.under(L, 'leg'), B = W.body && ARMOUR[W.body.fam];
  const col = u ? u.col : trouser, surf = u ? u.surf : CLOTH;
  if (!forged(c, W.body)) B?.hips(T, W.body, s, ctx);
  if (c.detail) {
    const opt = { mirror: s, k, at: [x, 0, 0], lite: c.detail === 'lite' }, tint = paints(c, { legs: [col, surf] });
    sculpt(T, 'thigh', tint, opt);
    sculpt(S, 'shin', tint, opt);
  } else {
  T.tube([[x, Y + 0.02, 0, 0.082 * k], [x, Y - 0.2, 0.004, 0.077 * k], [x, K - 0.01, 0, 0.056 * k]], OCT, col, surf);
  S.tube([[x, K + 0.02, 0, 0.056 * k], [x, K - 0.1, -0.006, 0.064 * k], [x, K - 0.25, -0.003, 0.047 * k], [x, K - 0.4, 0, 0.038 * k]], OCT, col, surf);
  }
  T.grain = S.grain = 0.09;

  if (forged(c, F)) {
    const opt = { at: [x, 0, 0], mirror: s, lite: c.detail === 'lite' };
    harness(S, 'iron_sabaton', F, opt);
    if (F.tier > 3) harness(S, `t${F.tier}_shin`, F, opt);
  }
  else if (FG) FG.feet(S, F, s, ctx, k);
  else if (c.detail) sculpt(S, 'boot', paints(c), { mirror: s, k, at: [x, 0, 0], lite: c.detail === 'lite' });
  else boot(S, s, K, k);
  if (forged(c, L)) {
    const opt = { at: [x, 0, 0], mirror: s, lite: c.detail === 'lite' };
    harness(T, 'iron_cuisse', L, opt);
    harness(S, 'iron_greave', L, opt);
    if (L.tier > 3) harness(T, `t${L.tier}_thigh`, L, opt);
    if (L.tier !== 3 && L.tier > 1) harness(S, `t${L.tier}_knee`, L, opt);
  } else if (LG) LG.legs(T, S, L, s, ctx, k);
  else robe(T, S, c, s, cloth, female, K);
}
function boot(S, s, K, k) {
  const x = s * 0.095;
  S.tube([[x, K - 0.2, -0.002, 0.066 * k], [x, K - 0.34, 0, 0.05 * k], [x, K - 0.43, 0, 0.052 * k]], OCT, BOOT, HIDE);
  S.tube([[x, K - 0.185, -0.002, 0.073 * k], [x, K - 0.228, -0.002, 0.071 * k]], OCT, tone(BOOT, 1.45), HIDE);
  S.box(0.1 * k, 0.062, 0.2, [x, K - 0.438, 0.04], BOOT, HIDE, null, 0.86, 0.8);
  S.box(0.108 * k, 0.02, 0.212, [x, K - 0.47, 0.04], DARK, HIDE);
}
/** A townsperson's robe or long skirt over the leg, when no leg armour is worn. */
function robe(T, S, c, s, cloth, female, K) {
  const to = c.robe ? 0.2 : female && !c.pants ? 0.46 : null;
  if (to === null) return;
  const trim = tone(cloth, 0.68);
  // each leg carries half of the robe, so it opens with the stride instead of being cut through by it
  const half = (P, y0, rx0, rz0, y1, rx1, rz1, col) => {
    const ring = (y, rx, rz) => Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return [s * (Math.sin(a) * rx - (i === 0 || i === 6 ? 0.006 : 0)), y, Math.cos(a) * rz]; });
    P.skin([ring(y0, rx0, rz0), ring(y1, rx1, rz1)], col, CLOTH, { capA: false, capB: false, loop: false });
  };
  const split = Math.max(to, K), w = (y) => 0.17 + (0.96 - y) * 0.09, d = (y) => 0.122 + (0.96 - y) * 0.075;
  half(T, 0.985, 0.142, 0.103, split, w(split), d(split), cloth);
  if (to < K) half(S, K + 0.015, w(K) - 0.003, d(K) - 0.003, to, w(to), d(to), cloth);
  half(to < K ? S : T, to + 0.03, w(to) + 0.002, d(to) + 0.002, to - 0.002, w(to) + 0.006, d(to) + 0.006, trim);
}

/* ---------- held things and shields ---------- */
function props(FL, FR, c) {
  const E = SHOULDER_Y - ELBOW, X = shoulderX(!!c.female), hy = E - 0.285;
  if (c.sword) { FR.box(0.03, 0.03, 0.09, [X, hy, 0.0], LEATHER, HIDE); FR.box(0.032, 0.09, 0.025, [X, hy - 0.005, 0.06], BRASS, PLATE); FR.tube([[X, hy - 0.02, 0.07, 0.008, 0.028], [X, hy - 0.25, 0.3, 0.007, 0.024], [X, hy - 0.4, 0.44, 0.002]], 4, 0x8d949c, PLATE); }
  if (c.shield) shield(FL, { c: 0x5a4632, t: 0x7d838a, emblem: 0x6a2420 }, -X);
  if (c.book) { FL.box(0.055, 0.2, 0.16, [-X + 0.02, hy + 0.01, 0.07], 0x40201c, HIDE, [0.3, 0, 0]); FL.box(0.042, 0.19, 0.155, [-X + 0.02, hy + 0.01, 0.08], 0x9d917a, CLOTH, [0.3, 0, 0]); }
  if (c.scroll) FR.tube([[X - 0.09, hy, 0.05, 0.028], [X + 0.09, hy, 0.05, 0.028]], 7, 0xa8997a, CLOTH);
  if (c.tankard) { FR.tube([[X, hy - 0.06, 0.055, 0.042], [X, hy + 0.05, 0.055, 0.046]], 8, 0x6e5234, HIDE); FR.tube([[X, hy + 0.045, 0.055, 0.047], [X, hy + 0.07, 0.055, 0.042]], 8, 0xb8ab8c, CLOTH); for (const y of [-0.04, 0.025]) FR.tube([[X, hy + y, 0.055, 0.047], [X, hy + y + 0.016, 0.055, 0.047]], 8, IRON, PLATE, { capA: false, capB: false }); }
  if (c.staff) { FR.tube([[X + 0.01, 0.03, 0.05, 0.02], [X + 0.005, 0.8, 0.045, 0.018], [X - 0.01, 1.4, 0.05, 0.022], [X, 1.72, 0.04, 0.02]], 6, WOOD, HIDE); FR.lump([X, 1.76, 0.04], 0.05, 0.06, 0.05, tone(WOOD, 0.75), HIDE, 0.35, 5); }
  if (c.fork) { FR.tube([[X, 0.12, 0.05, 0.016], [X, 1.48, 0.05, 0.016]], 6, WOOD, HIDE); FR.box(0.13, 0.022, 0.022, [X, 1.49, 0.05], IRON, PLATE); for (const d of [-0.055, 0, 0.055]) FR.spike([X + d, 1.49, 0.05], [X + d * 1.1, 1.72, 0.05], 0.012, IRON, PLATE, 4); }
  if (c.hammer) { FR.tube([[X, hy + 0.05, -0.02, 0.017], [X, hy - 0.2, 0.22, 0.018]], 6, WOOD, HIDE); FR.box(0.16, 0.085, 0.085, [X, hy - 0.215, 0.235], 0x3e4046, PLATE, [0.78, 0, 0]); }
}
/** A painted kite shield on the left forearm, facing out (-x): the watch captain's. Worn shields are smithed in gear/. */
function shield(P, w, x) {
  const E = SHOULDER_Y - ELBOW, cx = x - 0.085, cy = E - 0.14, s = 1.02;
  const kite = [[0, 0.25], [0.15, 0.22], [0.19, 0.12], [0.14, -0.1], [0, -0.34], [-0.14, -0.1], [-0.19, 0.12], [-0.15, 0.22]].map(([z, y]) => [z * s, y * s]);
  const face = (col, surf, depth, inset = 0) => {
    const ring = (dx, k) => kite.map(([z, y]) => [cx - dx, cy + y * k, 0.03 + z * k]);
    P.skin([ring(-0.015, 1 - inset), ring(depth, 1 - inset)], col, surf, { capA: true, capB: false });
    const c = [cx - depth - 0.028, cy, 0.03], R = ring(depth, 1 - inset);
    for (let i = 0; i < R.length; i++) P.tri(c, R[i], R[(i + 1) % R.length], col, surf, [cx, cy, 0.03]);
  };
  face(w.t, PLATE, 0.02); face(w.c, HIDE, 0.028, 0.14);
  P.box(0.012, 0.4 * s, 0.04, [cx - 0.058, cy - 0.04, 0.03], w.emblem, PLATE); P.box(0.012, 0.04, 0.24 * s, [cx - 0.058, cy + 0.08, 0.03], w.emblem, PLATE);
  P.tube([[cx - 0.04, cy, 0.03, 0.05], [cx - 0.07, cy, 0.03, 0.05 * 0.7], [cx - 0.085, cy, 0.03, 0.004]], 7, w.t, PLATE);
}

/** What the gear modules need to know about the body they are fitting. */
export const gearContext = (wear, female = false) => ({ wear, H: HEAD_Y, HIP_Y, KNEE, ELBOW, SHOULDER_Y, CAPE_Y, female, tbl: female ? FEMALE : MALE, girth, front, shell, edge });
/** The trunk's cross-sections from the waist to the foot of the neck, for showing body armour with nobody in it. */
export const trunkRings = () => rings(MALE, 0, 0.88, 1.5);

/**
 * Builds the geometry of one figure. `c` is the appearance (see NPCLOOK and lookToFig), `wear` the worn
 * looks by slot: { fam, heavy, tier, c, t, glow } as dyed colours.
 */
export function figureParts(look, wear = {}, detail = null, grip = [true, true]) {
  /* 'full' or 'lite' gives sculpted, painted flesh; without it the plain faceted figure is built (bosses) */
  const c = detail ? { ...look, detail } : look, finish = detail === 'full';
  const female = !!c.female, tbl = female ? FEMALE : MALE, cloth = dye(c.tunic, 0.8, 0.68), X = shoulderX(female);
  const at = { torso: [0, HIP_Y, 0], head: [0, HEAD_Y, 0], shL: [-X, SHOULDER_Y, 0], shR: [X, SHOULDER_Y, 0], elL: [-X, SHOULDER_Y - ELBOW, 0], elR: [X, SHOULDER_Y - ELBOW, 0], hipL: [-0.095, HIP_Y, 0], hipR: [0.095, HIP_Y, 0], knL: [-0.095, HIP_Y - KNEE, 0], knR: [0.095, HIP_Y - KNEE, 0] };
  const P = {};
  for (const k in at) P[k] = pack(at[k], finish ? 0.03 : 0.09, finish);
  /* an item whose family has no armour model (a wooden charm, say) is simply not seen on the body: it must never stop
     the figure being built. 'ranged' is the bow in hand and its quiver, which is not a family at all. */
  const W = Object.fromEntries(Object.entries(wear).filter(([slot, w]) => w && (slot === 'ranged' || ARMOUR[w.fam])));
  const ctx = gearContext(W, female);
  trunk(P.torso, c, tbl, cloth, W, ctx);
  const helmed = forged(c, W.head);
  if (!helmed) head(P.head, c); /* a closed helm hides all of the face, so none is built */
  const hatted = (W.head && W.head.fam !== 'crown') || c.hood || c.helm || c.flatcap || c.strawhat || c.broadhat || c.tallhat;
  if (!helmed) hairdo(P.head, c, !!hatted);
  if (helmed) harness(P.head, part(W.head, 'helm', 'iron_helm'), W.head, { at: [0, HEAD_Y, 0], lite: c.detail === 'lite' });
  else if (W.head) ARMOUR[W.head.fam].head(P.head, W.head, ctx); else hat(P.head, c);
  if (helmed && W.head.fam === 'relic') sunburst(P.head);
  arm(P.shL, P.elL, c, -1, cloth, W, ctx, grip[0] || c.shield || c.book); arm(P.shR, P.elR, c, 1, cloth, W, ctx, grip[1] || c.sword || c.hammer || c.fork || c.staff || c.tankard || c.scroll);
  leg(P.hipL, P.knL, c, -1, cloth, W, ctx); leg(P.hipR, P.knR, c, 1, cloth, W, ctx);
  props(P.elL, P.elR, c);
  if (W.offhand) ARMOUR[W.offhand.fam].shield(P.elL, W.offhand, -X, ctx);
  const out = {};
  for (const k in P) out[k] = P[k].build();
  out.head.scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE); // a touch over life size, so faces read on a phone
  if (detail) { // heroic proportions: armoured shoulders, gauntlets and boots stand bigger than the body under them
    const swell = (keys, k) => { for (const id of keys) out[id].scale(k, 1, k); };
    /* sculpted plate is already made to size */
    if (W.body && !forged(c, W.body)) swell(['shL', 'shR'], W.body.heavy ? 1.2 : 1.12);
    if (!forged(c, W.body)) swell(['elL', 'elR'], W.hands ? 1.16 : 1.04);
    if (!forged(c, W.legs)) swell(['knL', 'knR'], W.feet ? 1.14 : 1.04);
  }
  const cp = W.back && !W.back.quiver ? W.back : c.cape ? { fam: 'fabric', heavy: false, tier: 3, c: dye(c.cape, 0.75, 0.7), t: BRASS } : null;
  if (cp) {
    const q = pack([0, CAPE_Y, -0.14], finish ? 0.03 : 0.09, finish);
    ARMOUR[cp.fam].cape(q, cp, ctx);
    out.cape = fit(q.build(), [[out.hipL, out.knL], [out.hipR, out.knR]], !!W.ranged && W.ranged.piece !== 'crossbow', female);
  }
  return out;
}
