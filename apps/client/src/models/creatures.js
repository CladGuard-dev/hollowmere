// The sixteen creatures. A species is built once into a small skeleton of parts (one geometry per moving part,
// so a creature costs about as many draw calls as it has joints) and every one of its kind shares it.
// Model space: feet at y = 0, facing +z. The names given to the parts are the animation hooks in game.js:
// head, jaw, tail, torso (breathes), body (squashes), core (pulses), orbit (spins), legs, arms, wings, segs.
import { pack, tone, FUR, HIDE, HORN, WET, SKIN, CLOTH, GLOW } from './kit.js';
import { BOSS_LOOK } from './bosses.js';
import { BOSS_BODIES } from './boss-figures.js';
import { SANCTUM_SPECIES } from './sanctum-creatures.js';
import { wardenSpecies } from './warden-creatures.js';
import { beastSpecies } from './beasts.js';
import { palehytheSpecies } from './palehythe-creatures.js';

const LISTS = { legs: 1, arms: 1, wings: 1, segs: 1 };

function rig() {
  const bones = [];
  return {
    bones,
    /** Adds a moving part pivoting at `at`, hung from the part `parent` (returned by an earlier call). */
    part(role, at, parent, ghost = false, grain = 0.12) {
      const P = pack(at, grain);
      bones.push({ role, at, parent, ghost, P });
      return Object.assign(P, { index: bones.length - 1 });
    },
  };
}

/* ---------- shared anatomy ---------- */
const BLACK = 0x0e0c0b, TOOTH = 0xb8ad90, CLAW = 0x2a241e, IVORY = 0xc4b794;
/** Colour by which side of a tube a face is on: `under` for the belly. Sides are counted as in pack().tube. */
const coat = (sides, back, under, top = back) => (i, k) => {
  const up = Math.sin((k + 1) / sides * Math.PI * 2);
  return up < -0.5 ? under : up > 0.7 ? top : back;
};
const eyes = (P, x, y, z, r, col, k = 2.2) => { for (const s of [-1, 1]) P.lump([s * x, y, z], r, r * 0.75, r, col, GLOW(k), 0, 1); };
const teeth = (P, n, x, y, z0, z1, len, dir = -1) => {
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const z = z0 + (z1 - z0) * i / Math.max(1, n - 1);
    P.spike([s * x * (1 - i * 0.1), y, z], [s * x * (1 - i * 0.1), y + dir * len * (i === n - 1 ? 1.6 : 1), z + 0.008], len * 0.28, TOOTH);
  }
};
const claws = (P, x, y, z, n, spread, len, col = CLAW) => {
  for (let i = 0; i < n; i++) { const dx = (i - (n - 1) / 2) * spread; P.spike([x + dx, y + len * 0.5, z], [x + dx * 1.25, 0.004, z + len], len * 0.3, col); }
};
/** A jointed quadruped leg: joints are [x, y, z, radius], from the body down to the ankle, then the paw. */
function limb(P, joints, col, low, sides = 6) {
  P.tube(joints.map(([x, y, z, r]) => [x, y, z, r]), sides, (i) => (i >= joints.length - 2 ? low : col), FUR);
}
const paw = (P, x, z, w, h, d, col) => P.box(w, h, d, [x, h / 2, z + d * 0.18], col, HIDE, null, 0.7, 0.65);
const hoof = (P, x, z, r) => P.tube([[x, 0.09, z - 0.005, r * 0.75], [x, 0.005, z + 0.012, r]], 6, 0x1c1713, HORN);
/** Four legs from a spec for one front and one hind leg (mirrored). */
function legs4(R, front, hind, draw) {
  for (const [spec, isFront] of [[front, true], [hind, false]]) for (const s of [-1, 1]) {
    const j = spec.map(([x, y, z, r]) => [x * s, y, z, r]), P = R.part('legs', [j[0][0], j[0][1], j[0][2]]);
    draw(P, j, s, isFront);
  }
}
/** Bat wing: arm bones to a wrist, long fingers, scalloped membrane between them. */
function batWing(P, s, root, elbow, wrist, tips, hip, bone, skin, skin2) {
  const m = ([x, y, z]) => [x * s, y, z];
  P.tube([[...m(root), 0.075], [...m(elbow), 0.048], [...m(wrist), 0.036]], 5, bone, HIDE);
  for (const t of tips) P.tube([[...m(wrist), 0.028], [...m([(wrist[0] + t[0]) / 2, (wrist[1] + t[1]) / 2 + 0.05, (wrist[2] + t[2]) / 2]), 0.018], [...m(t), 0.004]], 4, bone, HIDE);
  P.spike(m(wrist), m([wrist[0] + 0.06, wrist[1] + 0.2, wrist[2] + 0.1]), 0.035, IVORY);
  const edge = [...tips, hip];
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i], b = edge[i + 1], pull = [(a[0] + b[0]) / 2 * 0.86 + wrist[0] * 0.14, (a[1] + b[1]) / 2 * 0.86 + wrist[1] * 0.14, (a[2] + b[2]) / 2 * 0.86 + wrist[2] * 0.14];
    const col = i % 2 ? skin : skin2;
    P.tri(m(wrist), m(a), m(pull), col, HIDE); P.tri(m(wrist), m(pull), m(b), col, HIDE);
  }
  P.tri(m(wrist), m(elbow), m(hip), skin2, HIDE); P.tri(m(elbow), m(root), m(hip), skin, HIDE);
}

/* ---------- the species ---------- */
const SPECIES = {
  mudling(R) {
    const mud = 0x3a2412, wet = 0x26170b, stone = 0x57534b, reed = 0x6a5a2c, B = R.part('body', [0, 0, 0]);
    B.tube([[0, 0.02, 0, 0.4, 0.36], [0, 0.2, 0, 0.3, 0.27], [0, 0.42, -0.03, 0.31, 0.27], [0, 0.63, -0.08, 0.33, 0.27], [0, 0.82, -0.1, 0.22, 0.19], [0, 0.93, -0.08, 0.06]], 9, (i) => (i < 1 ? wet : mud), WET);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.05 + (i % 4) * 0.035; B.lump([Math.cos(a) * 0.37, y, Math.sin(a) * 0.33], 0.1, 0.06 + (i % 3) * 0.02, 0.1, wet, WET, 0.35, i); }
    B.lump([-0.2, 0.74, -0.14], 0.15, 0.13, 0.13, stone, HIDE, 0.25, 3); B.lump([0.19, 0.6, -0.24], 0.12, 0.1, 0.1, stone, HIDE, 0.25, 8); B.lump([0.06, 0.88, -0.16], 0.09, 0.07, 0.09, mud, WET, 0.3, 9);
    // a sunken face under a heavy brow
    B.lump([0, 0.69, 0.14], 0.2, 0.065, 0.12, mud, WET, 0.2, 5);
    B.box(0.27, 0.09, 0.05, [0, 0.6, 0.19], 0x120b06, HIDE);
    eyes(B, 0.07, 0.61, 0.216, 0.026, 0xffa628, 2.4);
    for (let i = 0; i < 5; i++) B.spike([-0.12 + i * 0.06, 0.515, 0.245], [-0.12 + i * 0.06 + 0.008, 0.45 - (i % 2) * 0.015, 0.27], 0.02, 0x8d8572);
    for (const [x, z, h, lean] of [[0.1, -0.18, 0.34, 0.1], [-0.06, -0.24, 0.28, -0.08], [0.2, -0.12, 0.2, 0.18]]) B.tube([[x, 0.82, z, 0.014], [x + lean * 0.5, 0.82 + h * 0.6, z - 0.03, 0.01], [x + lean, 0.82 + h, z - 0.09, 0.002]], 4, reed, CLOTH);
    for (const s of [-1, 1]) {
      const A = R.part('arms', [s * 0.3, 0.62, 0]);
      A.tube([[s * 0.24, 0.64, -0.02, 0.11], [s * 0.44, 0.47, 0.03, 0.085], [s * 0.48, 0.22, 0.14, 0.11], [s * 0.47, 0.1, 0.19, 0.1]], 7, mud, WET);
      A.lump([s * 0.3, 0.66, -0.02], 0.14, 0.11, 0.13, wet, WET, 0.3, 11 + s);
      for (let i = -1; i <= 1; i++) A.spike([s * 0.47 + i * 0.055, 0.1, 0.24], [s * 0.47 + i * 0.07, 0.008, 0.36], 0.028, 0x6d6656);
    }
    const J = R.part('jaw', [0, 0.48, 0.08], B.index);
    J.lump([0, 0.43, 0.17], 0.19, 0.075, 0.13, wet, WET, 0.18, 2);
    for (let i = 0; i < 4; i++) J.spike([-0.09 + i * 0.06, 0.47, 0.265], [-0.09 + i * 0.06, 0.525, 0.275], 0.019, 0x8d8572);
  },

  courtyard_rat(R) {
    const fur = 0x2e2620, belly = 0x4a3c32, skin = 0x7a4a44, T = R.part('torso', [0, 0.2, 0]);
    T.tube([[0, 0.2, -0.26, 0.07], [0, 0.24, -0.14, 0.15, 0.14], [0, 0.22, 0.06, 0.13, 0.12], [0, 0.21, 0.18, 0.09]], 8, fur, FUR);
    T.tube([[0, 0.18, -0.26, 0.03], [0.08, 0.07, -0.44, 0.022], [-0.04, 0.04, -0.62, 0.014], [0.03, 0.03, -0.76, 0.004]], 5, skin, SKIN);
    const H = R.part('head', [0, 0.23, 0.18]);
    H.tube([[0, 0.23, 0.14, 0.095], [0, 0.21, 0.27, 0.07], [0, 0.18, 0.4, 0.018]], 7, fur, FUR);
    H.lump([0, 0.18, 0.405], 0.022, 0.02, 0.022, skin, SKIN);
    for (const s of [-1, 1]) {
      H.lump([s * 0.075, 0.32, 0.17], 0.05, 0.055, 0.018, skin, SKIN);
      H.box(0.022, 0.022, 0.022, [s * 0.052, 0.25, 0.3], 0xff3a14, GLOW(1.6));
    }
    legs4(R, [[0.09, 0.19, 0.1, 0.045], [0.12, 0.1, 0.13, 0.026], [0.12, 0.02, 0.15, 0.018]], [[0.1, 0.2, -0.16, 0.065], [0.14, 0.1, -0.2, 0.03], [0.14, 0.02, -0.12, 0.018]], (P, j) => limb(P, j, belly, skin));
  },

  sheep(R) {
    const wool = 0x7d7666, woolD = 0x5c5547, skin = 0x221c19, T = R.part('torso', [0, 0.55, 0], undefined, false, 0.05);
    T.tube([[0, 0.55, -0.4, 0.14], [0, 0.57, -0.28, 0.27, 0.25], [0, 0.55, 0.08, 0.29, 0.26], [0, 0.58, 0.28, 0.23, 0.23], [0, 0.6, 0.37, 0.11]], 9, tone(wool, 0.9), FUR);
    for (let i = 0; i < 54; i++) { // fleece: clotted tufts over the back and flanks
      const u = (i % 9) / 8, a = -0.8 + (i * 0.618 % 1) * (Math.PI + 1.6), r = 0.242 * (u < 0.15 || u > 0.85 ? 0.75 : 1);
      T.lump([Math.cos(a) * r, 0.57 + Math.sin(a) * r * 0.95, -0.36 + u * 0.69 + (i % 2) * 0.03], 0.092, 0.072, 0.1, i % 5 ? wool : tone(wool, 0.86), FUR, 0.22, i);
    }
    T.spike([0, 0.63, -0.42], [0, 0.45, -0.52], 0.07, woolD, FUR, 5);
    const DY = -0.05, down = (P) => ({ tube: (p, ...r) => P.tube(p.map(([x, y, z, ...w]) => [x, y + DY, z, ...w]), ...r), lump: (c, ...r) => P.lump([c[0], c[1] + DY, c[2]], ...r), box: (w, h, d, c, ...r) => P.box(w, h, d, [c[0], c[1] + DY, c[2]], ...r) });
    const HP = R.part('head', [0, 0.69, 0.34]), H = down(HP);
    H.tube([[0, 0.68, 0.3, 0.11], [0, 0.79, 0.43, 0.075]], 7, skin, FUR);
    H.lump([0, 0.82, 0.38], 0.11, 0.09, 0.11, wool, FUR, 0.3, 4);
    H.tube([[0, 0.83, 0.4, 0.068], [0, 0.8, 0.5, 0.092, 0.085], [0, 0.73, 0.62, 0.055, 0.052], [0, 0.69, 0.68, 0.042, 0.035]], 7, skin, SKIN);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.075, 0.82, 0.46, 0.022], [s * 0.15, 0.8, 0.44, 0.042, 0.016], [s * 0.215, 0.76, 0.43, 0.008]], 5, skin, SKIN);
      H.box(0.018, 0.018, 0.028, [s * 0.082, 0.815, 0.53], 0xa8863c, HORN);
    }
    const J = down(R.part('jaw', [0, 0.67, 0.52], HP.index));
    J.tube([[0, 0.725, 0.52, 0.048, 0.022], [0, 0.66, 0.65, 0.03, 0.016]], 6, 0x1a1512, SKIN);
    legs4(R, [[0.15, 0.44, 0.23, 0.07], [0.15, 0.25, 0.24, 0.039], [0.15, 0.08, 0.23, 0.033]], [[0.15, 0.46, -0.25, 0.09], [0.15, 0.25, -0.3, 0.042], [0.15, 0.08, -0.26, 0.032]], (P, j) => {
      limb(P, j, skin, skin); P.lump([j[0][0] * 0.95, j[0][1] - 0.02, j[0][2]], 0.085, 0.11, 0.095, woolD, FUR, 0.3, 7); hoof(P, j[2][0], j[2][2], 0.042);
    });
  },

  boar(R) {
    const hide = 0x46342a, dark = 0x251a14, pale = 0x6a5445, T = R.part('torso', [0, 0.6, 0]);
    T.tube([[0, 0.6, -0.5, 0.09], [0, 0.62, -0.38, 0.17, 0.19], [0, 0.57, -0.08, 0.2, 0.22], [0, 0.65, 0.18, 0.27, 0.31], [0, 0.63, 0.38, 0.22, 0.25], [0, 0.6, 0.45, 0.15, 0.17]], 9, coat(9, hide, dark, dark), FUR);
    for (let i = 0; i < 15; i++) { // bristle ridge, tallest over the hump
      const z = 0.4 - i * 0.056, y = 0.79 + Math.exp(-((z - 0.16) ** 2) * 14) * 0.15;
      for (const x of [-0.022, 0.022]) T.spike([x, y, z], [x * 2.4, y + 0.09 + (i % 3) * 0.02, z - 0.08], 0.022, i % 2 ? dark : BLACK, FUR, 3);
    }
    T.tube([[0, 0.66, -0.5, 0.022], [0, 0.55, -0.62, 0.012], [0, 0.42, -0.64, 0.01]], 4, dark, SKIN); T.spike([0, 0.43, -0.64], [0, 0.32, -0.63], 0.035, BLACK, FUR);
    const H = R.part('head', [0, 0.66, 0.42]);
    H.tube([[0, 0.66, 0.36, 0.17, 0.2], [0, 0.6, 0.56, 0.135, 0.15], [0, 0.49, 0.74, 0.075, 0.08], [0, 0.44, 0.85, 0.07, 0.065]], 8, coat(8, hide, dark, dark), FUR);
    H.tube([[0, 0.44, 0.84, 0.072, 0.066], [0, 0.428, 0.875, 0.066, 0.06]], 8, pale, SKIN);
    for (const s of [-1, 1]) {
      H.box(0.024, 0.03, 0.012, [s * 0.03, 0.432, 0.882], BLACK, SKIN);
      H.tube([[s * 0.065, 0.42, 0.74, 0.032], [s * 0.145, 0.44, 0.82, 0.024], [s * 0.165, 0.56, 0.84, 0.003]], 5, IVORY, HORN);
      H.tube([[s * 0.11, 0.73, 0.46, 0.04, 0.025], [s * 0.19, 0.85, 0.42, 0.028, 0.012], [s * 0.22, 0.93, 0.39, 0.003]], 4, hide, FUR);
      H.box(0.02, 0.02, 0.022, [s * 0.118, 0.645, 0.57], 0x8a2a14, GLOW(0.8));
      H.box(0.05, 0.022, 0.08, [s * 0.115, 0.675, 0.56], dark, FUR, [0.4, 0, s * -0.3]);
    }
    const J = R.part('jaw', [0, 0.47, 0.56], H.index);
    J.tube([[0, 0.47, 0.54, 0.09, 0.05], [0, 0.39, 0.74, 0.055, 0.028], [0, 0.375, 0.82, 0.035, 0.018]], 6, dark, FUR);
    legs4(R, [[0.18, 0.52, 0.24, 0.135], [0.18, 0.27, 0.27, 0.07], [0.18, 0.08, 0.26, 0.048]], [[0.15, 0.54, -0.32, 0.135], [0.16, 0.29, -0.42, 0.064], [0.16, 0.08, -0.36, 0.044]], (P, j) => { limb(P, j, hide, BLACK); hoof(P, j[2][0], j[2][2], 0.066); });
  },

  thornwolf(R) {
    const fur = 0x3f3b35, back = 0x24211d, pale = 0x665e4e, thorn = 0x252a18, T = R.part('torso', [0, 0.72, 0]);
    T.tube([[0, 0.76, -0.46, 0.09], [0, 0.75, -0.36, 0.13, 0.14], [0, 0.73, -0.14, 0.11, 0.12], [0, 0.71, 0.14, 0.18, 0.23], [0, 0.76, 0.32, 0.17, 0.2], [0, 0.8, 0.42, 0.1, 0.12]], 9, coat(9, fur, pale, back), FUR);
    for (let i = 0; i < 11; i++) { // bramble hackles: hooked woody thorns
      const z = 0.34 - i * 0.075, y = z > 0 ? 0.91 + 0.02 * Math.sin(i) : 0.86;
      for (const s of [-1, 1]) { const x = s * (0.035 + (i % 3) * 0.022), h = (z > 0 ? 0.2 : 0.13) - (i % 2) * 0.04; T.tube([[x, y - 0.02, z, 0.028], [x * 1.5, y + h * 0.75, z - 0.06, 0.014], [x * 1.9, y + h, z - 0.15, 0.002]], 4, i % 3 === 1 ? 0x3c2c18 : thorn, CLOTH); }
    }
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = 0.3 - (i >> 1) * 0.04; T.spike([s * 0.14, 0.74 + (i % 3) * 0.04, z], [s * 0.27, 0.8 + (i % 3) * 0.06, z - 0.11], 0.024, thorn, CLOTH); }
    const H = R.part('head', [0, 0.86, 0.42]);
    H.tube([[0, 0.76, 0.36, 0.13, 0.15], [0, 0.89, 0.52, 0.09, 0.1]], 8, coat(8, fur, pale, back), FUR);
    H.tube([[0, 0.93, 0.49, 0.09], [0, 0.93, 0.6, 0.11, 0.092], [0, 0.89, 0.72, 0.058, 0.052], [0, 0.875, 0.86, 0.037, 0.032]], 8, coat(8, fur, pale, back), FUR);
    H.box(0.045, 0.035, 0.035, [0, 0.89, 0.872], BLACK, WET);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.065, 0.98, 0.56, 0.04, 0.022], [s * 0.095, 1.1, 0.52, 0.022, 0.012], [s * 0.11, 1.17, 0.49, 0.002]], 4, back, FUR);
      H.box(0.05, 0.02, 0.05, [s * 0.052, 0.963, 0.66], back, FUR, [0.25, s * 0.3, s * -0.35]);
      H.tube([[s * 0.09, 0.9, 0.56, 0.045], [s * 0.16, 0.86, 0.47, 0.005]], 4, pale, FUR);
    }
    eyes(H, 0.052, 0.94, 0.675, 0.017, 0xffb128, 2.4);
    teeth(H, 3, 0.032, 0.862, 0.74, 0.84, 0.028);
    const J = R.part('jaw', [0, 0.87, 0.6], H.index);
    J.tube([[0, 0.855, 0.59, 0.06, 0.03], [0, 0.815, 0.74, 0.038, 0.02], [0, 0.815, 0.84, 0.024, 0.014]], 6, pale, FUR);
    teeth(J, 2, 0.026, 0.83, 0.76, 0.82, 0.025, 1);
    legs4(R, [[0.14, 0.66, 0.24, 0.09], [0.15, 0.42, 0.2, 0.05], [0.15, 0.13, 0.29, 0.033], [0.15, 0.04, 0.31, 0.034]], [[0.12, 0.7, -0.32, 0.11], [0.14, 0.44, -0.21, 0.055], [0.14, 0.22, -0.43, 0.035], [0.14, 0.04, -0.38, 0.032]], (P, j) => {
      limb(P, j, fur, back); paw(P, j[3][0], j[3][2] - 0.01, 0.09, 0.055, 0.13, back); claws(P, j[3][0], 0.012, j[3][2] + 0.08, 3, 0.027, 0.045);
    });
    const Ta = R.part('tail', [0, 0.77, -0.44]);
    Ta.tube([[0, 0.77, -0.42, 0.05], [0, 0.68, -0.62, 0.11], [0, 0.55, -0.82, 0.085], [0, 0.46, -0.98, 0.004]], 7, coat(7, fur, pale, back), FUR);
    Ta.spike([0, 0.75, -0.6], [0, 0.88, -0.75], 0.022, thorn); Ta.spike([0, 0.63, -0.79], [0, 0.73, -0.95], 0.018, thorn);
  },

  grub(R) {
    const flesh = 0x6c6248, fold = 0x453d2a, plate = 0x2e2216;
    const spine = [[0.33, 0.37, 0.19], [0.13, 0.24, 0.23], [-0.11, 0.22, 0.235], [-0.34, 0.2, 0.21], [-0.55, 0.16, 0.165], [-0.72, 0.11, 0.11]];
    spine.forEach(([z, y, r], i) => {
      const S = R.part('segs', [0, y, z]);
      S.tube([[0, y - r * 0.1, z - 0.15, r * 0.66], [0, y, z - 0.08, r * 0.98, r * 0.88], [0, y, z + 0.04, r, r * 0.92], [0, y, z + 0.13, r * 0.74]], 10, (j, k) => (j === 0 ? fold : (k >= 0 && Math.sin((k + 1) / 10 * 6.283) > 0.75 ? plate : flesh)), WET);
      for (const s of [-1, 1]) {
        S.box(0.024, 0.05, 0.05, [s * r * 0.99, y + 0.02, z], plate, WET);
        if (i < 4) S.tube([[s * r * 0.6, y - r * 0.55, z + 0.02, 0.032], [s * r * 1.15, y * 0.4, z + 0.05, 0.02], [s * r * 1.25, 0.004, z + 0.09, 0.004]], 4, plate, HORN);
        if (i > 0) S.spike([s * r * 0.45, y + r * 0.75, z], [s * r * 0.75, y + r * 1.3, z - 0.08], 0.022, plate);
      }
    });
    const H = R.part('head', [0, 0.42, 0.45]);
    H.tube([[0, 0.38, 0.4, 0.17], [0, 0.45, 0.52, 0.15, 0.14], [0, 0.45, 0.63, 0.085]], 9, plate, HORN);
    H.box(0.11, 0.09, 0.03, [0, 0.41, 0.638], 0x1a0d08, WET);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; H.spike([Math.cos(a) * 0.07, 0.41 + Math.sin(a) * 0.06, 0.645], [Math.cos(a) * 0.032, 0.41 + Math.sin(a) * 0.028, 0.7], 0.016, TOOTH); }
    for (const s of [-1, 1]) { H.tube([[s * 0.09, 0.4, 0.57, 0.045], [s * 0.2, 0.33, 0.72, 0.028], [s * 0.05, 0.3, 0.84, 0.002]], 5, 0x201409, HORN); for (let i = 0; i < 3; i++) H.box(0.022, 0.022, 0.022, [s * (0.05 + i * 0.035), 0.535 - i * 0.02, 0.585 - i * 0.015], BLACK, WET); }
  },

  duskbear(R) {
    const fur = 0x33251b, dark = 0x1e1611, pale = 0x6a533b, T = R.part('torso', [0, 0.95, 0]);
    T.tube([[0, 0.96, -0.82, 0.16], [0, 0.99, -0.65, 0.37, 0.38], [0, 0.9, -0.2, 0.35, 0.36], [0, 1.08, 0.22, 0.46, 0.49], [0, 1.06, 0.5, 0.36, 0.38], [0, 1.02, 0.62, 0.2]], 9, coat(9, fur, dark, fur), FUR);
    T.lump([0, 1.48, 0.17], 0.29, 0.17, 0.3, dark, FUR, 0.2, 2);
    for (let i = 0; i < 16; i++) { const a = i * 2.1, z = 0.5 - (i % 11) * 0.12; T.spike([Math.sin(a) * 0.26, 1.24 + Math.cos(a) * 0.08 + (z > 0 ? 0.14 : 0), z], [Math.sin(a) * 0.33, 1.29 + (z > 0 ? 0.18 : 0.01), z - 0.22], 0.06, i % 2 ? dark : fur, FUR, 4); }
    T.spike([0, 1.04, -0.78], [0, 0.94, -0.94], 0.1, dark, FUR, 5);
    const H = R.part('head', [0, 1.1, 0.62]);
    H.tube([[0, 1.1, 0.5, 0.27, 0.29], [0, 1.06, 0.78, 0.21, 0.22]], 9, fur, FUR);
    H.tube([[0, 1.08, 0.7, 0.2], [0, 1.09, 0.87, 0.23, 0.2], [0, 1.0, 1.02, 0.12, 0.11], [0, 0.98, 1.17, 0.085, 0.075]], 8, (i, k) => (i === 2 ? pale : fur), FUR);
    H.box(0.1, 0.075, 0.06, [0, 1.01, 1.18], BLACK, WET);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.16, 1.24, 0.82, 0.085, 0.045], [s * 0.2, 1.36, 0.8, 0.072, 0.03], [s * 0.215, 1.41, 0.79, 0.02]], 6, dark, FUR);
      H.box(0.11, 0.045, 0.09, [s * 0.1, 1.17, 0.975], dark, FUR, [0.2, s * 0.35, s * -0.3]);
    }
    eyes(H, 0.102, 1.125, 1.012, 0.024, 0xd9601c, 1.6);
    teeth(H, 3, 0.065, 0.93, 1.05, 1.15, 0.05);
    const J = R.part('jaw', [0, 0.98, 0.8], H.index);
    J.tube([[0, 0.93, 0.78, 0.15, 0.08], [0, 0.85, 1.0, 0.085, 0.045], [0, 0.85, 1.12, 0.055, 0.03]], 7, dark, FUR);
    teeth(J, 2, 0.055, 0.88, 1.02, 1.1, 0.045, 1);
    legs4(R, [[0.34, 0.98, 0.3, 0.22], [0.39, 0.56, 0.28, 0.14], [0.39, 0.16, 0.38, 0.11], [0.39, 0.08, 0.4, 0.11]], [[0.3, 0.95, -0.55, 0.24], [0.34, 0.54, -0.42, 0.14], [0.34, 0.18, -0.6, 0.11], [0.34, 0.08, -0.55, 0.105]], (P, j) => {
      limb(P, j, fur, dark, 7); paw(P, j[3][0], j[3][2] - 0.03, 0.26, 0.13, 0.32, dark); claws(P, j[3][0], 0.04, j[3][2] + 0.19, 4, 0.056, 0.11, IVORY);
    });
  },

  weavespider(R) {
    const body = 0x221a2a, dark = 0x130e18, band = 0x5a2130, pale = 0x6d6472, T = R.part('torso', [0, 0.56, -0.1]);
    T.tube([[0, 0.66, -0.98, 0.04], [0, 0.72, -0.86, 0.24, 0.22], [0, 0.76, -0.62, 0.36, 0.32], [0, 0.7, -0.36, 0.28, 0.24], [0, 0.6, -0.18, 0.08]], 10, body, WET);
    for (const [z, w] of [[-0.76, 0.1], [-0.62, 0.15], [-0.48, 0.1]]) { const y = z === -0.62 ? 1.085 : z < -0.62 ? 1.005 : 1.02; T.tri([-w, y - 0.045, z], [w, y - 0.045, z], [0, y, z - 0.09], band, WET, [0, 0, z]); T.tri([-w * 0.5, y - 0.02, z + 0.04], [w * 0.5, y - 0.02, z + 0.04], [0, y + 0.004, z - 0.01], band, WET, [0, 0, z]); }
    for (let i = 0; i < 20; i++) { const a = i * 2.4, z = -0.84 + (i % 7) * 0.09; T.spike([Math.cos(a) * 0.29, 0.76 + Math.abs(Math.sin(a)) * 0.24, z], [Math.cos(a) * 0.4, 0.84 + Math.abs(Math.sin(a)) * 0.3, z - 0.11], 0.012, pale, FUR, 3); }
    T.tube([[0, 0.57, -0.22, 0.09], [0, 0.56, -0.04, 0.21, 0.14], [0, 0.57, 0.2, 0.19, 0.15], [0, 0.55, 0.34, 0.11, 0.09]], 9, dark, WET);
    const H = R.part('head', [0, 0.55, 0.3]);
    H.lump([0, 0.56, 0.34], 0.13, 0.11, 0.1, body, WET, 0.08, 3);
    for (const [x, y, z, r] of [[0.038, 0.615, 0.43, 0.028], [0.095, 0.6, 0.4, 0.019], [0.052, 0.665, 0.39, 0.017], [0.125, 0.645, 0.355, 0.013]]) eyes(H, x, y, z, r, 0xff3020, 1.8);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.065, 0.53, 0.39, 0.058], [s * 0.085, 0.42, 0.47, 0.048], [s * 0.075, 0.33, 0.48, 0.025]], 6, body, FUR);
      H.tube([[s * 0.075, 0.34, 0.48, 0.026], [s * 0.065, 0.22, 0.47, 0.016], [s * 0.025, 0.15, 0.42, 0.002]], 5, IVORY, HORN);
      H.tube([[s * 0.14, 0.52, 0.34, 0.028], [s * 0.21, 0.55, 0.5, 0.024], [s * 0.19, 0.34, 0.62, 0.012]], 5, dark, FUR);
    }
    // eight legs: up to a high knee, down to a fine point
    for (const s of [-1, 1]) [[0.2, 0.62, 0.66, 0.9, 0.95], [0.08, 0.86, 0.22, 0.98, 0.36], [-0.05, 0.86, -0.28, 0.98, -0.45], [-0.17, 0.64, -0.62, 0.86, -1.0]].forEach(([z0, kx, kz, fx, fz]) => {
      const P = R.part('legs', [s * 0.16, 0.55, z0]);
      const hip = [s * 0.14, 0.55, z0], knee = [s * kx * 0.68, 1.02, z0 + (kz - z0) * 0.6], shin = [s * fx * 0.9, 0.55, z0 + (fz - z0) * 0.85], foot = [s * fx, 0.005, fz];
      P.tube([[...hip, 0.06], [...knee, 0.042]], 6, body, FUR);
      P.tube([[...knee, 0.048], [...shin, 0.03]], 6, dark, FUR);
      P.tube([[...shin, 0.036], [...foot, 0.004]], 5, body, FUR);
      P.lump(knee, 0.055, 0.055, 0.055, band, WET, 0.1, 2);
      P.spike(shin, [shin[0] * 1.14, shin[1] + 0.05, shin[2]], 0.012, pale);
    });
  },

  basilisk(R) {
    const scale = 0x1b3c34, dark = 0x0f2520, belly = 0x8a805c, crest = 0x6e3424, T = R.part('torso', [0, 0.42, 0]);
    T.tube([[0, 0.38, -0.62, 0.17, 0.15], [0, 0.42, -0.32, 0.29, 0.22], [0, 0.45, 0.12, 0.33, 0.25], [0, 0.47, 0.42, 0.24, 0.2], [0, 0.52, 0.56, 0.16, 0.15]], 10, coat(10, scale, belly, dark), HIDE);
    for (let i = 0; i < 12; i++) { const z = 0.48 - i * 0.095, y = 0.68 - Math.abs(z) * 0.09; T.tri([0, y - 0.05, z + 0.055], [0, y - 0.07, z - 0.065], [0, y + 0.17 - Math.abs(z - 0.1) * 0.1, z - 0.07], i % 2 ? crest : tone(crest, 0.8), HORN, [1, y, z]); }
    for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1, z = 0.4 - (i >> 1) * 0.085, y = 0.5 + (i % 3) * 0.05; T.lump([s * (0.29 - (i % 3) * 0.04), y, z], 0.04, 0.03, 0.05, i % 4 ? dark : tone(scale, 1.3), HORN, 0.15, i); }
    const H = R.part('head', [0, 0.55, 0.52]);
    H.tube([[0, 0.5, 0.48, 0.17, 0.16], [0, 0.64, 0.7, 0.13, 0.12]], 9, coat(9, scale, belly, dark), HIDE);
    H.tube([[0, 0.67, 0.66, 0.13, 0.09], [0, 0.69, 0.82, 0.2, 0.11], [0, 0.66, 1.0, 0.115, 0.07], [0, 0.65, 1.13, 0.065, 0.045]], 8, coat(8, scale, belly, dark), HIDE);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) H.tri([s * 0.12, 0.66 - i * 0.04, 0.73], [s * 0.1, 0.62 - i * 0.04, 0.66], [s * (0.32 - i * 0.015), 0.82 - i * 0.12, 0.58], i % 2 ? crest : tone(crest, 0.75), HORN);
      H.tube([[s * 0.11, 0.74, 0.82, 0.05, 0.025], [s * 0.15, 0.82, 0.72, 0.012]], 5, dark, HORN);
      H.box(0.012, 0.026, 0.012, [s * 0.162, 0.732, 0.906], BLACK, WET);
    }
    eyes(H, 0.14, 0.732, 0.88, 0.036, 0xffc024, 2.4);
    teeth(H, 4, 0.07, 0.625, 0.86, 1.09, 0.04);
    const J = R.part('jaw', [0, 0.6, 0.72], H.index);
    J.tube([[0, 0.58, 0.68, 0.13, 0.05], [0, 0.54, 0.9, 0.1, 0.032], [0, 0.55, 1.09, 0.045, 0.022]], 8, coat(8, belly, belly, 0x5a1e22), HIDE);
    J.tube([[0, 0.575, 0.95, 0.018, 0.008], [0, 0.575, 1.2, 0.012, 0.005]], 4, 0x7a2230, WET);
    for (const s of [-1, 1]) J.spike([0, 0.575, 1.19], [s * 0.035, 0.57, 1.26], 0.008, 0x7a2230);
    teeth(J, 3, 0.062, 0.56, 0.9, 1.06, 0.03, 1);
    // sprawled: elbows and knees stick out sideways
    legs4(R, [[0.22, 0.44, 0.3, 0.12], [0.48, 0.34, 0.26, 0.075], [0.54, 0.09, 0.42, 0.05], [0.54, 0.04, 0.45, 0.05]], [[0.2, 0.4, -0.4, 0.14], [0.46, 0.36, -0.3, 0.085], [0.52, 0.09, -0.52, 0.052], [0.52, 0.04, -0.47, 0.05]], (P, j) => {
      limb(P, j, scale, dark); paw(P, j[3][0], j[3][2], 0.13, 0.05, 0.13, dark); claws(P, j[3][0], 0.014, j[3][2] + 0.08, 4, 0.043, 0.075);
    });
    const Ta = R.part('tail', [0, 0.4, -0.6]);
    Ta.tube([[0, 0.4, -0.56, 0.18, 0.16], [0, 0.27, -0.98, 0.12, 0.11], [0.08, 0.13, -1.38, 0.075, 0.07], [0.04, 0.08, -1.76, 0.035], [-0.1, 0.07, -2.02, 0.004]], 8, coat(8, scale, belly, dark), HIDE);
    for (let i = 0; i < 7; i++) { const z = -0.68 - i * 0.16, y = 0.52 - i * 0.063; Ta.tri([0.01 * i, y - 0.06, z + 0.06], [0.01 * i, y - 0.08, z - 0.05], [0.01 * i, y + 0.11 - i * 0.008, z - 0.07], i % 2 ? crest : tone(crest, 0.8), HORN, [1, y, z]); }
  },

  rune_moth(R) {
    const fur = 0x4a4038, dark = 0x241d24, wing = 0x3a2a46, wing2 = 0x241c30, rim = 0x6e6049, rune = 0xb98cff;
    const T = R.part('torso', [0, 0, 0]);
    T.lump([0, 0.03, 0.02], 0.17, 0.16, 0.19, fur, FUR, 0.28, 2, 1);
    T.tube([[0, -0.01, -0.11, 0.12], [0, -0.08, -0.25, 0.105], [0, -0.17, -0.4, 0.08], [0, -0.27, -0.52, 0.004]], 8, (i) => (i % 2 ? dark : fur), FUR);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) T.tube([[s * 0.09, -0.08, 0.1 - i * 0.09, 0.02], [s * 0.23, -0.2, 0.14 - i * 0.12, 0.012], [s * 0.22, -0.38, 0.19 - i * 0.14, 0.002]], 4, dark, HORN);
    const H = R.part('head', [0, 0.1, 0.19]);
    H.lump([0, 0.11, 0.24], 0.11, 0.1, 0.09, fur, FUR, 0.2, 7, 1);
    for (const s of [-1, 1]) {
      H.lump([s * 0.078, 0.125, 0.295], 0.052, 0.058, 0.045, 0x14101a, WET, 0.05, 1, 1);
      H.lump([s * 0.092, 0.145, 0.332], 0.014, 0.014, 0.014, rune, GLOW(2), 0, 1);
      H.tube([[s * 0.04, 0.19, 0.26, 0.012], [s * 0.19, 0.4, 0.36, 0.01], [s * 0.34, 0.45, 0.36, 0.003]], 4, rim, HORN);
      for (let i = 1; i < 7; i++) { const u = i / 7, x = s * (0.04 + u * 0.3), y = 0.19 + Math.sin(u * 2) * 0.28, z = 0.26 + u * 0.11; H.spike([x, y, z], [x + s * 0.02, y - 0.09 * (1 - u * 0.5), z - 0.02], 0.009, rim); H.spike([x, y, z], [x - s * 0.05, y + 0.07 * (1 - u * 0.5), z - 0.02], 0.009, rim); }
    }
    for (const s of [-1, 1]) {
      const W = R.part('wings', [s * 0.1, 0.08, 0]);
      const panel = (pts, col, lift) => {
        const c = [0, 0]; for (const [x, z] of pts) { c[0] += x / pts.length; c[1] += z / pts.length; }
        const at = ([x, z]) => [s * x, 0.07 + lift + x * 0.3, z];
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = [c[0] + (a[0] - c[0]) * 0.8, c[1] + (a[1] - c[1]) * 0.8], ib = [c[0] + (b[0] - c[0]) * 0.8, c[1] + (b[1] - c[1]) * 0.8]; W.tri(at(c), at(ia), at(ib), col, FUR); W.quad(at(ia), at(a), at(b), at(ib), i % 2 ? rim : tone(rim, 0.7), FUR); }
        return at;
      };
      const up = panel([[0.1, 0.12], [0.45, 0.34], [0.92, 0.4], [1.06, 0.24], [0.88, 0.12], [0.94, -0.02], [0.62, -0.08], [0.1, -0.02]], wing, 0.012);
      const low = panel([[0.1, -0.02], [0.56, -0.12], [0.74, -0.34], [0.6, -0.42], [0.5, -0.64], [0.36, -0.46], [0.18, -0.42]], wing2, -0.012);
      // glowing sigils: a ringed eye on each wing and a few strokes
      for (const [at, x, z, r] of [[up, 0.7, 0.16, 0.11], [low, 0.44, -0.27, 0.085]]) {
        for (const d of [0.012, -0.012]) {
          const p = (dx, dz) => { const q = at([x + dx, z + dz]); q[1] += d; return q; };
          for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = (i + 0.72) / 6 * 6.283; W.quad(p(Math.cos(a) * r, Math.sin(a) * r), p(Math.cos(b) * r, Math.sin(b) * r), p(Math.cos(b) * r * 0.72, Math.sin(b) * r * 0.72), p(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72), rune, GLOW(1.7)); }
          W.tri(p(0, r * 0.42), p(r * 0.26, -r * 0.2), p(-r * 0.26, -r * 0.2), rune, GLOW(1.7));
          W.quad(p(-r * 1.9, -0.012), p(-r * 1.25, 0.03), p(-r * 1.25, 0.008), p(-r * 1.9, -0.034), rune, GLOW(1.2));
        }
      }
    }
    return { float: 1.1, scale: 1.3 };
  },

  wyvern(R) {
    const red = 0x5a1f1a, dark = 0x30100e, belly = 0x8a6a42, memb = 0x5c2a1c, memb2 = 0x451c14, T = R.part('torso', [0, 1.05, 0]);
    T.tube([[0, 0.92, -0.45, 0.14], [0, 0.98, -0.26, 0.25, 0.25], [0, 1.14, 0.1, 0.31, 0.33], [0, 1.27, 0.34, 0.22, 0.25], [0, 1.34, 0.44, 0.14]], 10, coat(10, red, belly, dark), HIDE);
    for (let i = 0; i < 6; i++) T.spike([0, 1.5 - i * 0.075, 0.3 - i * 0.14], [0, 1.69 - i * 0.085, 0.18 - i * 0.15], 0.042, dark);
    const H = R.part('head', [0, 1.34, 0.38]);
    H.tube([[0, 1.28, 0.3, 0.17], [0, 1.58, 0.56, 0.115], [0, 1.86, 0.58, 0.095], [0, 2.01, 0.72, 0.085]], 9, coat(9, red, belly, dark), HIDE);
    for (let i = 0; i < 4; i++) H.spike([0, 1.58 + i * 0.13, 0.44 + (i > 2 ? 0.07 : 0)], [0, 1.66 + i * 0.14, 0.3 + (i > 2 ? 0.08 : 0)], 0.03, dark);
    H.tube([[0, 2.02, 0.66, 0.1, 0.09], [0, 2.05, 0.82, 0.135, 0.105], [0, 1.99, 1.02, 0.075, 0.062], [0, 1.95, 1.2, 0.045, 0.04]], 8, coat(8, red, belly, dark), HIDE);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.07, 2.11, 0.76, 0.045], [s * 0.15, 2.22, 0.58, 0.028], [s * 0.19, 2.24, 0.34, 0.002]], 5, IVORY, HORN);
      H.tube([[s * 0.1, 2.0, 0.76, 0.028], [s * 0.21, 1.97, 0.62, 0.002]], 4, IVORY, HORN);
      H.box(0.06, 0.03, 0.09, [s * 0.075, 2.12, 0.9], dark, HORN, [0.3, s * 0.3, s * -0.4]);
    }
    eyes(H, 0.096, 2.075, 0.93, 0.024, 0xffc12a, 2.6);
    teeth(H, 4, 0.043, 1.945, 0.98, 1.16, 0.045);
    const J = R.part('jaw', [0, 1.96, 0.8], H.index);
    J.tube([[0, 1.93, 0.76, 0.09, 0.04], [0, 1.855, 1.0, 0.06, 0.028], [0, 1.855, 1.15, 0.03, 0.018]], 7, coat(7, belly, belly, 0x4a1512), HIDE);
    teeth(J, 3, 0.038, 1.875, 1.0, 1.12, 0.035, 1);
    // two legs, bird-jointed; the arms are the wings
    for (const s of [-1, 1]) {
      const P = R.part('legs', [s * 0.2, 0.96, -0.14]);
      P.tube([[s * 0.19, 1.02, -0.18, 0.15], [s * 0.27, 0.62, 0.08, 0.085], [s * 0.27, 0.3, -0.18, 0.052], [s * 0.27, 0.06, -0.02, 0.048]], 7, (i) => (i < 2 ? red : dark), HIDE);
      for (const dx of [-0.11, 0, 0.11]) { P.tube([[s * 0.27, 0.07, -0.01, 0.038], [s * 0.27 + dx, 0.045, 0.18, 0.028]], 5, dark, HIDE); P.spike([s * 0.27 + dx, 0.05, 0.17], [s * 0.27 + dx * 1.2, 0.004, 0.3], 0.028, IVORY); }
      P.spike([s * 0.27, 0.09, -0.04], [s * 0.27, 0.01, -0.19], 0.028, IVORY);
    }
    for (const s of [-1, 1]) batWing(R.part('wings', [s * 0.22, 1.32, 0.16]), s, [0.2, 1.32, 0.18], [0.7, 1.72, 0.02], [1.12, 1.94, 0.12], [[2.02, 1.82, -0.02], [1.8, 1.24, -0.3], [1.3, 0.88, -0.44], [0.76, 0.78, -0.5]], [0.2, 0.98, -0.28], dark, memb, memb2);
    const Ta = R.part('tail', [0, 0.95, -0.42]);
    Ta.tube([[0, 0.96, -0.38, 0.17], [0, 0.74, -0.8, 0.1], [0.1, 0.56, -1.18, 0.062], [0.08, 0.62, -1.52, 0.04], [-0.04, 0.84, -1.74, 0.03]], 8, coat(8, red, belly, dark), HIDE);
    for (let i = 0; i < 4; i++) Ta.spike([0.025 * i, 0.9 - i * 0.11, -0.6 - i * 0.22], [0.025 * i, 1.03 - i * 0.11, -0.74 - i * 0.22], 0.03, dark);
    Ta.tube([[-0.04, 0.84, -1.74, 0.03], [-0.07, 0.94, -1.8, 0.07], [-0.1, 1.06, -1.82, 0.035], [-0.08, 1.2, -1.66, 0.002]], 6, IVORY, HORN);
  },

  gloomdrake(R) {
    const scale = 0x2c2148, dark = 0x160f27, belly = 0x5e5470, memb = 0x2e1c4a, memb2 = 0x22143a, glow = 0xa978ff, T = R.part('torso', [0, 1.1, 0]);
    T.tube([[0, 1.05, -0.72, 0.18], [0, 1.08, -0.52, 0.34, 0.33], [0, 1.02, -0.1, 0.32, 0.31], [0, 1.2, 0.28, 0.46, 0.48], [0, 1.28, 0.54, 0.32, 0.36], [0, 1.36, 0.66, 0.2]], 11, coat(11, scale, belly, dark), HIDE);
    for (let i = 0; i < 9; i++) { const z = 0.5 - i * 0.14, y = i < 4 ? 1.64 - Math.abs(i - 2) * 0.04 : 1.34; T.spike([0, y - 0.04, z], [0, y + 0.3 - i * 0.012, z - 0.19], 0.062, i % 2 ? dark : tone(glow, 0.42)); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) T.box(0.012, 0.06, 0.13, [s * 0.43 - s * i * 0.012, 1.2 - i * 0.015, 0.36 - i * 0.19], glow, GLOW(1.4), [0.7, 0, s * 0.2]);
    const H = R.part('head', [0, 1.4, 0.6]);
    H.tube([[0, 1.3, 0.5, 0.26, 0.28], [0, 1.66, 0.84, 0.17], [0, 1.98, 0.94, 0.13], [0, 2.14, 1.1, 0.12]], 10, coat(10, scale, belly, dark), HIDE);
    for (let i = 0; i < 5; i++) H.spike([0, 1.74 + i * 0.1, 0.68 + i * 0.05], [0, 1.9 + i * 0.11, 0.47 + i * 0.06], 0.045, dark);
    H.tube([[0, 2.16, 1.02, 0.15, 0.13], [0, 2.2, 1.24, 0.21, 0.15], [0, 2.1, 1.48, 0.11, 0.09], [0, 2.05, 1.68, 0.065, 0.055]], 9, coat(9, scale, belly, dark), HIDE);
    H.spike([0, 2.1, 1.64], [0, 2.22, 1.72], 0.035, IVORY);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.11, 2.32, 1.14, 0.075], [s * 0.3, 2.52, 0.92, 0.05], [s * 0.36, 2.54, 0.6, 0.028], [s * 0.3, 2.66, 0.42, 0.002]], 6, IVORY, HORN);
      H.tube([[s * 0.16, 2.2, 1.12, 0.05], [s * 0.38, 2.2, 0.88, 0.022], [s * 0.46, 2.26, 0.7, 0.002]], 5, IVORY, HORN);
      for (let i = 0; i < 3; i++) H.spike([s * 0.13, 2.07 - i * 0.015, 1.16 - i * 0.08], [s * (0.27 - i * 0.02), 1.96 - i * 0.05, 1.0 - i * 0.1], 0.028, dark);
      H.box(0.1, 0.045, 0.15, [s * 0.12, 2.3, 1.34], dark, HORN, [0.35, s * 0.35, s * -0.42]);
    }
    eyes(H, 0.152, 2.228, 1.39, 0.036, glow, 2.8);
    teeth(H, 5, 0.066, 2.05, 1.42, 1.65, 0.068);
    const J = R.part('jaw', [0, 2.06, 1.2], H.index);
    J.tube([[0, 2.01, 1.12, 0.15, 0.065], [0, 1.89, 1.45, 0.095, 0.045], [0, 1.9, 1.63, 0.045, 0.028]], 8, coat(8, belly, belly, 0x3c1030), HIDE);
    J.box(0.06, 0.015, 0.2, [0, 1.955, 1.38], glow, GLOW(1.2), [0.3, 0, 0]);
    teeth(J, 4, 0.06, 1.92, 1.36, 1.6, 0.052, 1);
    legs4(R, [[0.36, 1.1, 0.32, 0.2], [0.46, 0.62, 0.22, 0.12], [0.46, 0.16, 0.44, 0.085], [0.46, 0.08, 0.47, 0.08]], [[0.29, 1.08, -0.5, 0.23], [0.39, 0.66, -0.26, 0.12], [0.39, 0.26, -0.66, 0.075], [0.39, 0.08, -0.54, 0.07]], (P, j) => {
      limb(P, j, scale, dark, 7); paw(P, j[3][0], j[3][2] - 0.02, 0.22, 0.11, 0.22, dark); claws(P, j[3][0], 0.03, j[3][2] + 0.15, 4, 0.06, 0.14, IVORY);
    });
    for (const s of [-1, 1]) batWing(R.part('wings', [s * 0.28, 1.56, 0.22]), s, [0.26, 1.54, 0.24], [0.92, 2.16, -0.04], [1.46, 2.5, 0.1], [[2.66, 2.44, -0.14], [2.42, 1.7, -0.5], [1.78, 1.22, -0.7], [1.02, 1.08, -0.76]], [0.28, 1.34, -0.42], dark, memb, memb2);
    const Ta = R.part('tail', [0, 1.05, -0.68]);
    Ta.tube([[0, 1.08, -0.62, 0.23], [0, 0.8, -1.14, 0.14], [0.14, 0.52, -1.66, 0.085], [0.1, 0.46, -2.14, 0.05], [-0.08, 0.58, -2.52, 0.02]], 9, coat(9, scale, belly, dark), HIDE);
    for (let i = 0; i < 7; i++) Ta.spike([0.018 * i, 1.14 - i * 0.11, -0.82 - i * 0.23], [0.018 * i, 1.36 - i * 0.12, -1.0 - i * 0.23], 0.045, i % 2 ? dark : tone(glow, 0.42));
    Ta.tri([-0.08, 0.58, -2.45], [-0.4, 0.62, -2.72], [-0.1, 0.58, -2.95], memb, HIDE); Ta.tri([-0.08, 0.58, -2.45], [0.24, 0.62, -2.7], [-0.1, 0.58, -2.95], memb2, HIDE);
  },

  aether_wisp(R) {
    const pale = 0xbfe4ff, deep = 0x3f86c8, husk = 0x26384e;
    const C = R.part('core', [0, 0, 0]);
    C.lump([0, 0, 0], 0.11, 0.17, 0.11, 0x8cc4ee, GLOW(1.5), 0.22, 4, 1);
    const S = R.part('torso', [0, 0, 0], undefined, true);
    for (let i = 0; i < 11; i++) { // broken glassy husk around the light
      const a = i * 2.4, y = 1 - (i + 0.5) / 11 * 2, r = Math.sqrt(1 - y * y), d = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (d[2] > 0.72) continue;
      const u = [-d[2], 0, d[0]], l = Math.hypot(u[0], u[2]) || 1, t = [u[0] / l, 0, u[2] / l], v = [d[1] * t[2], d[2] * t[0] - d[0] * t[2], -d[1] * t[0]];
      const at = (p, q, k) => [d[0] * k + t[0] * p + v[0] * q, d[1] * k * 1.25 + t[1] * p + v[1] * q, d[2] * k + t[2] * p + v[2] * q];
      S.tri(at(-0.14, -0.08, 0.27), at(0.14, -0.05, 0.27), at(0.01, 0.17, 0.29), deep, [0.2, 0.3, 0.2]);
    }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1; S.tube([[x, -0.14, z, 0.045], [x * 1.7, -0.36, z * 1.7 - 0.03, 0.025], [x * 1.1 + 0.05, -0.55, z - 0.1, 0.012], [x * 1.6, -0.74, z - 0.18, 0.002]], 4, i % 2 ? deep : pale, [0.3, 0, 0.45]); }
    const O = R.part('orbit', [0, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, x = Math.cos(a) * 0.46, z = Math.sin(a) * 0.46, y = Math.sin(a * 2) * 0.13, h = 0.11 + (i % 3) * 0.04;
      O.tube([[x, y - h, z, 0.002], [x, y - h * 0.2, z, 0.036], [x * 0.97, y + h, z * 0.97, 0.002]], 4, husk, [0.25, 0.4, 0]);
      O.lump([x, y - h * 0.15, z], 0.018, 0.035, 0.018, pale, GLOW(1.3), 0, 1);
    }
    return { float: 1.15 };
  },

  shadow_stalker(R) {
    const hide = 0x1d1929, dark = 0x0f0d17, rib = 0x383046, glow = 0xa66cff, bone = 0x6e6680, T = R.part('torso', [0, 0.95, 0]);
    T.tube([[0, 0.86, -0.6, 0.08], [0, 0.89, -0.46, 0.17, 0.18], [0, 0.91, -0.14, 0.095, 0.11], [0, 1.0, 0.18, 0.21, 0.29], [0, 1.12, 0.36, 0.2, 0.24], [0, 1.08, 0.48, 0.11]], 8, coat(8, hide, dark, dark), HIDE);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) T.tube([[s * 0.11, 1.18 - i * 0.015, 0.3 - i * 0.085, 0.016], [s * 0.215, 1.0, 0.28 - i * 0.085, 0.014], [s * 0.13, 0.78 + i * 0.015, 0.29 - i * 0.085, 0.006]], 4, rib, HORN);
    for (let i = 0; i < 9; i++) { const z = 0.4 - i * 0.12, y = i < 3 ? 1.34 - i * 0.04 : 1.01; T.spike([0, y - 0.04, z], [0, y + 0.2 - (i > 4 ? 0.06 : 0), z - 0.16], 0.032, i % 2 ? bone : dark); }
    for (const s of [-1, 1]) T.spike([s * 0.13, 1.28, 0.3], [s * 0.3, 1.52, 0.06], 0.05, dark);
    const H = R.part('head', [0, 1.1, 0.48]);
    H.tube([[0, 1.1, 0.42, 0.13, 0.15], [0, 1.06, 0.7, 0.085, 0.09]], 8, hide, HIDE);
    H.tube([[0, 1.08, 0.66, 0.095], [0, 1.09, 0.8, 0.125, 0.095], [0, 1.03, 0.97, 0.062, 0.052], [0, 1.0, 1.13, 0.032, 0.028]], 7, coat(7, hide, rib, dark), HIDE);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.075, 1.16, 0.76, 0.042, 0.02], [s * 0.2, 1.3, 0.55, 0.022, 0.012], [s * 0.27, 1.34, 0.26, 0.002]], 4, dark, HORN);
      H.tube([[s * 0.09, 1.1, 0.74, 0.03, 0.016], [s * 0.23, 1.12, 0.56, 0.002]], 4, dark, HORN);
      H.box(0.02, 0.012, 0.085, [s * 0.078, 1.122, 0.915], glow, GLOW(3), [0.35, s * 0.42, s * -0.4]);
      H.box(0.045, 0.02, 0.1, [s * 0.078, 1.148, 0.9], dark, HIDE, [0.35, s * 0.42, s * -0.4]);
    }
    teeth(H, 4, 0.033, 0.988, 0.94, 1.1, 0.045);
    const J = R.part('jaw', [0, 1.02, 0.75], H.index);
    J.tube([[0, 0.99, 0.72, 0.07, 0.032], [0, 0.93, 0.95, 0.043, 0.022], [0, 0.93, 1.1, 0.022, 0.013]], 6, dark, HIDE);
    teeth(J, 3, 0.028, 0.945, 0.95, 1.08, 0.038, 1);
    // long forelimbs, hooked claws
    legs4(R, [[0.21, 1.0, 0.3, 0.1], [0.31, 0.6, 0.2, 0.052], [0.3, 0.14, 0.52, 0.033], [0.3, 0.05, 0.55, 0.034]], [[0.14, 0.88, -0.45, 0.11], [0.2, 0.54, -0.22, 0.052], [0.2, 0.26, -0.62, 0.03], [0.2, 0.05, -0.52, 0.028]], (P, j, s, front) => {
      limb(P, j, hide, dark); paw(P, j[3][0], j[3][2] - 0.02, 0.1, 0.055, 0.13, dark); claws(P, j[3][0], 0.02, j[3][2] + 0.07, front ? 4 : 3, 0.033, front ? 0.13 : 0.07, bone);
      if (front) P.spike([j[1][0], j[1][1], j[1][2]], [j[1][0] * 1.35, j[1][1] + 0.14, j[1][2] - 0.14], 0.035, bone);
    });
    const Ta = R.part('tail', [0, 0.9, -0.58]);
    Ta.tube([[0, 0.9, -0.55, 0.055], [0, 0.68, -0.92, 0.036], [0.08, 0.62, -1.3, 0.026], [0.06, 0.82, -1.6, 0.02], [-0.04, 1.06, -1.68, 0.016]], 6, hide, HIDE);
    Ta.tube([[-0.04, 1.05, -1.68, 0.02], [-0.06, 1.15, -1.66, 0.075, 0.018], [-0.06, 1.34, -1.5, 0.002]], 4, bone, HORN);
  },

  wraith(R) {
    const cloth = 0x232836, cloth2 = 0x151922, rag = 0x3a4254, bone = 0x8f94a2, glow = 0x9fd8ff;
    const G = R.part('torso', [0, 0.9, 0], undefined, true);
    const ring = (y, rx, rz, z, jag = 0) => Array.from({ length: 12 }, (_, k) => { const a = k / 12 * 6.283; return [Math.sin(a) * rx, y + (k % 2 ? jag : -jag * 0.4), z + Math.cos(a) * rz]; });
    G.skin([ring(1.0, 0.17, 0.13, 0), ring(0.62, 0.23, 0.18, -0.05), ring(0.22, 0.34, 0.26, -0.17, 0.14)], (i, k) => (k % 3 ? cloth : cloth2), CLOTH, { capA: false, capB: false });
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, x = Math.sin(a) * 0.28, z = Math.cos(a) * 0.21 - 0.14; G.tri([x - 0.07, 0.34, z], [x + 0.07, 0.34, z], [x * 1.25, -0.06 - (i % 3) * 0.1, z * 1.3 - 0.16], i % 2 ? rag : cloth2, CLOTH); }
    const B = R.part('body', [0, 0.95, 0]);
    B.tube([[0, 0.9, 0, 0.17, 0.12], [0, 1.18, 0.01, 0.23, 0.15], [0, 1.42, 0, 0.27, 0.15], [0, 1.54, -0.02, 0.09]], 9, cloth, CLOTH);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) B.tube([[0, 1.36 - i * 0.075, 0.158, 0.012], [s * 0.1, 1.34 - i * 0.08, 0.14, 0.01], [s * 0.15, 1.38 - i * 0.085, 0.09, 0.004]], 4, bone, HORN);
    B.tube([[0, 1.42, 0.155, 0.014], [0, 1.06, 0.13, 0.01]], 4, bone, HORN);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.tri([s * 0.16, 1.52 - i * 0.03, 0.04], [s * 0.3, 1.46 - i * 0.05, -0.1], [s * (0.42 - i * 0.03), 1.14 - i * 0.14, -0.14], i % 2 ? rag : cloth2, CLOTH);
    const H = R.part('head', [0, 1.55, 0]);
    const hood = (y, r, front, z) => Array.from({ length: 11 }, (_, k) => { const a = front + k / 10 * (6.283 - front * 2); return [Math.sin(a) * r, y, z + Math.cos(a) * r]; });
    H.skin([hood(1.5, 0.19, 0.55, 0.02), hood(1.68, 0.2, 0.75, 0.02), hood(1.82, 0.17, 0.55, 0.01), hood(1.9, 0.07, 0.1, -0.02)], cloth, CLOTH, { capA: false, capB: false, loop: false });
    H.spike([0, 1.86, -0.08], [0, 1.74, -0.36], 0.09, cloth, CLOTH, 6);
    H.lump([0, 1.67, -0.02], 0.13, 0.15, 0.11, 0x05060a, [1, 0, 0], 0.03, 1, 1);
    H.lump([0, 1.67, 0.065], 0.072, 0.098, 0.05, bone, HORN, 0.14, 6, 1);
    for (const s of [-1, 1]) H.box(0.036, 0.022, 0.014, [s * 0.034, 1.69, 0.118], 0x05060a, [1, 0, 0], [0, 0, s * 0.35]);
    eyes(H, 0.033, 1.69, 0.126, 0.013, glow, 3.2);
    H.box(0.05, 0.03, 0.02, [0, 1.6, 0.102], 0x05060a, [1, 0, 0]);
    for (const s of [-1, 1]) {
      const A = R.part('arms', [s * 0.25, 1.42, 0]);
      A.tube([[s * 0.23, 1.45, 0, 0.085], [s * 0.4, 1.2, 0.02, 0.075], [s * 0.46, 1.04, 0.14, 0.085]], 7, cloth, CLOTH);
      A.tri([s * 0.4, 1.18, 0.0], [s * 0.47, 1.0, 0.13], [s * 0.44, 0.68, -0.08], rag, CLOTH);
      A.tube([[s * 0.45, 1.06, 0.12, 0.028], [s * 0.45, 0.92, 0.3, 0.022]], 5, bone, HORN);
      for (let i = 0; i < 4; i++) { const dx = (i - 1.5) * 0.034; A.tube([[s * 0.45 + dx * 0.5, 0.92, 0.3, 0.014], [s * 0.45 + dx, 0.85, 0.39, 0.01], [s * 0.45 + dx * 1.3, 0.73, 0.4, 0.002]], 4, bone, HORN); }
    }
    const C = R.part('core', [0, 1.22, 0.14]);
    C.lump([0, 1.22, 0.15], 0.045, 0.062, 0.035, glow, GLOW(2.6), 0.15, 3);
    return { float: 0.3 };
  },

  void_beast(R) {
    const hide = 0x1a2030, dark = 0x0c101a, plate = 0x2c3346, glow = 0x2fd8d0, T = R.part('torso', [0, 1.25, 0]);
    T.tube([[0, 0.98, -0.92, 0.17], [0, 1.0, -0.72, 0.31, 0.3], [0, 1.06, -0.32, 0.27, 0.29], [0, 1.34, 0.12, 0.56, 0.6], [0, 1.44, 0.46, 0.5, 0.54], [0, 1.34, 0.66, 0.3]], 10, coat(10, hide, dark, plate), HIDE);
    T.lump([0, 1.93, 0.16], 0.36, 0.2, 0.38, plate, HIDE, 0.22, 4);
    for (const [x, y, z, h, lx] of [[0, 2.02, 0.2, 0.56, 0], [0.24, 1.88, 0.3, 0.38, 0.18], [-0.25, 1.86, 0.06, 0.44, -0.2], [0.17, 1.84, -0.12, 0.3, 0.12], [-0.1, 1.7, -0.3, 0.24, -0.08], [0.02, 1.36, -0.56, 0.2, 0.02]]) {
      T.tube([[x, y - 0.14, z, 0.09], [x + lx * 0.5, y + h * 0.4, z - h * 0.3, 0.065], [x + lx, y + h, z - h * 0.75, 0.002]], 5, glow, [0.2, 0.3, 0.9]);
      T.tube([[x, y - 0.18, z, 0.125], [x + lx * 0.2, y + h * 0.1, z - h * 0.08, 0.1]], 6, dark, HIDE, { capB: false });
    }
    for (const s of [-1, 1]) {
      for (const [a, b] of [[[0.53, 1.5, 0.3], [0.5, 1.22, 0.14]], [[0.5, 1.22, 0.14], [0.54, 1.18, -0.02]], [[0.54, 1.36, 0.46], [0.53, 1.14, 0.44]]]) T.tube([[s * a[0], a[1], a[2], 0.018], [s * b[0], b[1], b[2], 0.012]], 4, glow, GLOW(1.5));
    }
    const H = R.part('head', [0, 1.32, 0.64]);
    H.tube([[0, 1.36, 0.52, 0.3, 0.33], [0, 1.22, 0.92, 0.22, 0.22]], 9, hide, HIDE);
    H.tube([[0, 1.24, 0.84, 0.23, 0.2], [0, 1.24, 1.06, 0.29, 0.19], [0, 1.14, 1.3, 0.2, 0.11], [0, 1.1, 1.46, 0.13, 0.075]], 8, coat(8, hide, dark, plate), HIDE);
    for (const s of [-1, 1]) {
      H.tube([[s * 0.2, 1.38, 1.0, 0.1], [s * 0.46, 1.5, 0.92, 0.072], [s * 0.58, 1.74, 1.04, 0.04], [s * 0.5, 1.94, 1.22, 0.002]], 6, 0x6a6a62, HORN);
      H.box(0.15, 0.055, 0.2, [s * 0.14, 1.375, 1.17], plate, HORN, [0.35, s * 0.3, s * -0.42]);
      eyes(H, 0.215, 1.285, 1.2, 0.034, glow, 3); eyes(H, 0.14, 1.262, 1.33, 0.022, glow, 2.6); eyes(H, 0.244, 1.315, 1.09, 0.02, glow, 2.4);
    }
    teeth(H, 5, 0.11, 1.07, 1.2, 1.46, 0.085);
    // split lower jaw: two tusked mandibles
    const J = R.part('jaw', [0, 1.14, 0.96], H.index);
    for (const s of [-1, 1]) {
      J.tube([[s * 0.13, 1.08, 0.9, 0.11, 0.07], [s * 0.19, 0.92, 1.22, 0.075, 0.05], [s * 0.11, 0.91, 1.48, 0.028]], 6, dark, HIDE);
      J.tube([[s * 0.18, 0.94, 1.28, 0.045], [s * 0.29, 1.04, 1.45, 0.028], [s * 0.25, 1.24, 1.53, 0.002]], 5, IVORY, HORN);
      for (let i = 0; i < 3; i++) J.spike([s * (0.15 - i * 0.012), 0.95, 1.1 + i * 0.13], [s * (0.13 - i * 0.012), 1.04, 1.12 + i * 0.13], 0.022, TOOTH);
    }
    J.box(0.14, 0.02, 0.3, [0, 0.99, 1.14], glow, GLOW(0.8), [0.35, 0, 0]);
    // knuckle-walking forelimbs, small hindquarters
    legs4(R, [[0.5, 1.34, 0.28, 0.27], [0.7, 0.8, 0.26, 0.15], [0.66, 0.34, 0.5, 0.19], [0.64, 0.14, 0.56, 0.14]], [[0.25, 1.02, -0.66, 0.2], [0.36, 0.6, -0.44, 0.11], [0.36, 0.24, -0.84, 0.072], [0.36, 0.08, -0.72, 0.07]], (P, j, s, front) => {
      limb(P, j, hide, dark, 7);
      if (front) {
        paw(P, j[3][0], j[3][2] - 0.05, 0.32, 0.17, 0.34, dark); claws(P, j[3][0], 0.06, j[3][2] + 0.19, 4, 0.072, 0.17, 0x6a6a62);
        P.lump([j[0][0] * 1.05, j[0][1] + 0.06, j[0][2]], 0.26, 0.24, 0.28, plate, HIDE, 0.25, 9);
        P.spike([j[1][0], j[1][1], j[1][2] - 0.08], [j[1][0] * 1.25, j[1][1] + 0.12, j[1][2] - 0.4], 0.07, 0x6a6a62);
        P.tube([[j[1][0] * 1.17, j[1][1] + 0.06, j[1][2] + 0.04, 0.016], [j[2][0] * 1.27, j[2][1] + 0.08, j[2][2], 0.012]], 4, glow, GLOW(1.4));
      } else { paw(P, j[3][0], j[3][2] - 0.02, 0.17, 0.09, 0.2, dark); claws(P, j[3][0], 0.025, j[3][2] + 0.14, 3, 0.055, 0.09, 0x6a6a62); }
    });
    const Ta = R.part('tail', [0, 0.98, -0.88]);
    Ta.tube([[0, 0.98, -0.84, 0.15], [0, 0.72, -1.2, 0.085], [0.1, 0.56, -1.52, 0.05], [0.08, 0.66, -1.84, 0.02]], 7, coat(7, hide, dark, plate), HIDE);
    for (let i = 0; i < 3; i++) Ta.spike([0.03 * i, 0.98 - i * 0.16, -1.0 - i * 0.22], [0.03 * i, 1.16 - i * 0.16, -1.16 - i * 0.22], 0.045, glow, [0.2, 0.3, 0.7]);
  },

  warden(R) {
    const stone = 0x403c37, dark = 0x26231f, light = 0x55504a, moss = 0x3c4824, ember = 0xff6414;
    const rock = (P, x, y, z, rx, ry, rz, col = stone, seed = 1) => P.lump([x, y, z], rx, ry, rz, col, HIDE, 0.2, seed, 0);
    const T = R.part('torso', [0, 1.35, 0]);
    rock(T, 0, 1.22, -0.02, 0.36, 0.3, 0.27, dark, 3);
    T.box(0.5, 0.2, 0.4, [0, 1.05, 0], dark, HIDE, [0, 0.1, 0], 1.15);
    rock(T, -0.33, 1.83, 0.02, 0.45, 0.43, 0.38, stone, 5); rock(T, 0.33, 1.83, 0.02, 0.45, 0.43, 0.38, stone, 9);
    rock(T, 0, 2.02, -0.2, 0.55, 0.42, 0.36, light, 2); rock(T, 0, 1.6, -0.18, 0.42, 0.36, 0.3, dark, 12);
    // the cracked chest: broken ribs of stone round the stolen ember
    T.box(0.36, 0.44, 0.06, [0, 1.62, 0.24], 0x140a05, HIDE);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) T.box(0.22, 0.085, 0.13, [s * (0.2 + (i === 1 ? 0.02 : 0)), 1.47 + i * 0.16, 0.34], i % 2 ? light : stone, HIDE, [0, -s * 0.25, s * (i - 1) * 0.3 + s * 0.08], 0.85);
    for (const [x, y, z, a, l] of [[-0.36, 1.94, 0.38, 0.6, 0.3], [0.4, 1.74, 0.38, -0.8, 0.26], [0.1, 1.33, 0.29, 0.3, 0.22], [-0.17, 1.36, 0.3, -0.9, 0.18]]) T.box(0.022, l, 0.02, [x, y, z], ember, GLOW(2), [0, 0, a]);
    for (let i = 0; i < 9; i++) { const a = i * 2.4; T.lump([Math.cos(a) * 0.44, 2.3 - (i % 3) * 0.1 - Math.abs(Math.cos(a)) * 0.08, -0.14 + Math.sin(a) * 0.2], 0.14, 0.055, 0.13, i % 3 ? moss : tone(moss, 0.75), FUR, 0.45, i + 20); }
    for (const [x, z, h] of [[-0.3, -0.34, 0.45], [0.22, -0.4, 0.34], [0.02, -0.42, 0.6]]) T.tube([[x, 2.14, z, 0.13], [x * 1.25, 2.14 + h, z - 0.14, 0.02]], 5, dark, HIDE);
    const H = R.part('head', [0, 2.2, 0.14]);
    rock(H, 0, 2.34, 0.18, 0.22, 0.22, 0.21, stone, 14);
    H.box(0.4, 0.1, 0.17, [0, 2.4, 0.33], dark, HIDE, [0.28, 0, 0], 0.85);
    H.box(0.3, 0.09, 0.14, [0, 2.17, 0.31], dark, HIDE, [-0.15, 0, 0], 1.2);
    H.box(0.3, 0.085, 0.02, [0, 2.3, 0.372], 0x120b06, HIDE);
    for (const s of [-1, 1]) { H.box(0.075, 0.036, 0.022, [s * 0.078, 2.305, 0.386], ember, GLOW(2.8), [0, 0, s * 0.2]); H.tube([[s * 0.17, 2.42, 0.18, 0.07], [s * 0.33, 2.56, 0.1, 0.045], [s * 0.36, 2.74, 0.12, 0.004]], 5, light, HIDE); }
    for (const s of [-1, 1]) {
      const A = R.part('arms', [s * 0.74, 1.95, 0]);
      rock(A, s * 0.82, 2.03, 0, 0.34, 0.31, 0.33, light, 21 + s);
      rock(A, s * 0.94, 1.6, 0, 0.19, 0.34, 0.2, dark, 31 + s);
      rock(A, s * 1.02, 1.1, 0.08, 0.27, 0.38, 0.27, stone, 41 + s);
      rock(A, s * 1.04, 0.66, 0.14, 0.27, 0.24, 0.29, light, 51 + s);
      for (let i = -1; i <= 1; i++) A.box(0.1, 0.19, 0.14, [s * 1.04 + i * 0.12, 0.47, 0.28], dark, HIDE, [-0.3, 0, i * 0.08], 1.1);
      A.lump([s * 0.82, 2.32, -0.02], 0.2, 0.06, 0.19, moss, FUR, 0.45, 61 + s);
      A.box(0.02, 0.26, 0.022, [s * 1.07, 1.12, 0.34], ember, GLOW(1.5), [0, 0, s * 0.4]);
    }
    for (const s of [-1, 1]) {
      const L = R.part('legs', [s * 0.28, 1.02, 0]);
      rock(L, s * 0.3, 0.82, 0, 0.21, 0.3, 0.23, dark, 71 + s);
      rock(L, s * 0.34, 0.4, 0.05, 0.24, 0.3, 0.25, stone, 81 + s);
      L.box(0.42, 0.2, 0.52, [s * 0.36, 0.1, 0.1], dark, HIDE, [0, s * 0.18, 0], 0.72, 0.68);
      L.lump([s * 0.36, 0.55, 0.24], 0.13, 0.1, 0.07, light, HIDE, 0.2, 5);
    }
    const C = R.part('core', [0, 1.62, 0.29]);
    C.lump([0, 1.62, 0.3], 0.12, 0.15, 0.08, ember, GLOW(3), 0.18, 7, 1);
  },
};

/* Where each borrowed shape's skull is, for the crown: [height, depth, half width]. */
const SKULL = { wraith: [1.86, -0.05, 0.16], duskbear: [1.34, 0.68, 0.2], weavespider: [0.63, 0.43, 0.15], wyvern: [2.13, 0.86, 0.13] };

/* A quest boss is one of the shapes above made larger, stained its own colour, and crowned with what
   marks it out: horns, a ring of iron thorns, or (for the Rot-Mother) egg sacs grown into its back (models/bosses.js).
   Bosses with a body of their own are in boss-figures.js. */
function bossSpecies(look) {
  const base = species(look.base), tint = [(look.tint >> 16 & 255) / 255, (look.tint >> 8 & 255) / 255, (look.tint & 255) / 255];
  const bones = base.bones.map((b) => {
    const geo = b.geo.clone(), col = geo.attributes.color;
    // What glows keeps its own light; only stone, hide and bone take the stain.
    for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * (0.35 + tint[0] * 1.3), col.getY(i) * (0.35 + tint[1] * 1.3), col.getZ(i) * (0.35 + tint[2] * 1.3));
    return { ...b, geo };
  });
  if (look.sacs) {
    // egg sacs grown out of the abdomen, half sunk in it
    const i = Math.max(bones.findIndex((b) => [].concat(b.role).includes('torso')), 0), R = rig(), P = R.part('kit', bones[i].at);
    for (const [x, y, z, r] of look.sacs) { P.lump([x, y, z], r, r * 0.85, r, 0x8a9a52, WET, 0.16, r * 130); P.lump([x, y + r * 0.45, z], r * 0.42, r * 0.34, r * 0.42, 0x9ab83a, GLOW(0.7), 0.2, r * 70); }
    bones.push({ role: 'kit', at: bones[i].at, parent: i, ghost: false, geo: P.build() });
  }
  if (look.crown) {
    // The crown sits on top of the head, wherever this shape carries it, and nods with it.
    const role = (b) => [].concat(b.role);
    const head = Math.max(bones.findIndex((b) => role(b).includes('head')), 0), at = bones[head].at;
    const [y, z, r] = SKULL[look.base], top = [0, y, z];
    const R = rig(), P = R.part('crown', at);
    // An iron band round the skull holds whatever stands on it.
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2;
      P.tube([[Math.cos(a) * r, y, z + Math.sin(a) * r, 0.035], [Math.cos(b) * r, y, z + Math.sin(b) * r, 0.035]], 4, 0x4a4038, HIDE);
    }
    if (look.crown === 'thorns') for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, x = top[0] + Math.cos(a) * r, z = top[2] + Math.sin(a) * r, tall = i % 2 ? 0.2 : 0.36;
      P.tube([[x, top[1], z, 0.045], [top[0] + Math.cos(a) * r * 1.3, top[1] + tall, top[2] + Math.sin(a) * r * 1.3, 0.004]], 4, 0x6a5c4e, HIDE);
    }
    if (look.crown === 'horns') for (const s of [-1, 1]) P.tube([[top[0] + s * r, top[1], top[2], 0.085], [top[0] + s * (r + 0.2), top[1] + 0.14, top[2] - 0.08, 0.055], [top[0] + s * (r + 0.24), top[1] + 0.46, top[2] + 0.08, 0.004]], 5, 0x8a7a60, HIDE);
    bones.push({ role: 'crown', at, parent: head, ghost: false, geo: P.build() });
  }
  return { ...base, bones, scale: (base.scale ?? 1) * look.scale };
}

Object.assign(SPECIES, SANCTUM_SPECIES);
Object.assign(SPECIES, wardenSpecies({ eyes, teeth, coat, legs4, limb, paw, claws }));
Object.assign(SPECIES, beastSpecies({ eyes, teeth, coat, legs4, limb, paw, claws, hoof }));
Object.assign(SPECIES, palehytheSpecies({ eyes, teeth, legs4, limb, claws }));
// The great ones are the same beasts grown, or not yet grown.
for (const [kind, of, scale] of [['gloomdrake_hatchling', 'gloomdrake', 0.55], ['pebblecross_wraith', 'wraith', 1.5], ['deepwild_gloomdrake', 'gloomdrake', 1.45], ['void_ravager', 'void_beast', 1.5]]) SPECIES[kind] = (R) => ({ ...SPECIES[of](R), scale });

const built = new Map();
function species(kind) {
  let sp = built.get(kind);
  if (!sp) {
    const own = BOSS_BODIES[kind] || SPECIES[kind];
    if (!own) sp = bossSpecies(BOSS_LOOK[kind]);
    else {
      const R = rig(), meta = own(R) || {};
      sp = { ...meta, ...(BOSS_LOOK[kind] ? { scale: BOSS_LOOK[kind].scale } : {}), bones: R.bones.map(({ P, ...b }) => ({ ...b, geo: P.build() })) };
    }
    built.set(kind, sp);
  }
  return sp;
}

/**
 * A new creature of a kind: a THREE.Group plus its animation hooks. Geometry and materials are shared by every
 * creature of the kind, so there is nothing to free when one is removed from the scene.
 */
export function creature(kind, solid, ghost) {
  if (kind === 'cellar_rat') { const r = creature('courtyard_rat', solid, ghost); r.g.scale.multiplyScalar(1.25); return r; }
  const sp = species(kind), g = new THREE.Group(), r = { g };
  if (sp.float) r.float = sp.float;
  if (sp.scale) g.scale.setScalar(sp.scale);
  const made = sp.bones.map((b) => {
    const m = new THREE.Mesh(b.geo, b.ghost ? ghost : solid), p = b.parent !== undefined ? sp.bones[b.parent].at : [0, 0, 0];
    m.position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]);
    m.castShadow = !b.ghost; m.receiveShadow = true;
    if (LISTS[b.role]) (r[b.role] ||= []).push(m); else r[b.role] = m;
    return m;
  });
  sp.bones.forEach((b, i) => (b.parent !== undefined ? made[b.parent] : g).add(made[i]));
  return r;
}
