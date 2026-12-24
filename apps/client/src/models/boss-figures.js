// The quest bosses that have a body of their own. The once-human ones are the game's own figure (figure.js),
// dressed, re-proportioned and then given what marks each out; the rest are built part by part like any
// creature. Model space: feet at y = 0, facing +z. +x is the figure's right.
import { figureParts, shoulderX, HIP_Y, HEAD_Y, KNEE, ELBOW, SHOULDER_Y, CAPE_Y } from './figure.js';
import { pack, tone, CLOTH, SKIN, HIDE, FUR, PLATE, HORN, WET, GLOW } from './kit.js';

const E = SHOULDER_Y - ELBOW, HAND = E - 0.285, IRON = 0x4a4c50, RUST = 0x6a3a22, GOLD = 0x8a7434, BONE = 0xb4a888, BLACK = 0x0e0c0b;

/** A bone added to the rig: `write` fills it, in model space, about the pivot `at`. Returns its index. */
function part(R, role, at, parent, write) {
  const P = pack(at, 0.12);
  write(P);
  R.bones.push({ role, at, parent, ghost: false, P });
  return R.bones.length - 1;
}

/**
 * The game's figure as a creature: torso and head that move as anyone's do, two arms and two legs for the
 * walk and the blow. `shape` widens or narrows a part; `dress` hangs extra pieces on the joints.
 */
function person(R, c, shape = {}, dress = {}) {
  const geo = figureParts(c), X = shoulderX(c.female);
  const wide = shape.body ?? [1, 1], limb = shape.limb ?? 1, apart = shape.apart ?? wide[0];
  geo.torso.scale(wide[0], 1, wide[1]);
  for (const k of ['shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR']) geo[k].scale(limb, 1, limb);
  for (const k of ['elL', 'elR']) geo[k].rotateX(-(shape.bend ?? 0.3));
  if (shape.head) geo.head.scale(shape.head, shape.head, shape.head);
  const put = (role, at, parent, g) => (R.bones.push({ role, at, parent, ghost: false, P: { build: () => g } }), R.bones.length - 1);
  const torso = put('torso', [0, HIP_Y, 0], undefined, geo.torso), head = put('head', [0, HEAD_Y, 0], undefined, geo.head);
  if (geo.cape) put('cape', [0, CAPE_Y, -0.14 * wide[1]], torso, geo.cape);
  const hands = [];
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
    const x = s * X * apart, sh = put('arms', [x, SHOULDER_Y, 0], undefined, geo['sh' + n]), el = put('elbow', [x, E, 0], sh, geo['el' + n]);
    hands.push({ el, x });
    const hip = put('legs', [s * 0.095 * apart, HIP_Y, 0], undefined, geo['hip' + n]);
    put('knee', [s * 0.095 * apart, HIP_Y - KNEE, 0], hip, geo['kn' + n]);
  }
  if (dress.body) part(R, 'kit', [0, HIP_Y, 0], torso, (P) => dress.body(P));
  if (dress.head) part(R, 'kit', [0, HEAD_Y, 0], head, (P) => dress.head(P));
  // what is held goes where the bent forearm has taken the hand, still pointing the way it was written
  const b = shape.bend ?? 0.3, dy = 0.285 * (1 - Math.cos(b)), dz = 0.285 * Math.sin(b);
  [dress.left, dress.right].forEach((d, i) => {
    if (!d) return;
    const bone = R.bones[part(R, 'kit', [hands[i].x, E, 0], hands[i].el, (P) => d(P, hands[i].x))], made = bone.P;
    bone.P = { build: () => made.build().translate(0, dy, dz) };
  });
}

/** Loose strands: weed, rag, sinew. */
function strands(P, n, y, r, len, col, surf, depth = 0.7) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + 0.3, x = Math.sin(a) * r, z = Math.cos(a) * r * depth, l = len * (0.55 + (i * 7 % 5) / 8);
    P.tri([x - 0.035, y, z], [x + 0.035, y, z], [x * 1.18, y - l, z * 1.25], i % 2 ? col : tone(col, 0.7), surf);
  }
}

export const BOSS_BODIES = {
  // The Widow: a tall woman in black, veiled to the knees, with the cracked mouth of the bell round her shoulders.
  bell_widow(R) {
    person(R, { female: true, tunic: 0x16141c, hair: 0x9a9aa4, hairStyle: 1, skin: 0xb8c0c8, legs: 0x0e0c12, robe: 1 }, { body: [0.9, 0.9], limb: 0.8 }, {
      body: (P) => {
        // the bell's broken lip, worn like a yoke: a gap torn out of the front
        const bronze = 0x4a3e22, green = 0x2c4034;
        P.tube([[0, 1.55, -0.02, 0.12, 0.1], [0, 1.46, -0.02, 0.23, 0.16], [0, 1.39, -0.02, 0.3, 0.21]], 12, (i, k) => (k % 3 ? bronze : green), PLATE, { capA: false, capB: false });
        for (const [x, y, z] of [[0.0, 1.3, 0.2], [0.05, 1.22, 0.19]]) P.box(0.02, 0.09, 0.014, [x, y, z], 0x6a5a34, PLATE, [0, 0, x * 8 - 0.2]);
        strands(P, 14, 0.62, 0.22, 0.7, 0x1c1a24, CLOTH);
      },
      head: (P) => {
        const veil = 0x34303e;
        const rim = [], hem = [];
        for (let i = 0; i < 9; i++) { const a = 1.0 + i / 8 * 4.28, x = Math.sin(a), z = Math.cos(a); rim.push([x * 0.15, 1.82, z * 0.15 - 0.01]); hem.push([x * 0.36, 0.92 - (i % 3) * 0.16, z * 0.3 - 0.03]); }
        for (let i = 0; i < 8; i++) { P.tri([0, 1.9, -0.02], rim[i], rim[i + 1], veil, CLOTH); P.tri(rim[i], hem[i], rim[i + 1], veil, CLOTH); P.tri(rim[i + 1], hem[i], hem[i + 1], tone(veil, 0.75), CLOTH); }
        for (const s of [-1, 1]) P.lump([s * 0.038, 1.715, 0.115], 0.016, 0.012, 0.01, 0x9fd8ff, GLOW(2.6), 0, 1, 1);
      },
      right: (P, x) => { P.tube([[x, HAND + 0.04, 0.05, 0.012], [x, HAND - 0.34, 0.08, 0.012]], 5, IRON, PLATE); P.lump([x, HAND - 0.4, 0.085], 0.07, 0.08, 0.07, 0x5a4a2c, PLATE, 0.2, 3); },
    });
    return { float: 0.18 };
  },

  // The Chancellor: gaunt and very tall in a chain of office, a ledger in one hand and a long quill-knife in the other.
  high_chancellor(R) {
    person(R, { tunic: 0x3a1c2a, hair: 0x8a8578, hairStyle: 1, skin: 0xa8a084, legs: 0x141018, robe: 1, chain: 1, tallhat: 1 }, { body: [0.78, 0.8], limb: 0.68, apart: 0.9, head: 0.96, bend: 0.5 }, {
      body: (P) => {
        P.tube([[0, 1.62, -0.12, 0.15, 0.04], [0, 1.45, -0.12, 0.27, 0.07], [0, 1.36, -0.11, 0.2, 0.05]], 10, 0x50242e, CLOTH, { capA: false, capB: false });
        for (const s of [-1, 1]) P.box(0.055, 1.0, 0.014, [s * 0.075, 0.9, 0.13], 0x6a5a30, CLOTH, [-0.04, 0, 0]);
      },
      left: (P, x) => { P.box(0.07, 0.3, 0.24, [x + 0.03, HAND, 0.12], 0x4a2018, HIDE, [0.35, 0, 0]); P.box(0.055, 0.28, 0.23, [x + 0.035, HAND, 0.135], 0xa89c7c, CLOTH, [0.35, 0, 0]); },
      right: (P, x) => { for (let i = 0; i < 4; i++) { const d = (i - 1.5) * 0.022; P.spike([x + d, HAND - 0.04, 0.04], [x + d * 2.2, HAND - 0.3, 0.14], 0.012, BONE, HORN); } P.tube([[x, HAND, 0.05, 0.01], [x, HAND + 0.05, 0.35, 0.018, 0.004], [x, HAND + 0.1, 0.5, 0.002]], 4, 0x141018, HIDE); },
    });
  },

  // Old Sallow: hooded and cloaked, stooped, a long knife in each hand and a row of them across the chest.
  guild_knife(R) {
    const blade = (P, x, s) => {
      P.tube([[x, HAND, -0.03, 0.022], [x, HAND, 0.08, 0.02]], 6, 0x2a1a10, HIDE);
      P.box(0.11, 0.02, 0.025, [x, HAND, 0.09], GOLD, PLATE);
      P.tube([[x, HAND, 0.1, 0.01, 0.038], [x + s * 0.01, HAND - 0.02, 0.36, 0.008, 0.028], [x + s * 0.03, HAND - 0.01, 0.55, 0.001]], 4, 0x9aa2aa, PLATE);
    };
    person(R, { tunic: 0x24301e, hair: 0x6a6258, beard: 0x6a6258, skin: 0xa87a5a, legs: 0x1a1612, hood: 0x1c2618, cloak: 0x1c2618, cape: 0x182014, pants: 1 }, { body: [0.96, 1], limb: 0.95, bend: 0.85 }, {
      body: (P) => {
        for (let i = 0; i < 5; i++) { const u = i / 4, x = -0.13 + u * 0.26, y = 1.38 - u * 0.3; P.box(0.022, 0.11, 0.018, [x, y, 0.15], 0x9aa2aa, PLATE, [0, 0, 0.6]); P.box(0.03, 0.04, 0.026, [x - 0.04, y + 0.06, 0.152], 0x2a1a10, HIDE, [0, 0, 0.6]); }
      },
      head: (P) => { P.box(0.17, 0.085, 0.03, [0, 1.62, 0.125], 0x141a10, CLOTH); },
      left: (P, x) => blade(P, x, -1),
      right: (P, x) => blade(P, x, 1),
    });
  },

  // The Miller: swollen with sluice water, grey-green, a millstone roped to his back and the gate wheel in his fist.
  drowned_miller(R) {
    person(R, { tunic: 0x5a6254, hair: 0x2a3a2a, beard: 0x34483a, skin: 0x7c9484, legs: 0x2a3430, apron: 0x6a6a58, rolled: 1, bareArms: 1 }, { body: [1.75, 1.9], limb: 1.55, apart: 1.45, head: 1.08, bend: 0.25 }, {
      body: (P) => {
        P.lump([0, 1.08, 0.12], 0.3, 0.24, 0.24, 0x7c9484, WET, 0.14, 5);
        for (const [x, y, z, r] of [[0.24, 1.38, 0.14, 0.08], [-0.28, 1.2, 0.1, 0.1], [0.3, 1.0, 0.04, 0.07]]) P.lump([x, y, z], r, r, r, 0x8aa492, WET, 0.2, r * 90);
        P.tube([[0, 1.28, -0.36, 0.42], [0, 1.28, -0.5, 0.42]], 14, 0x6a665c, HIDE);
        P.tube([[0, 1.28, -0.5, 0.09], [0, 1.28, -0.52, 0.09]], 8, BLACK, HIDE);
        for (const s of [-1, 1]) P.tube([[s * 0.27, 1.55, -0.3, 0.022], [s * 0.3, 1.5, 0.18, 0.022], [-s * 0.18, 1.06, 0.37, 0.022]], 5, 0x7a6a48, FUR);
        strands(P, 18, 1.02, 0.34, 0.45, 0x3a5a2e, WET, 0.9);
      },
      head: (P) => { for (let i = 0; i < 7; i++) { const x = -0.11 + i * 0.037; P.tri([x - 0.015, 1.83, 0.02], [x + 0.015, 1.83, 0.02], [x * 1.6, 1.6 - (i % 3) * 0.08, -0.08], 0x3a5a2e, WET); } },
      right: (P, x) => {
        const c = [x + 0.06, HAND - 0.02, 0.14], r = 0.27;
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283; P.tube([[c[0], c[1] + Math.sin(a) * r, c[2] + Math.cos(a) * r, 0.028], [c[0], c[1] + Math.sin(b) * r, c[2] + Math.cos(b) * r, 0.028]], 5, RUST, PLATE); }
        for (let i = 0; i < 3; i++) { const a = i / 3 * 3.1416; P.tube([[c[0], c[1] + Math.sin(a) * r, c[2] + Math.cos(a) * r, 0.018], [c[0], c[1] - Math.sin(a) * r, c[2] - Math.cos(a) * r, 0.018]], 5, IRON, PLATE); }
      },
    });
  },

  // The Regent Below: a drowned king, crowned and barnacled, in sea-dark robes with a trident.
  trench_regent(R) {
    person(R, { tunic: 0x123c44, hair: 0x6a8a80, hairStyle: 1, beard: 0x5a7a70, longBeard: 1, skin: 0x86a8a4, legs: 0x0c2428, robe: 1, cape: 0x0e2c38, chain: 1 }, { body: [1.12, 1.05], limb: 0.92 }, {
      body: (P) => {
        for (const s of [-1, 1]) { P.lump([s * 0.27, 1.45, 0], 0.13, 0.09, 0.12, 0x3a5a52, HORN, 0.35, 11 + s); for (let i = 0; i < 4; i++) P.lump([s * (0.22 + i * 0.03), 1.5 - i * 0.02, 0.05 - i * 0.04], 0.028, 0.028, 0.028, BONE, HORN, 0.3, i); }
        strands(P, 16, 0.7, 0.24, 0.55, 0x1e5a48, WET);
      },
      head: (P) => {
        P.tube([[0, 1.83, -0.006, 0.12, 0.125], [0, 1.9, -0.006, 0.128, 0.132]], 10, GOLD, PLATE, { capA: false, capB: false });
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, x = Math.sin(a) * 0.122, z = Math.cos(a) * 0.126 - 0.006; if (i !== 3) P.spike([x, 1.89, z], [x * 1.25, i % 2 ? 1.99 : 2.08, z * 1.25], 0.028, i % 2 ? GOLD : 0x6a7a44, PLATE); }
        for (const s of [-1, 1]) P.lump([s * 0.036, 1.715, 0.116], 0.015, 0.012, 0.01, 0x4affd0, GLOW(2.2), 0, 1, 1);
      },
      right: (P, x) => {
        P.tube([[x + 0.02, 0.02, 0.1, 0.024], [x + 0.02, 1.9, 0.1, 0.022]], 6, 0x3a4a44, PLATE);
        P.tube([[x - 0.14, 1.9, 0.1, 0.022], [x + 0.18, 1.9, 0.1, 0.022]], 5, GOLD, PLATE);
        for (const d of [-0.14, 0.02, 0.18]) P.spike([x + d, 1.9, 0.1], [x + d * 1.05, d === 0.02 ? 2.28 : 2.18, 0.1], 0.028, 0x8a9a8a, PLATE, 4);
      },
    });
  },

  // The Flayed Marshal: a soldier with the skin off him, in what is left of his plate, a notched greatsword in hand.
  siege_marshal(R) {
    const raw = 0x8a2e26, sinew = 0xc87a66;
    person(R, { tunic: 0x6a221c, hair: 0x3a1410, bald: 1, skin: 0x9a3a30, legs: 0x521814, bareArms: 1, pants: 1 }, { body: [1.1, 1], limb: 1.04, bend: 0.4 }, {
      body: (P) => {
        // ribs showing on the unarmoured side
        for (let i = 0; i < 4; i++) P.tube([[-0.01, 1.34 - i * 0.065, 0.14, 0.012], [-0.11, 1.33 - i * 0.07, 0.13, 0.011], [-0.19, 1.37 - i * 0.075, 0.05, 0.006]], 4, BONE, HORN);
        // half a breastplate, dented, on the other; one great pauldron; a torn red tabard
        P.tube([[0.11, 1.43, 0.085, 0.12, 0.065], [0.1, 1.24, 0.105, 0.11, 0.06], [0.08, 1.08, 0.095, 0.085, 0.045]], 7, IRON, PLATE);
        P.lump([0.3, 1.46, 0], 0.17, 0.12, 0.15, IRON, PLATE, 0.2, 4);
        for (const [a, b] of [[0.26, 0.05], [0.34, -0.06]]) P.spike([a, 1.52, b], [a + 0.08, 1.72, b], 0.03, RUST, PLATE);
        P.tube([[0, 1.02, 0, 0.19, 0.135], [0, 0.95, 0, 0.19, 0.135]], 10, 0x2a1c14, HIDE, { capA: false, capB: false });
        for (let i = 0; i < 6; i++) { const x = -0.13 + i * 0.052; P.tri([x, 0.96, 0.14], [x + 0.055, 0.96, 0.14], [x + 0.02, 0.6 - (i * 5 % 3) * 0.1, 0.17], i % 2 ? 0x5a1a16 : 0x3e100e, CLOTH); }
        for (const [x, y] of [[-0.1, 1.47], [0.02, 1.15], [-0.14, 1.1]]) P.tube([[x, y, 0.125, 0.008], [x + 0.06, y - 0.12, 0.135, 0.006]], 4, sinew, WET);
      },
      head: (P) => {
        // half a helm, caved in; bared teeth
        P.lump([0.035, 1.81, -0.02], 0.1, 0.075, 0.12, IRON, PLATE, 0.22, 9);
        P.spike([0.09, 1.84, 0], [0.22, 1.98, -0.04], 0.026, RUST, PLATE);
        for (let i = 0; i < 5; i++) P.box(0.013, 0.026, 0.008, [-0.034 + i * 0.017, 1.645, 0.112], BONE, HORN);
        for (const s of [-1, 1]) P.lump([s * 0.038, 1.715, 0.112], 0.014, 0.01, 0.01, 0xffb040, GLOW(2.2), 0, 1, 1);
      },
      right: (P, x) => {
        P.tube([[x, HAND, -0.1, 0.024], [x, HAND, 0.09, 0.022]], 6, 0x2a1a10, HIDE);
        P.box(0.24, 0.035, 0.04, [x, HAND, 0.1], RUST, PLATE);
        P.tube([[x, HAND, 0.11, 0.012, 0.07], [x, HAND + 0.2, 0.62, 0.012, 0.062], [x, HAND + 0.36, 0.95, 0.008, 0.045], [x, HAND + 0.44, 1.1, 0.001]], 4, 0x7a7e84, PLATE);
        P.lump([x, HAND + 0.22, 0.66], 0.02, 0.05, 0.07, 0x5a1a14, WET, 0.4, 7);
      },
    });
  },

  // The Vault Colossus: cut blocks bound in iron, with the vault's own round door for a chest and a chain on one fist.
  vault_colossus(R) {
    const stone = 0x7a7466, dark = 0x4a463e, iron = 0x34363a, brass = 0x9a7a34;
    const block = (P, w, h, d, at, col = stone, rot) => P.box(w, h, d, at, col, HIDE, rot);
    part(R, 'torso', [0, 1.2, 0], undefined, (P) => {
      block(P, 0.66, 0.34, 0.46, [0, 1.12, 0], dark); block(P, 1.16, 0.86, 0.66, [0, 1.72, 0]);
      for (const y of [1.34, 2.12]) block(P, 1.2, 0.09, 0.7, [0, y, 0], iron);
      P.tube([[0, 1.72, 0.31, 0.34], [0, 1.72, 0.41, 0.34]], 16, iron, PLATE); P.tube([[0, 1.72, 0.41, 0.26], [0, 1.72, 0.44, 0.26]], 16, brass, PLATE);
      for (let i = 0; i < 4; i++) { const a = i / 4 * 3.1416; P.box(0.54, 0.045, 0.045, [0, 1.72, 0.47], iron, PLATE, [0, 0, a]); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P.lump([Math.cos(a) * 0.31, 1.72 + Math.sin(a) * 0.31, 0.42], 0.028, 0.028, 0.02, brass, PLATE, 0, 1, 1); }
    });
    part(R, 'head', [0, 2.16, 0], undefined, (P) => {
      block(P, 0.42, 0.34, 0.4, [0, 2.34, 0.04], dark); block(P, 0.5, 0.1, 0.48, [0, 2.55, 0.04]);
      P.box(0.28, 0.05, 0.02, [0, 2.34, 0.25], 0xffb43c, GLOW(2.4));
    });
    for (const s of [-1, 1]) part(R, 'arms', [s * 0.72, 2.0, 0], undefined, (P) => {
      block(P, 0.36, 0.38, 0.44, [s * 0.76, 2.04, 0], dark); block(P, 0.24, 0.62, 0.28, [s * 0.82, 1.56, 0]);
      block(P, 0.3, 0.12, 0.34, [s * 0.83, 1.22, 0], iron); block(P, s > 0 ? 0.5 : 0.38, 0.46, s > 0 ? 0.52 : 0.4, [s * 0.86, 0.92, 0.04], dark);
      if (s < 0) for (let i = 0; i < 6; i++) P.box(0.05, 0.12, 0.09, [s * 1.07, 1.02 - i * 0.14, 0.08], iron, PLATE, [0, i % 2 ? 1.57 : 0, 0]);
    });
    for (const s of [-1, 1]) part(R, 'legs', [s * 0.3, 1.05, 0], undefined, (P) => {
      block(P, 0.34, 0.5, 0.38, [s * 0.32, 0.76, 0], dark); block(P, 0.42, 0.44, 0.46, [s * 0.35, 0.33, 0.02]); block(P, 0.5, 0.13, 0.58, [s * 0.36, 0.065, 0.08], iron);
    });
  },

  // The Slag Tyrant: a hunched heap of cooling furnace waste, chimneys smoking from its back, an anvil for a fist.
  slag_tyrant(R) {
    const crust = 0x241c1a, crust2 = 0x3a2a24, melt = 0xff5a10, hot = 0xffb030, iron = 0x2e3034;
    const slag = (P, x, y, z, rx, ry, rz, seed, col = crust) => P.lump([x, y, z], rx, ry, rz, col, HIDE, 0.34, seed);
    const vein = (P, pts, r = 0.035) => P.tube(pts.map(([x, y, z]) => [x, y, z, r]), 4, melt, GLOW(2.2));
    part(R, 'torso', [0, 1.0, 0], undefined, (P) => {
      slag(P, 0, 0.98, -0.05, 0.42, 0.34, 0.38, 3); slag(P, 0, 1.46, -0.02, 0.66, 0.52, 0.52, 7, crust2); slag(P, 0, 1.86, -0.24, 0.58, 0.42, 0.46, 11);
      vein(P, [[-0.34, 1.7, 0.4], [-0.1, 1.45, 0.52], [-0.2, 1.15, 0.42]]); vein(P, [[0.36, 1.62, 0.4], [0.14, 1.36, 0.52], [0.24, 1.02, 0.36]]); vein(P, [[-0.1, 1.45, 0.52], [0.14, 1.36, 0.52]], 0.028);
      P.lump([0, 1.3, 0.47], 0.17, 0.2, 0.09, hot, GLOW(2.6), 0.2, 5);
      for (const [x, h, lean] of [[-0.3, 0.72, -0.14], [0.06, 0.95, 0.02], [0.36, 0.6, 0.18]]) {
        P.tube([[x, 2.0, -0.34, 0.14], [x + lean, 2.0 + h, -0.46, 0.11]], 8, iron, PLATE, { capB: false });
        P.lump([x + lean, 2.0 + h, -0.46], 0.085, 0.04, 0.085, melt, GLOW(2.4), 0.2, 2, 1);
      }
    });
    part(R, 'head', [0, 1.78, 0.36], undefined, (P) => {
      slag(P, 0, 1.86, 0.46, 0.25, 0.2, 0.22, 17);
      for (const s of [-1, 1]) P.lump([s * 0.09, 1.9, 0.66], 0.045, 0.025, 0.03, hot, GLOW(3), 0, 1, 1);
      P.box(0.26, 0.07, 0.04, [0, 1.76, 0.65], melt, GLOW(2.4));
      for (let i = 0; i < 4; i++) P.spike([-0.09 + i * 0.06, 1.8, 0.66], [-0.09 + i * 0.06, 1.73, 0.68], 0.022, crust);
    });
    for (const s of [-1, 1]) part(R, 'arms', [s * 0.66, 1.68, 0], undefined, (P) => {
      slag(P, s * 0.74, 1.66, 0, 0.3, 0.3, 0.32, 23 + s, crust2); slag(P, s * 0.88, 1.22, 0.06, 0.2, 0.32, 0.2, 29 + s);
      vein(P, [[s * 0.82, 1.5, 0.24], [s * 0.94, 1.12, 0.24], [s * 0.9, 0.85, 0.22]]);
      if (s > 0) { P.box(0.34, 0.2, 0.66, [0.94, 0.66, 0.16], iron, PLATE); P.box(0.22, 0.2, 0.3, [0.94, 0.84, 0.1], iron, PLATE, null, 0.8, 0.8); P.spike([0.94, 0.68, 0.48], [0.94, 0.72, 0.82], 0.11, iron, PLATE, 6); }
      else { slag(P, -0.9, 0.72, 0.14, 0.28, 0.26, 0.28, 31); for (let i = 0; i < 3; i++) P.lump([-0.96 + i * 0.09, 0.42 - (i % 2) * 0.08, 0.2], 0.035, 0.09, 0.035, melt, GLOW(2.2), 0.2, i); }
    });
    for (const s of [-1, 1]) part(R, 'legs', [s * 0.3, 0.86, 0], undefined, (P) => {
      slag(P, s * 0.34, 0.6, 0, 0.23, 0.34, 0.25, 37 + s); slag(P, s * 0.4, 0.2, 0.06, 0.27, 0.22, 0.31, 41 + s, crust2);
      vein(P, [[s * 0.38, 0.78, 0.22], [s * 0.42, 0.4, 0.3]], 0.025);
    });
  },

  // Ulgrath: a mouth with a body behind it, stood upright on four crooked limbs, lit from down its own throat.
  rift_maw(R) {
    const hide = 0x3a2048, dark = 0x1a0e22, gum = 0x7a2a5a, light = 0xd050ff;
    part(R, 'torso', [0, 1.3, 0], undefined, (P) => {
      P.lump([0, 1.55, -0.34], 0.78, 0.86, 0.6, hide, HIDE, 0.22, 3);
      for (let i = 0; i < 7; i++) { const a = i / 6 * 3.1416; P.spike([Math.cos(a) * 0.62, 1.55 + Math.sin(a) * 0.72, -0.5], [Math.cos(a) * 1.05, 1.55 + Math.sin(a) * 1.15, -0.72], 0.09, dark, HIDE, 5); }
      P.lump([0, 1.62, 0.14], 0.46, 0.56, 0.16, 0x12040c, [1, 0, 0], 0.08, 5, 1);
      P.lump([0, 1.62, 0.26], 0.17, 0.24, 0.07, light, GLOW(2.6), 0.25, 9);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * 6.283, x = Math.cos(a) * 0.52, y = 1.62 + Math.sin(a) * 0.64;
        P.lump([x, y, 0.2], 0.12, 0.12, 0.1, gum, WET, 0.2, i);
        P.spike([x * 0.93, 1.62 + Math.sin(a) * 0.6, 0.28], [x * (i % 2 ? 0.45 : 0.62), 1.62 + Math.sin(a) * (i % 2 ? 0.3 : 0.4), 0.46], 0.052, BONE, HORN, 4);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) P.lump([s * (0.5 + i * 0.09), 2.2 - i * 0.14, 0.05], 0.04, 0.04, 0.035, light, GLOW(2.4), 0, 1, 1);
    });
    for (const s of [-1, 1]) for (const [z, reach] of [[0.1, 1.2], [-0.5, 1.0]]) part(R, 'legs', [s * 0.55, 1.15, z], undefined, (P) => {
      P.tube([[s * 0.55, 1.15, z, 0.17], [s * reach, 1.25, z + 0.1, 0.11], [s * (reach + 0.1), 0.45, z + 0.24, 0.075], [s * (reach + 0.04), 0.04, z + 0.3, 0.05]], 6, hide, HIDE);
      for (let i = -1; i <= 1; i++) P.spike([s * (reach + 0.04), 0.09, z + 0.3], [s * (reach + 0.04) + i * 0.14, 0.01, z + 0.56], 0.035, BONE, HORN);
    });
  },

  // The Maw of the Riftfang: a great worm reared out of broken ground, its head opening in four fanged jaws.
  riftfang_maw(R) {
    const scale = 0x6a1420, belly = 0xa86a4a, dark = 0x2a0a10, rock = 0x3a342e;
    part(R, 'torso', [0, 0, 0], undefined, (P) => {
      for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, r = 0.72 + (i % 3) * 0.1; P.lump([Math.cos(a) * r, 0.1, Math.sin(a) * r], 0.26, 0.16 + (i % 4) * 0.07, 0.24, rock, HIDE, 0.4, i + 2); }
      P.tube([[0, 0, -0.3, 0.52], [0, 0.55, -0.46, 0.44], [0, 1.1, -0.36, 0.4], [0, 1.6, -0.04, 0.35], [0, 1.96, 0.3, 0.3]], 10, (i, k) => (k === 2 || k === 1 ? belly : i % 2 ? scale : tone(scale, 0.75)), HIDE, { capB: false });
      for (const [y, z] of [[0.5, -0.9], [0.9, -0.82], [1.3, -0.62], [1.68, -0.38], [2.1, -0.02]]) P.spike([0, y, z + 0.18], [0, y + 0.22, z - 0.2], 0.09, dark, HORN, 5);
    });
    part(R, 'head', [0, 1.96, 0.3], undefined, (P) => {
      P.lump([0, 2.08, 0.42], 0.34, 0.32, 0.3, scale, HIDE, 0.18, 7);
      P.lump([0, 2.1, 0.68], 0.19, 0.19, 0.08, 0xffa030, GLOW(2.2), 0.2, 3);
      // the four jaws, open like a split pod
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        P.tube([[dx * 0.17, 2.1 + dy * 0.17, 0.56, 0.16], [dx * 0.44, 2.1 + dy * 0.44, 0.82, 0.09], [dx * 0.34, 2.1 + dy * 0.36, 1.14, 0.015]], 6, scale, HIDE);
        for (let i = 0; i < 4; i++) { const u = i / 3, x = dx * (0.17 + 0.2 * u), y = 2.1 + dy * (0.17 + 0.2 * u), z = 0.66 + 0.36 * u; P.spike([x, y, z], [x - dx * 0.13, y - dy * 0.13, z + 0.08], 0.032, BONE, HORN, 4); }
        P.lump([dx * 0.27, 2.1 + dy * 0.26, 0.52], 0.05, 0.05, 0.05, 0xffd060, GLOW(2.4), 0, 1, 1);
      }
    });
  },
};
