// Players and townsfolk, and everything they wear. Each moving part is one geometry: body, clothes, props and
// worn armour are written into the bone that carries them, so dressing up costs no extra draw calls.
// All coordinates are model space (feet at y = 0, facing +z); pack() moves them to the bone's pivot.
import { pack, dye, tone, CLOTH, SKIN, HIDE, FUR, PLATE, MAIL, HORN, GLOW } from './kit.js';

export const HEAD_SCALE = 1.1, HEAD_Y = 1.545, HIP_Y = 0.92, KNEE = 0.44, ELBOW = 0.3, SHOULDER_Y = 1.42, CAPE_Y = 1.47;
export const shoulderX = (female) => (female ? 0.2 : 0.232);

const LEATHER = 0x3c2a1c, DARK = 0x16100c, IRON = 0x5c5f64, BRASS = 0x8d7136, WOOD = 0x54391f, BONE = 0xb4a98e, BOOT = 0x2b2019;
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

/* ---------- head ---------- */
function head(P, c) {
  const H = HEAD_Y, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92), shade = tone(skin, 0.8), hair = dye(c.hair ?? 0x3a2416, 0.78, 0.75);
  P.tube([[0, H - 0.04, -0.008, c.female ? 0.043 : 0.056], [0, H + 0.085, -0.004, c.female ? 0.04 : 0.05]], OCT, shade, SKIN);
  const jaw = c.female ? 0.9 : 1;
  P.tube(SKULL.map(([y, rx, rz, z]) => [0, H + y, z, y < 0.1 ? rx * jaw : rx, rz]), OCT, skin, SKIN);
  const f = (y) => { const [, rz, z] = skull(y); return z + rz * 0.924; };
  // brow ridge, sunk eyes, nose, mouth: big enough planes to read on a phone
  P.box(0.138, 0.022, 0.03, [0, H + 0.178, f(0.178) - 0.008], tone(skin, 0.9), SKIN, [-0.12, 0, 0]);
  for (const s of [-1, 1]) {
    P.box(0.036, 0.022, 0.012, [s * 0.035, H + 0.153, f(0.154) - 0.002], tone(skin, 0.74), SKIN);
    P.box(0.02, 0.018, 0.008, [s * 0.034, H + 0.153, f(0.154) + 0.006], 0x17100c, [0.35, 0, 0]);
    P.box(0.046, 0.011, 0.012, [s * 0.038, H + 0.176, f(0.176) + 0.007], tone(hair, 0.8), CLOTH, [0, 0, -s * (c.female ? 0.08 : 0.16)]);
    P.box(0.018, 0.046, 0.034, [s * 0.095, H + 0.145, -0.006], shade, SKIN);
  }
  const top = [0, H + 0.172, f(0.172) + 0.002], tip = [0, H + 0.11, f(0.11) + 0.03], l = [-0.021, H + 0.103, f(0.103)], r = [0.021, H + 0.103, f(0.103)], inside = [0, H + 0.13, 0.05];
  P.tri(top, l, tip, skin, SKIN, inside); P.tri(top, tip, r, tone(skin, 0.93), SKIN, inside); P.tri(l, r, tip, tone(skin, 0.68), SKIN, inside);
  P.box(c.female ? 0.036 : 0.044, 0.011, 0.01, [0, H + 0.075, f(0.075) + 0.001], tone(skin, c.female ? 0.66 : 0.58), SKIN);
  if (c.beard) {
    const b = dye(c.beard, 0.76, 0.7), yTop = edge(0.062, 0.12, 0.12), n = 8;
    const ring = (lvl) => Array.from({ length: n + 1 }, (_, k) => {
      const a = -1.75 + 3.5 * k / n, hi = yTop(a), lo = 0.012 + Math.abs(a) * 0.028 + (k % 2) * 0.008, y = lo + (hi - lo) * lvl;
      const [rx, rz, cz] = skull(Math.max(0.066, y)), g = 0.012 + (1 - lvl) * 0.006;
      return [Math.sin(a) * (rx + g), H + y, cz + Math.cos(a) * (rz + g)];
    });
    P.skin([ring(0), ring(0.5), ring(1)], b, FUR, { capA: false, capB: false, loop: false });
    P.tube([[0, H + 0.052, 0.088, 0.05, 0.028], [0, H + (c.longBeard ? -0.06 : 0.005), c.longBeard ? 0.11 : 0.085, 0.044, 0.022], [0, H + (c.longBeard ? -0.17 : -0.025), c.longBeard ? 0.125 : 0.075, 0.008]], 5, b, FUR);
  }
  if (c.moustache || c.beard) for (const s of [-1, 1]) P.box(0.042, 0.017, 0.022, [s * 0.025, H + 0.09, f(0.09) + 0.006], dye(c.beard || c.hair, 0.7, 0.7), FUR, [0, s * 0.3, s * 0.32]);
}

function hairdo(P, c, under) {
  const H = HEAD_Y, hair = dye(c.hair ?? 0x3a2416, 0.78, 0.75), st = c.bald ? 3 : c.hairStyle ?? (Math.abs((c.tunic ^ c.hair) % 5) % 3);
  if (st === 3) return;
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
const horns = (P, w, col, len = 1) => {
  for (const s of [-1, 1]) P.tube([[s * 0.095, HEAD_Y + 0.23, 0, 0.032], [s * (0.1 + 0.08 * len), HEAD_Y + 0.27 + 0.01 * len, -0.015, 0.022], [s * (0.11 + 0.1 * len), HEAD_Y + 0.27 + 0.1 * len, -0.03, 0.002]], 5, col, w.glow ? GLOW(0.9) : HORN);
};
function headGear(P, c, w) {
  const H = HEAD_Y, t = w.tier;
  if (w.fam === 'metal' && w.heavy) {
    shell(P, edge(0.035, 0.03, 0.04), 0.024, w.c, PLATE, { top: 0.312 });
    P.box(0.15, 0.022, 0.022, [0, H + 0.158, 0.118], DARK, [0.4, 0, 0]);
    P.box(0.018, 0.085, 0.02, [0, H + 0.102, 0.12], DARK, [0.4, 0, 0]);
    for (const s of [-1, 1]) for (const y of [0.088, 0.118]) P.box(0.014, 0.012, 0.014, [s * 0.043, H + y, 0.115], DARK, [0.4, 0, 0]);
    P.tube([[0, H + 0.182, 0.014, 0.119, 0.125], [0, H + 0.2, 0.012, 0.119, 0.125]], OCT, w.t, PLATE, { capA: false, capB: false });
    P.box(0.016, 0.2, 0.02, [0, H + 0.21, 0.122], w.t, PLATE, [-0.16, 0, 0]);
    if (t >= 3) P.tube([[0, H + 0.27, 0.1, 0.009, 0.016], [0, H + 0.34 + t * 0.008, 0.01, 0.014, 0.04 + t * 0.006], [0, H + 0.27, -0.12, 0.008, 0.02]], 4, t >= 5 ? w.t : w.c, PLATE);
    if (t >= 6) horns(P, w, w.t, t >= 8 ? 1.25 : 0.95);
    if (w.glow) for (const s of [-1, 1]) P.box(0.04, 0.012, 0.01, [s * 0.04, H + 0.158, 0.131], w.glow, GLOW(2.4));
  } else if (w.fam === 'metal') {
    openHelm(P, w);
    if (t >= 5) for (const s of [-1, 1]) P.tube([[s * 0.11, H + 0.2, 0, 0.012, 0.03], [s * 0.18, H + 0.3, -0.04, 0.008, 0.02], [s * 0.19, H + 0.37, -0.07, 0.002]], 4, w.t, PLATE);
    if (w.glow) P.box(0.03, 0.03, 0.02, [0, H + 0.235, 0.125], w.glow, GLOW(2.4), [0, 0, 0.78]);
  } else if (w.fam === 'hide') {
    shell(P, edge(0.215, -0.01, -0.035), 0.022, w.c, HIDE, { top: 0.303 });
    shell(P, edge(0.206, 0.18, 0.16), 0.028, w.t, HIDE, { top: 0.225 });
    if (w.heavy) { // leather mask over nose and mouth, riveted cap
      shell(P, edge(0.03, 0.05, 0.06), 0.022, tone(w.c, 0.72), HIDE, { top: 0.115, a0: -1.6, a1: 1.6, n: 8 });
      shell(P, edge(0.232, 0.2, 0.18), 0.034, tone(w.c, 0.8), HIDE, { top: 0.312 });
      for (const s of [-1, 1]) P.box(0.014, 0.014, 0.014, [s * 0.06, H + 0.247, 0.102], w.t, PLATE);
    }
    if (t >= 3) for (const s of [-1, 1]) P.tube([[s * 0.09, H + 0.22, -0.02, 0.028, 0.012], [s * (0.13 + t * 0.006), H + 0.29 + t * 0.012, -0.07, 0.003]], 4, t === 3 ? w.c : w.t, t === 3 ? FUR : HORN);
    if (t >= 5) for (let i = 0; i < 4; i++) P.spike([0, H + 0.305 - i * 0.04, -0.02 - i * 0.035], [0, H + 0.36 + (t - 5) * 0.012 - i * 0.04, -0.07 - i * 0.04], 0.018, w.t);
    if (w.glow) for (const s of [-1, 1]) P.box(0.028, 0.009, 0.01, [s * 0.038, H + 0.214, 0.128], w.glow, GLOW(2.4));
  } else if (!w.heavy) { // wizard hat: wide slumped brim, crooked point
    const r = 0.19 + t * 0.009, up = 0.2 + t * 0.018;
    brim(P, 0.232, r, w.c, CLOTH, 0.022);
    P.tube([[0, H + 0.225, -0.008, 0.108, 0.115], [0, H + 0.33, -0.02, 0.07], [0.02, H + 0.25 + up * 0.8, -0.06, 0.036], [0.075, H + 0.24 + up, -0.12, 0.003]], 8, w.c, CLOTH);
    P.tube([[0, H + 0.232, -0.008, 0.118, 0.125], [0, H + 0.268, -0.01, 0.106, 0.112]], 10, w.t, CLOTH, { capA: false, capB: false });
    if (t >= 5) P.box(0.036, 0.036, 0.024, [0, H + 0.254, 0.11], w.glow || w.t, w.glow ? GLOW(2.4) : PLATE, [0, 0, 0.78]);
  } else { // battlemage: deep hood under an iron circlet
    shell(P, edge(0.215, -0.02, -0.03), 0.028, w.c, CLOTH, { top: 0.31 });
    shell(P, edge(0.21, 0.19, 0.17), 0.038, w.t, PLATE, { top: 0.235 });
    for (const s of [-1, 1]) P.box(0.018, 0.12, 0.045, [s * 0.118, H + 0.125, 0.035], w.t, PLATE, [0, 0, s * 0.14]);
    const n = t >= 5 ? 5 : 3;
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.55, h = 0.3 + (i === (n - 1) / 2 ? 0.05 : 0) + t * 0.008; P.spike([Math.sin(a) * 0.11, H + 0.23, Math.cos(a) * 0.115], [Math.sin(a) * 0.135, H + h, Math.cos(a) * 0.13], 0.018, w.t, PLATE); }
    if (w.glow) P.box(0.028, 0.034, 0.02, [0, H + 0.218, 0.138], w.glow, GLOW(2.6), [0, 0, 0.78]);
  }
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
/** A short shoulder cape (hoods, mage mantles). */
function mantle(P, col, surf, drop, r, hem) {
  P.tube([[0, 1.545, -0.006, 0.072, 0.07], [0, 1.49, -0.008, 0.185, 0.118], [0, 1.49 - drop, -0.006, r, 0.15]], 10, col, surf, { capA: false, capB: false });
  if (hem) P.tube([[0, 1.49 - drop + 0.024, -0.006, r + 0.001, 0.151], [0, 1.49 - drop - 0.004, -0.006, r + 0.004, 0.154]], 10, hem, surf, { capA: false, capB: false });
}

function trunk(P, c, tbl, cloth, W) {
  const b = W.body, female = !!c.female, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92);
  const metal = b?.fam === 'metal', base = !b ? cloth : metal ? tone(b.c, 0.55) : b.fam === 'hide' ? dye(cloth, 0.66, 0.4) : b.c;
  P.tube(rings(tbl), OCT, base, metal ? MAIL : CLOTH);
  // hips, so there is never daylight between the legs and the trunk
  P.tube([[0, 0.9, 0, female ? 0.162 : 0.142, 0.1], [0, 0.83, 0, female ? 0.14 : 0.12, 0.085]], OCT, dye(c.legs ?? 0x3b3328, 0.85, 0.65), CLOTH);
  if (!b) {
    const hem = tone(cloth, 0.68), longer = c.robe ? 0.82 : female && !c.pants ? 0.74 : 0.79;
    skirt(P, tbl, cloth, CLOTH, longer, female ? 0.045 : 0.03, 0, hem);
    // open collar and lacing
    P.tri([-0.036, 1.512, front(tbl, 1.512) + 0.006], [0.036, 1.512, front(tbl, 1.512) + 0.006], [0, 1.415, front(tbl, 1.415) + 0.006], tone(skin, 0.82), SKIN, [0, 1.45, 0]);
    for (const s of [-1, 1]) P.box(0.022, 0.12, 0.014, [s * 0.026, 1.465, front(tbl, 1.465) + 0.006], hem, CLOTH, [-0.3, 0, -s * 0.38]);
    P.tube([[0, 1.515, -0.004, 0.092, 0.078], [0, 1.555, -0.004, 0.066, 0.066]], OCT, hem, CLOTH, { capA: false, capB: false });
    belt(P, tbl, LEATHER, 0);
    P.box(0.07, 0.085, 0.055, [female ? 0.135 : 0.13, 0.93, 0.085], tone(LEATHER, 1.15), HIDE, [0, 0.55, 0]);
    if (c.outfit !== 'smith' && !c.apron && !c.robe) strap(P, tbl, tone(LEATHER, 0.9), 0);
  } else if (metal && b.heavy) {
    // plate: breast and back with a keel, gorget, two fauld lames
    const plate = [[0, 1.05, 0.004, 0.148, 0.108], [0, 1.17, 0.012, 0.176, 0.126], [0, 1.32, 0.016, female ? 0.198 : 0.228, 0.152], [0, 1.43, 0.004, female ? 0.202 : 0.236, 0.134], [0, 1.515, -0.004, 0.14, 0.1]];
    P.tube(plate, OCT, b.c, PLATE);
    P.tube([[0, 1.06, 0.11, 0.008], [0, 1.2, 0.135, 0.016, 0.024], [0, 1.34, 0.168, 0.018, 0.028], [0, 1.47, 0.112, 0.01]], 4, tone(b.c, 1.18), PLATE);
    P.tube([[0, 1.49, -0.004, 0.118, 0.1], [0, 1.57, -0.006, 0.07, 0.072]], OCT, b.t, PLATE, { capA: false, capB: false });
    for (const [y0, y1, rx, k] of [[1.05, 0.95, 0.158, 0.85], [0.965, 0.85, 0.176, 1.05]]) P.tube([[0, y0, 0.002, rx, rx * 0.72], [0, y1, 0.002, rx + 0.022, rx * 0.72 + 0.014]], 10, tone(b.c, k), PLATE, { capA: false, capB: false });
    belt(P, tbl, tone(b.t, 0.6), 0.038, b.t);
    for (const s of [-1, 1]) P.box(0.02, 0.02, 0.012, [s * 0.14, 1.4, 0.135], b.t, PLATE, [0, s * 0.5, 0]);
    if (b.tier >= 4) P.box(0.062, 0.062, 0.024, [0, 1.335, 0.182], b.t, PLATE, [0, 0, 0.78]);
    if (b.tier >= 5) for (const s of [1, -1]) P.box(0.11, 0.42, 0.012, [0, 0.82, s * 0.148], tone(b.t, 0.72), CLOTH, [s * -0.06, 0, 0], 0.85);
    if (b.glow) for (const s of [-1, 1]) P.box(0.012, 0.16, 0.012, [s * 0.085, 1.27, 0.162], b.glow, GLOW(2.2), [0, 0, s * 0.5]);
  } else if (metal) {
    // mail hauberk: broken-up grain reads as rings
    P.grain = 0.28;
    P.tube(rings(tbl, 0.01, 1.0, 1.52), 12, b.c, MAIL, { capA: false });
    P.tube([[0, 1.02, 0, 0.142, 0.104], [0, 0.88, 0, 0.176, 0.124], [0, 0.76, 0, 0.19, 0.138]], 12, b.c, MAIL, { capA: false, capB: false });
    P.grain = 0.09;
    P.tube([[0, 0.782, 0, 0.19, 0.138], [0, 0.755, 0, 0.194, 0.141]], 12, b.t, PLATE, { capA: false, capB: false });
    P.tube([[0, 1.5, -0.004, 0.122, 0.102], [0, 1.565, -0.006, 0.066, 0.068]], OCT, b.t, PLATE, { capA: false, capB: false });
    belt(P, tbl, LEATHER, 0.014, b.t);
    strap(P, tbl, LEATHER, 0.012);
    if (b.tier >= 5) P.box(0.055, 0.075, 0.018, [0, 1.33, front(tbl, 1.33, 0.016)], b.t, PLATE, [-0.1, 0, 0]);
    if (b.glow) P.box(0.024, 0.04, 0.012, [0, 1.335, front(tbl, 1.33, 0.026)], b.glow, GLOW(2.4));
  } else if (b.fam === 'hide') {
    const g = b.heavy ? 0.022 : 0.012;
    P.tube(rings(tbl, g, 1.0, 1.52), OCT, b.c, HIDE, { capA: false });
    P.box(0.05, 0.4, 0.012, [0, 1.24, front(tbl, 1.24, g) + 0.004], tone(b.c, 0.6), HIDE);
    for (let i = 0; i < 4; i++) P.box(0.066, 0.011, 0.012, [0, 1.13 + i * 0.075, front(tbl, 1.13 + i * 0.075, g) + 0.01], b.t, HIDE, [0, 0, i % 2 ? 0.2 : -0.2]);
    // split skirt of the jerkin: four tails
    for (const [x, z, ry] of [[0.085, 0.118, 0.2], [-0.085, 0.118, -0.2], [0.085, -0.115, -0.2], [-0.085, -0.115, 0.2]]) P.box(0.14, b.heavy ? 0.25 : 0.2, 0.018, [x, b.heavy ? 0.85 : 0.87, z + Math.sign(z) * g], tone(b.c, 0.86), HIDE, [-Math.sign(z) * 0.14, ry, 0], 0.82);
    for (const s of [-1, 1]) P.box(0.02, b.heavy ? 0.22 : 0.18, 0.16, [s * (0.17 + g), 0.88, 0], tone(b.c, 0.8), HIDE, [0, 0, s * 0.16], 0.8);
    belt(P, tbl, tone(b.c, 0.5), g, b.tier >= 2 ? b.t : BRASS);
    strap(P, tbl, tone(b.c, 0.55), g);
    if (b.heavy) { strap(P, tbl, tone(b.c, 0.55), g, -1); P.tube([[0, 1.49, -0.004, 0.13, 0.108], [0, 1.585, -0.012, 0.092, 0.09]], OCT, tone(b.c, 0.75), HIDE, { capA: false, capB: false }); }
    else P.tube([[0, 1.5, -0.004, 0.11, 0.092], [0, 1.555, -0.006, 0.068, 0.07]], OCT, b.t, HIDE, { capA: false, capB: false });
    if (b.tier === 2 || (b.heavy && b.tier < 3)) for (const s of [-1, 1]) for (const y of [1.14, 1.24, 1.34]) P.box(0.018, 0.018, 0.016, [s * 0.09, y, front(tbl, y, g) - 0.004], IRON, PLATE);
    if (b.tier === 3 || b.tier === 6) mantleFur(P, b.tier === 3 ? b.t : b.c, 14, female ? 0.16 : 0.19, 1.5);
    if (b.tier === 4 || b.tier === 7) { // overlapping scales down the chest and back
      for (let row = 0; row < 6; row++) for (let i = 0; i < 6; i++) {
        const y = 1.45 - row * 0.062, u = (i - 2.5 + (row % 2) * 0.5) / 3, [rx, rz, z] = girth(tbl, y), x = u * rx * 0.95, zz = (rz + g) * Math.sqrt(Math.max(0.2, 1 - u * u * 0.7));
        for (const s of [1, -1]) P.tri([x - 0.028, y + 0.028, z + s * (zz + 0.004)], [x + 0.028, y + 0.028, z + s * (zz + 0.004)], [x, y - 0.045, z + s * (zz + 0.024)], (row + i) % 3 ? tone(b.c, 1.25) : b.t, HORN, [x, y, z]);
      }
    }
    if (b.glow) for (const s of [-1, 1]) P.box(0.011, 0.24, 0.011, [s * 0.1, 1.24, front(tbl, 1.24, g) - 0.008], b.glow, GLOW(2.2), [0, 0, -s * 0.14]);
  } else {
    // robe top: crossed lapels and a knotted sash
    P.tube(rings(tbl, 0.012, 1.0, 1.52), OCT, b.c, CLOTH, { capA: false });
    skirt(P, tbl, b.c, CLOTH, 0.82, 0.04, 0.012, b.t);
    for (const s of [-1, 1]) P.tube([[s * 0.07, 1.53, 0.075, 0.022, 0.01], [s * 0.035, 1.34, front(tbl, 1.34, 0.016), 0.024, 0.01], [-s * 0.05, 1.05, front(tbl, 1.05, 0.018), 0.022, 0.01]], 4, b.t, CLOTH);
    belt(P, tbl, tone(b.t, 0.75), 0.016, b.t);
    for (const x of [-0.03, 0.025]) P.box(0.04, 0.2, 0.012, [x, 0.87, 0.138], tone(b.t, 0.75), CLOTH, [-0.1, 0, x * 2], 0.8);
    if (b.tier >= 3) mantle(P, tone(b.c, 0.78), CLOTH, b.heavy ? 0.12 : 0.1, female ? 0.24 : 0.265, b.t);
    if (b.tier >= 5) P.tube([[0, 1.5, -0.03, 0.12, 0.09], [0, 1.64, -0.07, 0.13, 0.09]], 10, tone(b.c, 0.7), CLOTH, { capA: false, capB: false });
    if (b.heavy) { // battlemage: plated collar and breast medallion, long tabard
      P.tube([[0, 1.46, 0, 0.19, 0.135], [0, 1.55, -0.006, 0.09, 0.085]], OCT, tone(b.t, 0.85), PLATE, { capA: false, capB: false });
      P.box(0.085, 0.085, 0.028, [0, 1.33, front(tbl, 1.33, 0.02)], b.t, PLATE, [0, 0, 0.78]);
      for (const s of [1, -1]) P.box(0.12, 0.45, 0.012, [0, 0.79, s * 0.152], tone(b.t, 0.65), CLOTH, [s * -0.07, 0, 0], 0.85);
    }
    if (b.glow || b.tier >= 7) for (const s of [-1, 1]) P.box(0.016, 0.016, 0.012, [s * 0.11, 1.26, front(tbl, 1.26, 0.008)], b.glow || 0x8a6ac8, GLOW(2.2), [0, 0, 0.78]);
  }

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
  if (c.quiver || W.back?.quiver) {
    const q = W.back?.quiver ? W.back : { c: LEATHER, t: 0x6a5030, tier: 1 };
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
function arm(U, F, c, s, cloth, W) {
  const female = !!c.female, x = s * shoulderX(female), Y = SHOULDER_Y, E = SHOULDER_Y - ELBOW, k = female ? 0.86 : c.outfit === 'smith' ? 1.14 : 1;
  const b = W.body, g = W.hands, skin = dye(c.skin ?? 0xc98d6c, 0.89, 0.92), metal = b?.fam === 'metal';
  const bare = c.bareArms && !b, sleeve = !b ? cloth : metal ? tone(b.c, b.heavy ? 0.6 : 0.95) : b.fam === 'hide' ? dye(cloth, 0.66, 0.4) : b.c;
  const sSurf = metal ? MAIL : CLOTH;
  if (metal && !b.heavy) U.grain = F.grain = 0.26;
  // a domed, near-vertical upper arm: its cap is the round of the shoulder
  U.tube([[x - s * 0.034, Y + 0.05, 0, 0.022 * k, 0.03 * k], [x - s * 0.016, Y + 0.031, 0, 0.05 * k, 0.058 * k], [x, Y - 0.008, 0, 0.066 * k, 0.07 * k], [x + s * 0.004, Y - 0.11, 0, 0.059 * k], [x, E - 0.012, 0, 0.047 * k]], OCT, (i) => (bare && i > 2 ? skin : sleeve), bare ? SKIN : sSurf);
  if (bare) U.tube([[x, Y - 0.008, 0, 0.07 * k, 0.074 * k], [x + s * 0.004, Y - 0.11, 0, 0.066 * k]], OCT, cloth, CLOTH, { capB: false });
  const rolled = c.rolled && !b;
  F.tube([[x, E + 0.025, 0, 0.046 * k], [x, E - 0.07, 0, 0.052 * k], [x, E - 0.235, 0.004, 0.032 * k]], OCT, bare || rolled ? skin : sleeve, bare || rolled ? SKIN : sSurf);
  U.grain = F.grain = 0.09;
  if (rolled) F.tube([[x, E + 0.015, 0, 0.061], [x, E - 0.045, 0, 0.058]], OCT, tone(cloth, 1.1), CLOTH);
  else if (!b && !bare && !g) F.tube([[x, E - 0.17, 0.003, 0.046 * k], [x, E - 0.228, 0.004, 0.042 * k]], OCT, tone(cloth, 0.65), CLOTH);
  // hand: palm, curled fingers and a thumb
  const hc = !g ? skin : g.fam === 'metal' ? g.c : tone(g.c, g.fam === 'fabric' ? 0.9 : 0.75), hs = !g ? SKIN : g.fam === 'metal' ? PLATE : HIDE, hk = g ? (g.heavy ? 1.22 : 1.1) : 1;
  F.box(0.042 * hk, 0.068 * hk, 0.062 * hk, [x, E - 0.268, 0.008], hc, hs, null, 1.0, 0.85);
  F.box(0.04 * hk, 0.04 * hk, 0.042 * hk, [x - s * 0.006, E - 0.315, 0.02], tone(hc, 0.86), hs, [-0.35, 0, 0]);
  F.box(0.022 * hk, 0.052 * hk, 0.024 * hk, [x - s * 0.02, E - 0.272, 0.042], hc, hs, [0.35, 0, -s * 0.2]);

  if (g) {
    if (g.fam === 'metal') {
      F.tube([[x, E - 0.11, 0.002, 0.064 + (g.heavy ? 0.012 : 0)], [x, E - 0.235, 0.004, 0.043]], OCT, g.c, PLATE, { capA: false });
      F.tube([[x, E - 0.1, 0.002, 0.069 + (g.heavy ? 0.012 : 0)], [x, E - 0.128, 0.002, 0.067 + (g.heavy ? 0.012 : 0)]], OCT, g.t, PLATE, { capA: false, capB: false });
      F.box(0.03, 0.06, 0.066, [x + s * 0.024, E - 0.266, 0.008], tone(g.c, 1.15), PLATE);
      if (g.tier >= 5) F.spike([x + s * 0.052, E - 0.12, 0], [x + s * 0.11, E - 0.07, -0.02], 0.018, g.t, PLATE);
    } else if (g.fam === 'hide') {
      F.tube([[x, E - 0.055, 0, 0.059], [x, E - 0.23, 0.004, 0.04]], OCT, g.c, HIDE, { capA: false });
      for (const y of [-0.09, -0.15, -0.2]) F.tube([[x, E + y, 0.002, 0.06 + y * 0.075 + 0.005], [x, E + y - 0.014, 0.002, 0.058 + y * 0.075 + 0.005]], OCT, g.t, HIDE, { capA: false, capB: false });
      if (g.heavy) F.box(0.026, 0.13, 0.07, [x + s * 0.05, E - 0.13, 0], tone(g.c, 0.75), HIDE);
      if (g.tier >= 4) for (const y of [-0.09, -0.14]) F.spike([x + s * 0.055, E + y, -0.01], [x + s * (0.085 + g.tier * 0.004), E + y + 0.035, -0.035], 0.013, g.t);
    } else {
      F.tube([[x, E - 0.12, 0.002, 0.062 + (g.heavy ? 0.01 : 0)], [x, E - 0.232, 0.004, 0.038]], OCT, g.c, CLOTH, { capA: false });
      F.tube([[x, E - 0.115, 0.002, 0.066 + (g.heavy ? 0.01 : 0)], [x, E - 0.138, 0.002, 0.064 + (g.heavy ? 0.01 : 0)]], OCT, g.t, g.heavy ? PLATE : CLOTH, { capA: false, capB: false });
      if (g.glow || g.tier >= 6) F.box(0.012, 0.026, 0.026, [x + s * 0.027, E - 0.262, 0.01], g.glow || g.t, g.glow ? GLOW(2.4) : PLATE);
    }
  }
  if (b) {
    if (b.fam === 'fabric') { // hanging bell sleeves
      F.tube([[x, E + 0.02, 0, 0.056], [x, E - 0.13, -0.006, 0.075, 0.08], [x, E - 0.19, -0.014, 0.085 + (b.tier >= 5 ? 0.012 : 0), 0.098]], OCT, b.c, CLOTH, { capA: false, capB: false });
      F.tube([[x, E - 0.175, -0.012, 0.085 + (b.tier >= 5 ? 0.012 : 0), 0.096], [x, E - 0.196, -0.015, 0.088 + (b.tier >= 5 ? 0.012 : 0), 0.101]], OCT, b.t, CLOTH, { capA: false, capB: false });
    }
    shoulder(U, b, s, x, female);
  }
  if (c.mailSleeve && !b) U.tube([[x, Y + 0.02, 0, 0.08], [x + s * 0.004, Y - 0.08, 0, 0.068]], OCT, IRON, MAIL, { capA: false, capB: false });
}
/** Pauldrons grow with tier: a cap, then layered lames, ridges, and finally upswept spikes. */
function shoulder(U, b, s, x, female) {
  const Y = SHOULDER_Y, t = b.tier, k = (female ? 0.9 : 1) * (1 + t * 0.022);
  const cap = (dx, dy, r, col, surf) => U.tube([[x + s * dx * 0.4, Y + dy + 0.062 * k, 0, r * 0.45, r * 0.5], [x + s * dx, Y + dy + 0.028, 0, r, r * 1.04], [x + s * (dx + 0.012), Y + dy - 0.045, 0, r * 0.98, r * 1.02]], OCT, col, surf, { capB: false });
  const edgeBand = (dx, dy, r, col) => U.tube([[x + s * (dx + 0.011), Y + dy - 0.028, 0, r * 0.995, r * 1.035], [x + s * (dx + 0.013), Y + dy - 0.05, 0, r * 1.01, r * 1.05]], OCT, col, PLATE, { capA: false, capB: false });
  if (b.fam === 'metal' && b.heavy) {
    cap(0.018, 0, 0.1 * k, b.c, PLATE); edgeBand(0.018, 0, 0.1 * k, b.t);
    cap(0.045, -0.062, 0.084 * k, tone(b.c, 0.82), PLATE);
    if (t >= 3) U.tube([[x - s * 0.03, Y + 0.09 * k, 0, 0.012, 0.05], [x + s * 0.06, Y + 0.085 * k, 0, 0.016, 0.085], [x + s * 0.13 * k, Y + 0.02, 0, 0.008, 0.05]], 4, b.t, PLATE);
    if (t >= 5) U.spike([x + s * 0.05, Y + 0.085, 0], [x + s * (0.12 + t * 0.01), Y + 0.14 + t * 0.012, -0.02], 0.03, b.t, PLATE);
    if (t >= 7) for (const z of [-0.06, 0.045]) U.spike([x + s * 0.075, Y + 0.055, z], [x + s * 0.21, Y + 0.13, z * 1.8], 0.022, b.glow || b.t, b.glow ? GLOW(1.4) : PLATE);
  } else if (b.fam === 'metal') {
    if (t >= 3) { cap(0.012, -0.004, 0.084 * k, b.c, PLATE); edgeBand(0.012, -0.004, 0.084 * k, b.t); }
    if (t >= 7) U.spike([x + s * 0.04, Y + 0.075, 0], [x + s * 0.17, Y + 0.17, -0.03], 0.024, b.glow || b.t, b.glow ? GLOW(1.4) : PLATE);
  } else if (b.fam === 'hide') {
    if (b.heavy || s < 0 || t >= 6) { cap(0.015, 0, 0.09 * k, tone(b.c, 0.85), HIDE); edgeBand(0.015, 0, 0.09 * k, b.t); if (b.heavy) cap(0.04, -0.055, 0.076 * k, tone(b.c, 0.7), HIDE); }
    if (t >= 5 && (b.heavy || s < 0 || t >= 6)) for (let i = 0; i < 3; i++) U.spike([x + s * 0.055, Y + 0.07, -0.05 + i * 0.05], [x + s * (0.13 + t * 0.006), Y + 0.13 + t * 0.008, -0.08 + i * 0.065], 0.02, b.t);
    if (t === 3 && s < 0) U.lump([x + s * 0.02, Y + 0.075, 0], 0.085, 0.05, 0.09, b.t, FUR, 0.45, 7);
  } else if (b.heavy) {
    cap(0.02, 0.006, 0.092 * k, tone(b.t, 0.8), PLATE); edgeBand(0.02, 0.006, 0.092 * k, b.c);
    if (t >= 5) U.tube([[x, Y + 0.08, 0, 0.012, 0.055], [x + s * 0.13, Y + 0.12 + t * 0.008, -0.02, 0.008, 0.035], [x + s * 0.17, Y + 0.2 + t * 0.008, -0.04, 0.002]], 4, b.t, PLATE);
  }
}

/* ---------- legs ---------- */
function leg(T, S, c, s, cloth, W) {
  const female = !!c.female, x = s * 0.095, Y = HIP_Y, K = HIP_Y - KNEE, L = W.legs, F = W.feet, k = female ? 0.93 : 1;
  const trouser = dye(c.legs ?? 0x3b3328, 0.85, 0.65), metal = L?.fam === 'metal';
  const col = !L ? trouser : metal ? tone(L.c, L.heavy ? 0.6 : 0.9) : L.fam === 'hide' ? tone(trouser, 0.9) : tone(L.c, 0.7), surf = metal ? MAIL : CLOTH;
  if (metal && !L.heavy) T.grain = S.grain = 0.26;
  T.tube([[x, Y + 0.02, 0, 0.082 * k], [x, Y - 0.2, 0.004, 0.077 * k], [x, K - 0.01, 0, 0.056 * k]], OCT, col, surf);
  S.tube([[x, K + 0.02, 0, 0.056 * k], [x, K - 0.1, -0.006, 0.064 * k], [x, K - 0.25, -0.003, 0.047 * k], [x, K - 0.4, 0, 0.038 * k]], OCT, col, surf);
  T.grain = S.grain = 0.09;

  // boots
  const boot = F ? (F.fam === 'metal' ? F.c : F.fam === 'hide' ? tone(F.c, 0.82) : F.c) : BOOT, bs = F?.fam === 'metal' ? PLATE : HIDE, high = F?.fam === 'metal' || F?.heavy ? 0.16 : 0.2, g = F?.heavy ? 0.009 : F ? 0.004 : 0;
  S.tube([[x, K - high, -0.002, 0.066 * k + g], [x, K - 0.34, 0, 0.05 * k + g], [x, K - 0.43, 0, 0.052 * k + g]], OCT, boot, bs);
  S.tube([[x, K - high + 0.015, -0.002, 0.073 * k + g], [x, K - high - 0.028, -0.002, 0.071 * k + g]], OCT, F ? F.t : tone(BOOT, 1.45), F?.fam === 'metal' ? PLATE : HIDE);
  S.box(0.1 * k + g * 2, 0.062, 0.2 + g, [x, K - 0.438, 0.04], boot, bs, null, 0.86, 0.8);
  S.box(0.108 * k + g * 2, 0.02, 0.212 + g, [x, K - 0.47, 0.04], F?.fam === 'metal' ? tone(boot, 0.6) : DARK, bs);
  if (F) {
    if (F.fam === 'metal') {
      S.box(0.096 + g * 2, 0.042, 0.08, [x, K - 0.442, 0.125], tone(F.c, 1.15), PLATE, [0.2, 0, 0], 0.7, 0.6);
      if (F.heavy) { S.box(0.022, 0.2, 0.022, [x, K - 0.3, 0.058], F.t, PLATE, [0.08, 0, 0]); if (F.tier >= 5) S.spike([x + s * 0.06, K - 0.2, 0], [x + s * 0.12, K - 0.13, -0.04], 0.02, F.t, PLATE); }
    } else if (F.fam === 'fabric') S.spike([x, K - 0.45, 0.13], [x, K - 0.41, 0.2 + F.tier * 0.004], 0.03, F.t, HIDE);
    else { S.box(0.108, 0.018, 0.05, [x, K - 0.34, 0.03], F.t, HIDE, [0.1, 0, 0]); if (F.heavy || F.tier >= 4) S.box(0.09, 0.12, 0.022, [x, K - 0.26, 0.06], tone(F.c, 1.1), HIDE, [0.1, 0, 0], 0.7); }
    if (F.glow) S.box(0.014, 0.05, 0.012, [x, K - 0.29, 0.07], F.glow, GLOW(2.2));
  }

  const robe = L?.fam === 'fabric' ? { col: L.c, trim: L.t, to: L.heavy ? 0.16 : 0.24 } : c.robe && !L ? { col: cloth, trim: tone(cloth, 0.68), to: 0.2 } : female && !L && !c.pants ? { col: cloth, trim: tone(cloth, 0.68), to: 0.46 } : null;
  if (robe) {
    // each leg carries half of the robe, so it opens with the stride instead of being cut through by it
    const half = (P, y0, rx0, rz0, y1, rx1, rz1, col2) => {
      const ring = (y, rx, rz) => Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return [s * (Math.sin(a) * rx - (i === 0 || i === 6 ? 0.006 : 0)), y, Math.cos(a) * rz]; });
      P.skin([ring(y0, rx0, rz0), ring(y1, rx1, rz1)], col2, CLOTH, { capA: false, capB: false, loop: false });
    };
    const split = Math.max(robe.to, K), w = (y) => 0.17 + (0.96 - y) * 0.09, d = (y) => 0.122 + (0.96 - y) * 0.075;
    half(T, 0.985, 0.142, 0.103, split, w(split), d(split), robe.col);
    if (robe.to < K) half(S, K + 0.015, w(K) - 0.003, d(K) - 0.003, robe.to, w(robe.to), d(robe.to), robe.col);
    const P = robe.to < K ? S : T;
    half(P, robe.to + 0.03, w(robe.to) + 0.002, d(robe.to) + 0.002, robe.to - 0.002, w(robe.to) + 0.006, d(robe.to) + 0.006, robe.trim);
    if (L && L.tier >= 5) T.box(0.012, 0.3, 0.02, [s * 0.075, 0.74, d(0.74) - 0.003], L.glow || L.t, L.glow ? GLOW(1.8) : CLOTH, [-0.08, 0, 0]);
    return;
  }
  if (!L) return;
  if (metal && L.heavy) {
    T.tube([[x, Y - 0.03, 0.004, 0.094 * k], [x, Y - 0.22, 0.006, 0.09 * k], [x, K + 0.05, 0.004, 0.07 * k]], OCT, L.c, PLATE);
    T.box(0.11, 0.17, 0.024, [x + s * 0.035, Y - 0.05, 0.1], tone(L.c, 0.85), PLATE, [-0.12, s * 0.25, 0], 1.0);
    T.box(0.024, 0.19, 0.13, [x + s * 0.093, Y - 0.07, 0], tone(L.c, 0.8), PLATE, [0, 0, s * 0.14]);
    T.box(0.115, 0.022, 0.03, [x + s * 0.035, Y - 0.14, 0.114], L.t, PLATE, [-0.12, s * 0.25, 0]);
  }
  if (metal) {
    S.tube([[x, K - 0.03, 0.006, 0.072], [x, K - 0.11, 0.008, 0.074], [x, K - 0.28, 0.006, 0.058]], OCT, L.heavy ? L.c : tone(L.c, 1.1), PLATE);
    S.lump([x, K, 0.055], 0.055, 0.06, 0.04, L.t, PLATE, 0.05, 1);
    if (L.tier >= 5) S.spike([x, K + 0.01, 0.085], [x, K + 0.07, 0.14], 0.022, L.t, PLATE);
    S.box(0.018, 0.2, 0.014, [x, K - 0.17, 0.077], L.t, PLATE, [0.08, 0, 0]);
    if (L.glow) S.box(0.012, 0.1, 0.012, [x, K - 0.13, 0.082], L.glow, GLOW(2.2));
  } else if (L.fam === 'hide') {
    T.tube([[x, Y - 0.04, 0.006, 0.092], [x, Y - 0.25, 0.006, 0.084], [x, K + 0.035, 0.004, 0.066]], OCT, L.c, HIDE);
    for (let i = 0; i < 4; i++) T.tri([x + s * 0.085, Y - 0.06 - i * 0.09, 0.01], [x + s * 0.076, Y - 0.15 - i * 0.09, 0.01], [x + s * (0.13 + L.tier * 0.003), Y - 0.16 - i * 0.09, -0.012], tone(L.t, 0.9), FUR);
    T.tube([[x, Y - 0.1, 0.006, 0.096], [x, Y - 0.13, 0.006, 0.094]], OCT, tone(L.c, 0.55), HIDE, { capA: false, capB: false });
    if (L.heavy) { S.lump([x, K, 0.055], 0.052, 0.058, 0.038, tone(L.c, 1.2), HIDE, 0.05, 1); S.tube([[x, K - 0.04, 0.002, 0.069], [x, K - 0.17, -0.002, 0.066]], OCT, L.c, HIDE); }
    if (L.tier >= 7) T.box(0.012, 0.18, 0.012, [x, Y - 0.2, 0.092], L.glow || L.t, L.glow ? GLOW(1.8) : HORN);
  }
}

/* ---------- held things and shields ---------- */
function props(FL, FR, c) {
  const E = SHOULDER_Y - ELBOW, X = shoulderX(!!c.female), hy = E - 0.285;
  if (c.sword) { FR.box(0.03, 0.03, 0.09, [X, hy, 0.0], LEATHER, HIDE); FR.box(0.032, 0.09, 0.025, [X, hy - 0.005, 0.06], BRASS, PLATE); FR.tube([[X, hy - 0.02, 0.07, 0.008, 0.028], [X, hy - 0.25, 0.3, 0.007, 0.024], [X, hy - 0.4, 0.44, 0.002]], 4, 0x8d949c, PLATE); }
  if (c.shield) shield(FL, { fam: 'metal', heavy: true, c: 0x5a4632, t: 0x7d838a, tier: 1, emblem: 0x6a2420 }, -X);
  if (c.book) { FL.box(0.055, 0.2, 0.16, [-X + 0.02, hy + 0.01, 0.07], 0x40201c, HIDE, [0.3, 0, 0]); FL.box(0.042, 0.19, 0.155, [-X + 0.02, hy + 0.01, 0.08], 0x9d917a, CLOTH, [0.3, 0, 0]); }
  if (c.scroll) FR.tube([[X - 0.09, hy, 0.05, 0.028], [X + 0.09, hy, 0.05, 0.028]], 7, 0xa8997a, CLOTH);
  if (c.tankard) { FR.tube([[X, hy - 0.06, 0.055, 0.042], [X, hy + 0.05, 0.055, 0.046]], 8, 0x6e5234, HIDE); FR.tube([[X, hy + 0.045, 0.055, 0.047], [X, hy + 0.07, 0.055, 0.042]], 8, 0xb8ab8c, CLOTH); for (const y of [-0.04, 0.025]) FR.tube([[X, hy + y, 0.055, 0.047], [X, hy + y + 0.016, 0.055, 0.047]], 8, IRON, PLATE, { capA: false, capB: false }); }
  if (c.staff) { FR.tube([[X + 0.01, 0.03, 0.05, 0.02], [X + 0.005, 0.8, 0.045, 0.018], [X - 0.01, 1.4, 0.05, 0.022], [X, 1.72, 0.04, 0.02]], 6, WOOD, HIDE); FR.lump([X, 1.76, 0.04], 0.05, 0.06, 0.05, tone(WOOD, 0.75), HIDE, 0.35, 5); }
  if (c.fork) { FR.tube([[X, 0.12, 0.05, 0.016], [X, 1.48, 0.05, 0.016]], 6, WOOD, HIDE); FR.box(0.13, 0.022, 0.022, [X, 1.49, 0.05], IRON, PLATE); for (const d of [-0.055, 0, 0.055]) FR.spike([X + d, 1.49, 0.05], [X + d * 1.1, 1.72, 0.05], 0.012, IRON, PLATE, 4); }
  if (c.hammer) { FR.tube([[X, hy + 0.05, -0.02, 0.017], [X, hy - 0.2, 0.22, 0.018]], 6, WOOD, HIDE); FR.box(0.16, 0.085, 0.085, [X, hy - 0.215, 0.235], 0x3e4046, PLATE, [0.78, 0, 0]); }
}
/** A shield strapped to the left forearm, facing out (-x). */
function shield(P, w, x) {
  const E = SHOULDER_Y - ELBOW, cx = x - 0.085, cy = E - 0.14, t = w.tier;
  const face = (outline, col, surf, depth, inset = 0) => {
    const ring = (dx, k) => outline.map(([z, y]) => [cx - dx, cy + y * k, 0.03 + z * k]);
    P.skin([ring(-0.015, 1 - inset), ring(depth, 1 - inset)], col, surf, { capA: true, capB: false });
    const c = [cx - depth - 0.028, cy, 0.03], R = ring(depth, 1 - inset);
    for (let i = 0; i < R.length; i++) P.tri(c, R[i], R[(i + 1) % R.length], col, surf, [cx, cy, 0.03]);
  };
  const boss = (r, col, surf) => P.tube([[cx - 0.04, cy, 0.03, r], [cx - 0.07, cy, 0.03, r * 0.7], [cx - 0.085, cy, 0.03, 0.004]], 7, col, surf);
  const round = (r, n = 10) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * Math.PI * 2) * r, Math.cos(i / n * Math.PI * 2) * r]);
  const rivets = (n, r, col) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.box(0.02, 0.022, 0.022, [cx - 0.038, cy + Math.cos(a) * r, 0.03 + Math.sin(a) * r], col, PLATE); } };
  if (w.fam === 'metal' && w.heavy) {
    const s = 1 + t * 0.02, kite = [[0, 0.25], [0.15, 0.22], [0.19, 0.12], [0.14, -0.1], [0, -0.34], [-0.14, -0.1], [-0.19, 0.12], [-0.15, 0.22]].map(([z, y]) => [z * s, y * s]);
    face(kite, w.t, PLATE, 0.02); face(kite, w.emblem ? w.c : tone(w.c, 0.95), w.emblem ? HIDE : PLATE, 0.028, 0.14);
    P.box(0.012, 0.4 * s, 0.04, [cx - 0.058, cy - 0.04, 0.03], w.emblem || w.t, PLATE); P.box(0.012, 0.04, 0.24 * s, [cx - 0.058, cy + 0.08, 0.03], w.emblem || w.t, PLATE);
    boss(0.05, w.t, PLATE);
    if (t >= 5) for (const [z, y] of [[0.19, 0.13], [-0.19, 0.13], [0, -0.34]]) P.spike([cx - 0.02, cy + y * s, 0.03 + z * s], [cx - 0.07, cy + y * s * 1.3, 0.03 + z * s * 1.3], 0.022, w.t, PLATE);
    if (w.glow) P.box(0.014, 0.05, 0.05, [cx - 0.095, cy, 0.03], w.glow, GLOW(2.6), [0.78, 0, 0]);
  } else if (w.fam === 'metal') {
    face(round(0.155), w.t, PLATE, 0.015); face(round(0.155), w.c, PLATE, 0.024, 0.16); boss(0.055, w.t, PLATE); rivets(6, 0.105, w.t);
    if (t >= 5) P.spike([cx - 0.06, cy, 0.03], [cx - 0.17, cy, 0.03], 0.028, w.t, PLATE);
    if (w.glow) rivets(3, 0.075, w.glow);
  } else if (w.fam === 'hide') {
    const o = w.heavy ? [[0, 0.24], [0.17, 0.16], [0.17, -0.12], [0, -0.26], [-0.17, -0.12], [-0.17, 0.16]] : round(0.15, 8);
    face(o, tone(WOOD, 0.9), HIDE, 0.012); face(o, w.c, HIDE, 0.022, 0.12); boss(0.042, IRON, PLATE); rivets(o.length, 0.135, w.t);
    for (const d of [-1, 1]) P.box(0.01, 0.024, 0.26, [cx - 0.047, cy + d * 0.06, 0.03], tone(w.c, 0.6), HIDE, [d * 0.5, 0, 0]);
    if (w.glow) boss(0.026, w.glow, GLOW(2));
  } else if (!w.heavy) { // spellbook held open against the arm
    P.box(0.07, 0.25, 0.19, [cx + 0.02, cy - 0.06, 0.05], w.c, HIDE); P.box(0.05, 0.23, 0.195, [cx + 0.02, cy - 0.06, 0.066], 0x9d917a, CLOTH);
    for (const y of [-0.17, 0.05]) P.box(0.08, 0.035, 0.04, [cx + 0.02, cy + y, -0.04], w.t, PLATE);
    P.box(0.014, 0.055, 0.055, [cx - 0.02, cy - 0.06, 0.05], w.glow || w.t, w.glow || t >= 3 ? GLOW(w.glow ? 2.4 : 0.6) : PLATE, [0.78, 0, 0]);
  } else { // arcane sigil: an open iron ring with a lit heart
    const r = 0.14 + t * 0.006, o = round(r, 8);
    for (let i = 0; i < 8; i++) { const a = o[i], b = o[(i + 1) % 8]; P.tube([[cx - 0.02, cy + a[1], 0.03 + a[0], 0.018], [cx - 0.02, cy + b[1], 0.03 + b[0], 0.018]], 4, w.t, PLATE); P.spike([cx - 0.02, cy + a[1], 0.03 + a[0]], [cx - 0.02, cy + a[1] * 1.35, 0.03 + a[0] * 1.35], 0.016, w.t, PLATE); }
    for (const a of [0, 2.09, 4.19]) P.tube([[cx - 0.02, cy, 0.03, 0.01], [cx - 0.02, cy + Math.cos(a) * r, 0.03 + Math.sin(a) * r, 0.01]], 4, w.c, CLOTH);
    P.lump([cx - 0.035, cy, 0.03], 0.03, 0.055, 0.055, w.glow || w.c, GLOW(w.glow ? 2.6 : 1.4), 0.15, 2);
  }
}

/* ---------- cape ---------- */
function cape(P, w) {
  const heavy = w.heavy, len = heavy ? 1.08 : 0.86, cols = 6, rowsN = 5;
  const at = (i, j) => {
    const u = i / cols - 0.5, v = j / rowsN, width = (heavy ? 0.36 : 0.3) + v * (heavy ? 0.3 : 0.2), rag = j === rowsN ? (i % 2) * 0.055 : 0;
    return [u * width, CAPE_Y + 0.015 - v * len + rag, -0.145 - v * 0.085 - Math.cos(u * Math.PI * 4) * 0.018 * v + Math.abs(u) * Math.abs(u) * 0.14];
  };
  for (let j = 0; j < rowsN; j++) for (let i = 0; i < cols; i++) {
    const trim = w.tier >= 3 && (j === rowsN - 1 || (w.tier >= 6 && (i === 0 || i === cols - 1)));
    P.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), trim ? w.t : tone(w.c, i % 2 ? 0.82 : 1), w.fam === 'metal' ? CLOTH : w.fam === 'hide' ? HIDE : CLOTH);
  }
  P.tube([[-0.19, CAPE_Y + 0.02, -0.11, 0.022], [0, CAPE_Y + 0.035, -0.15, 0.028], [0.19, CAPE_Y + 0.02, -0.11, 0.022]], 6, heavy ? w.t : tone(w.c, 0.7), heavy ? PLATE : CLOTH);
  for (const s of [-1, 1]) P.box(0.042, 0.042, 0.03, [s * 0.175, CAPE_Y + 0.02, -0.085], w.glow || w.t, w.glow ? GLOW(2) : PLATE, [0, 0, 0.78]);
  if (heavy) for (let i = 0; i < 9; i++) P.lump([(i / 8 - 0.5) * 0.4, CAPE_Y + 0.025 - Math.abs(i - 4) * 0.004, -0.145 + Math.abs(i - 4) * 0.012], 0.042, 0.04, 0.035, i % 2 ? 0x4a3c2e : 0x392e24, FUR, 0.45, i);
  if (w.glow) for (let i = 1; i < cols; i += 2) { const a = at(i, rowsN - 1); P.box(0.022, 0.05, 0.012, [a[0], a[1] - 0.02, a[2] - 0.012], w.glow, GLOW(2)); }
}

/**
 * Builds the geometry of one figure. `c` is the appearance (see NPCLOOK and lookToFig), `wear` the worn
 * looks by slot: { fam, heavy, tier, c, t, glow } as dyed colours.
 */
export function figureParts(c, wear = {}) {
  const female = !!c.female, tbl = female ? FEMALE : MALE, cloth = dye(c.tunic, 0.8, 0.68), X = shoulderX(female);
  const at = { torso: [0, HIP_Y, 0], head: [0, HEAD_Y, 0], shL: [-X, SHOULDER_Y, 0], shR: [X, SHOULDER_Y, 0], elL: [-X, SHOULDER_Y - ELBOW, 0], elR: [X, SHOULDER_Y - ELBOW, 0], hipL: [-0.095, HIP_Y, 0], hipR: [0.095, HIP_Y, 0], knL: [-0.095, HIP_Y - KNEE, 0], knR: [0.095, HIP_Y - KNEE, 0] };
  const P = {};
  for (const k in at) P[k] = pack(at[k]);
  const W = wear;
  trunk(P.torso, c, tbl, cloth, W);
  head(P.head, c);
  const hatted = W.head || c.hood || c.helm || c.flatcap || c.strawhat || c.broadhat || c.tallhat;
  hairdo(P.head, c, !!hatted);
  if (W.head) headGear(P.head, c, W.head); else hat(P.head, c);
  arm(P.shL, P.elL, c, -1, cloth, W); arm(P.shR, P.elR, c, 1, cloth, W);
  leg(P.hipL, P.knL, c, -1, cloth, W); leg(P.hipR, P.knR, c, 1, cloth, W);
  props(P.elL, P.elR, c);
  if (W.offhand) shield(P.elL, W.offhand, -X);
  const out = {};
  for (const k in P) out[k] = P[k].build();
  out.head.scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE); // a touch over life size, so faces read on a phone
  const cp = W.back && !W.back.quiver ? W.back : c.cape ? { fam: 'fabric', heavy: false, tier: 3, c: dye(c.cape, 0.75, 0.7), t: BRASS } : null;
  if (cp) { const q = pack([0, CAPE_Y, -0.14]); cape(q, cp); out.cape = q.build(); }
  return out;
}
