// The creatures the Warden Masters send you after, built with the same rig as the rest (see creatures.js).
import { tone, FUR, HIDE, HORN, WET, SKIN, CLOTH, GLOW } from './kit.js';

export function wardenSpecies({ eyes, teeth, coat, legs4, limb, paw, claws }) {
  const BLACK = 0x0e0c0b, CLAW = 0x2a241e, BONE = 0x9a8f76;
  /** Two-legged walkers: legs swing as 'legs', arms as 'arms'. */
  const biped = (R, hip, legR, leg, boot) => {
    for (const s of [-1, 1]) {
      const L = R.part('legs', [s * 0.11, hip, 0]);
      L.tube([[s * 0.11, hip, 0, legR], [s * 0.13, hip * 0.52, 0.03, legR * 0.72], [s * 0.13, 0.09, 0, legR * 0.6]], 6, leg, CLOTH);
      L.box(0.12, 0.09, 0.2, [s * 0.13, 0.045, 0.04], boot, HIDE);
    }
  };
  return {
    field_rat(R) {
      const fur = 0x40342a, dark = 0x241c16, pink = 0x7a4a40, T = R.part('torso', [0, 0.2, 0]);
      T.tube([[0, 0.2, -0.3, 0.05], [0, 0.22, -0.18, 0.14, 0.15], [0, 0.22, 0.04, 0.12, 0.13], [0, 0.22, 0.18, 0.09, 0.09]], 8, coat(8, fur, dark, dark), FUR);
      const H = R.part('head', [0, 0.23, 0.18]);
      H.tube([[0, 0.23, 0.15, 0.09], [0, 0.22, 0.29, 0.065, 0.06], [0, 0.19, 0.42, 0.018]], 7, fur, FUR);
      H.box(0.03, 0.028, 0.025, [0, 0.19, 0.425], pink, SKIN);
      for (const s of [-1, 1]) H.lump([s * 0.065, 0.32, 0.18], 0.04, 0.045, 0.012, pink, SKIN, 0, 1);
      eyes(H, 0.045, 0.255, 0.28, 0.012, 0xc82a14, 1.6);
      teeth(H, 1, 0.014, 0.185, 0.38, 0.39, 0.03);
      legs4(R, [[0.08, 0.17, 0.11, 0.04], [0.09, 0.08, 0.13, 0.022], [0.09, 0.03, 0.14, 0.018]], [[0.09, 0.18, -0.16, 0.055], [0.11, 0.09, -0.12, 0.028], [0.11, 0.03, -0.14, 0.018]], (P, j) => { limb(P, j, fur, pink, 5); claws(P, j[2][0], 0.008, j[2][2] + 0.01, 3, 0.016, 0.035, pink); });
      R.part('tail', [0, 0.18, -0.28]).tube([[0, 0.18, -0.28, 0.028], [0.05, 0.08, -0.45, 0.018], [-0.05, 0.02, -0.64, 0.012], [0.04, 0.012, -0.82, 0.003]], 5, pink, SKIN);
      return { scale: 1.1 };
    },
    moss_sprite(R) {
      const moss = 0x31401c, deep = 0x1c2610, wood = 0x3a2a18, B = R.part('body', [0, 0, 0]);
      B.lump([0, 0.42, 0], 0.2, 0.23, 0.18, moss, CLOTH, 0.35, 3, 2);
      B.lump([0, 0.24, 0], 0.13, 0.12, 0.12, deep, CLOTH, 0.4, 5, 1);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.14; B.spike([Math.cos(a) * r, 0.34 + (i % 4) * 0.07, Math.sin(a) * r], [Math.cos(a) * 0.28, 0.2 + (i % 4) * 0.09, Math.sin(a) * 0.27], 0.035, i % 2 ? moss : deep, CLOTH); }
      for (const s of [-1, 1]) {
        B.tube([[s * 0.07, 0.6, 0, 0.026], [s * 0.15, 0.76, -0.02, 0.016], [s * 0.13, 0.9, 0.02, 0.003]], 5, wood, HIDE);
        B.spike([s * 0.14, 0.74, -0.02], [s * 0.26, 0.82, -0.04], 0.014, wood);
        const A = R.part('arms', [s * 0.17, 0.42, 0]);
        A.tube([[s * 0.17, 0.42, 0, 0.026], [s * 0.3, 0.3, 0.06, 0.018], [s * 0.34, 0.16, 0.1, 0.004]], 5, wood, HIDE);
        B.tube([[s * 0.07, 0.2, 0, 0.03], [s * 0.1, 0.09, 0.02, 0.02], [s * 0.13, 0.005, 0.07, 0.008]], 5, wood, HIDE);
      }
      eyes(B, 0.075, 0.47, 0.17, 0.026, 0xc9e85a, 2.6);
    },
    crypt_shambler(R) {
      const skin = 0x5a5e4c, dark = 0x2e3026, rag = 0x2c261e, T = R.part('torso', [0, 0.95, 0]);
      biped(R, 0.72, 0.08, dark, BLACK);
      T.tube([[0, 0.68, -0.02, 0.15, 0.11], [0, 0.95, 0.03, 0.13, 0.1], [0, 1.2, 0.1, 0.23, 0.15], [0, 1.34, 0.13, 0.12, 0.09]], 8, (i) => (i === 0 ? rag : skin), SKIN);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) T.tube([[s * 0.02, 1.02 + i * 0.065, 0.19 + i * 0.012, 0.012], [s * 0.16, 1.0 + i * 0.065, 0.14, 0.008]], 4, BONE, HORN);
      for (let i = 0; i < 9; i++) { const x = -0.14 + i * 0.035; T.tri([x - 0.03, 0.76, 0.12], [x + 0.03, 0.76, 0.12], [x, 0.44 + (i % 3) * 0.07, 0.14], rag, CLOTH); }
      const H = R.part('head', [0, 1.4, 0.15]);
      H.lump([0, 1.49, 0.18], 0.12, 0.13, 0.12, skin, SKIN, 0.18, 2, 1);
      H.box(0.1, 0.04, 0.05, [0, 1.41, 0.27], dark, SKIN);
      teeth(H, 2, 0.035, 1.425, 0.26, 0.29, 0.028);
      eyes(H, 0.048, 1.505, 0.285, 0.018, 0x7fd8c0, 2.4);
      const J = R.part('jaw', [0, 1.4, 0.18], H.index);
      J.box(0.1, 0.035, 0.11, [0, 1.36, 0.23], dark, SKIN);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.24, 1.22, 0.1]);
        A.tube([[s * 0.24, 1.22, 0.1, 0.065], [s * 0.32, 0.95, 0.2, 0.04], [s * 0.3, 0.72, 0.36, 0.03]], 6, skin, SKIN);
        claws(A, s * 0.3, 0.7, 0.34, 3, 0.03, 0.08, BONE);
      }
      return { scale: 0.95 };
    },
    quarry_golem(R) {
      const rock = 0x55504a, dark = 0x37332f, pale = 0x6e675d, seam = 0x46c8d8, T = R.part('torso', [0, 1.0, 0]);
      for (const s of [-1, 1]) {
        const L = R.part('legs', [s * 0.24, 0.6, 0]);
        L.lump([s * 0.25, 0.42, 0], 0.17, 0.22, 0.17, dark, HORN, 0.25, 4);
        L.lump([s * 0.27, 0.13, 0.04], 0.19, 0.14, 0.23, rock, HORN, 0.2, 6);
      }
      T.lump([0, 0.78, 0], 0.27, 0.22, 0.23, dark, HORN, 0.22, 2);
      T.lump([0, 1.2, 0.02], 0.46, 0.38, 0.32, rock, HORN, 0.26, 7, 1);
      T.lump([-0.27, 1.52, -0.06], 0.2, 0.17, 0.2, pale, HORN, 0.3, 9);
      T.lump([0.3, 1.46, -0.1], 0.16, 0.14, 0.17, pale, HORN, 0.3, 11);
      for (const [x, y, z, h] of [[-0.14, 1.53, -0.2, 0.34], [0.05, 1.56, -0.22, 0.24], [0.22, 1.42, -0.25, 0.2]]) T.spike([x, y, z], [x * 1.6, y + h, z - 0.18], 0.07, seam, GLOW(1.1));
      T.box(0.05, 0.3, 0.03, [0.04, 1.18, 0.33], seam, GLOW(1.4), [0, 0, 0.4]); T.box(0.035, 0.18, 0.03, [-0.08, 1.12, 0.32], seam, GLOW(1.4), [0, 0, -0.7]);
      const H = R.part('head', [0, 1.5, 0.2]);
      H.lump([0, 1.56, 0.24], 0.16, 0.13, 0.15, dark, HORN, 0.22, 5);
      eyes(H, 0.06, 1.57, 0.385, 0.028, seam, 3);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.46, 1.34, 0]);
        A.lump([s * 0.53, 1.3, 0], 0.18, 0.17, 0.18, pale, HORN, 0.28, 8);
        A.lump([s * 0.6, 0.97, 0.05], 0.13, 0.2, 0.13, dark, HORN, 0.22, 10);
        A.lump([s * 0.64, 0.62, 0.1], 0.19, 0.21, 0.19, rock, HORN, 0.25, 12);
      }
      return { scale: 0.92 };
    },
    crag_falcon(R) {
      const back = 0x2a2a30, breast = 0x77694f, dark = 0x17171c, T = R.part('torso', [0, 1.1, 0]);
      T.tube([[0, 1.04, -0.34, 0.05], [0, 1.08, -0.18, 0.14, 0.14], [0, 1.12, 0.08, 0.16, 0.18], [0, 1.2, 0.22, 0.1, 0.11]], 9, coat(9, back, breast, back), FUR);
      for (let i = 0; i < 7; i++) T.box(0.03, 0.012, 0.012, [(i % 2 ? 0.05 : -0.04), 0.98 + (i % 3) * 0.035, 0.18 - i * 0.04], dark, FUR);
      const H = R.part('head', [0, 1.22, 0.22]);
      H.lump([0, 1.28, 0.25], 0.095, 0.095, 0.1, back, FUR, 0.1, 1, 1);
      H.tube([[0, 1.27, 0.33, 0.04], [0, 1.26, 0.4, 0.026], [0, 1.19, 0.43, 0.004]], 6, 0x9a7a28, HORN);
      for (const s of [-1, 1]) H.box(0.02, 0.07, 0.03, [s * 0.075, 1.23, 0.31], dark, FUR);
      eyes(H, 0.075, 1.295, 0.3, 0.018, 0xf0b020, 2);
      for (const s of [-1, 1]) {
        const W = R.part('wings', [s * 0.13, 1.18, 0.02]), m = (x, y, z) => [x * s, y, z];
        W.tube([[...m(0.12, 1.18, 0.1), 0.055], [...m(0.4, 1.28, 0.08), 0.035], [...m(0.66, 1.24, -0.02), 0.014]], 5, back, FUR);
        for (let i = 0; i < 8; i++) {
          const x = 0.16 + i * 0.072, y = 1.2 + Math.sin(i / 7 * Math.PI) * 0.07, z = 0.08 - i * 0.008;
          W.tri(m(x, y, z), m(x + 0.09, y, z - 0.02), m(x + 0.06 + i * 0.022, y - 0.05, -0.28 - (i > 4 ? (i - 4) * 0.035 : 0)), i % 2 ? back : dark, FUR);
        }
        const L = R.part('legs', [s * 0.07, 0.98, -0.02]);
        L.tube([[s * 0.07, 0.99, -0.02, 0.03], [s * 0.08, 0.86, 0.04, 0.014]], 5, 0x9a7a28, HIDE);
        for (let i = -1; i <= 1; i++) L.spike([s * 0.08 + i * 0.025, 0.86, 0.04], [s * 0.08 + i * 0.045, 0.79, 0.1], 0.012, CLAW);
      }
      const Ta = R.part('tail', [0, 1.05, -0.32]);
      for (let i = -2; i <= 2; i++) Ta.tri([i * 0.02 - 0.03, 1.05, -0.3], [i * 0.02 + 0.03, 1.05, -0.3], [i * 0.085, 0.99, -0.68 + Math.abs(i) * 0.04], i % 2 ? back : dark, FUR);
      return { float: 0.18, scale: 1.15 };
    },
    deepwild_poacher(R) {
      const leather = 0x3a2a1a, cloak = 0x20241a, skin = 0x8a6248, steel = 0x6e7278, T = R.part('torso', [0, 1.05, 0]);
      biped(R, 0.82, 0.085, 0x2a2620, 0x17120e);
      T.tube([[0, 0.8, 0, 0.17, 0.12], [0, 1.02, 0, 0.16, 0.11], [0, 1.3, 0, 0.24, 0.15], [0, 1.44, 0, 0.11, 0.09]], 8, leather, HIDE);
      T.box(0.34, 0.06, 0.25, [0, 0.93, 0], 0x14100c, HIDE);
      T.box(0.05, 0.62, 0.03, [0.02, 1.16, 0.15], 0x14100c, HIDE, [0, 0, 0.6]);
      for (let i = 0; i < 9; i++) { const x = -0.24 + i * 0.06; T.tri([x - 0.05, 1.42, -0.14], [x + 0.05, 1.42, -0.14], [x * 1.25, 0.5 + (i % 3) * 0.08, -0.22], i % 2 ? cloak : 0x191c14, CLOTH); }
      T.tube([[-0.12, 1.05, -0.2, 0.06], [-0.2, 1.55, -0.2, 0.06]], 6, 0x2c2014, HIDE);
      for (let i = 0; i < 4; i++) T.spike([-0.2 + i * 0.018, 1.53, -0.2 - (i % 2) * 0.03], [-0.23 + i * 0.022, 1.7, -0.2], 0.012, 0x7a2a1c, CLOTH);
      const H = R.part('head', [0, 1.5, 0]);
      H.lump([0, 1.58, 0.01], 0.11, 0.12, 0.11, skin, SKIN, 0.05, 1, 1);
      H.lump([0, 1.63, -0.02], 0.145, 0.13, 0.15, cloak, CLOTH, 0.12, 3, 1);
      H.box(0.19, 0.07, 0.05, [0, 1.535, 0.095], 0x191c14, CLOTH);
      for (const s of [-1, 1]) H.box(0.028, 0.012, 0.01, [s * 0.04, 1.595, 0.112], BLACK, SKIN);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.26, 1.33, 0]);
        A.tube([[s * 0.26, 1.33, 0, 0.07], [s * 0.33, 1.06, 0.02, 0.048], [s * 0.34, 0.84, 0.12, 0.038]], 6, (i) => (i ? leather : cloak), HIDE);
        A.lump([s * 0.34, 0.81, 0.13], 0.045, 0.05, 0.045, skin, SKIN, 0, 1);
        if (s > 0) {
          A.tube([[0.34, 0.81, 0.06, 0.022], [0.34, 0.81, 0.22, 0.022]], 5, 0x14100c, HIDE);
          A.tube([[0.34, 0.81, 0.22, 0.035, 0.012], [0.34, 0.83, 0.5, 0.032, 0.01], [0.34, 0.9, 0.68, 0.004]], 4, steel, HORN);
        }
      }
    },
    sporeling(R) {
      const stalk = 0x8a7a62, gill = 0x3a2224, cap = 0x4e1c22, wart = 0xb0a080, B = R.part('body', [0, 0, 0]);
      B.tube([[0, 0.16, 0, 0.17, 0.15], [0, 0.42, 0, 0.12], [0, 0.66, 0.02, 0.13, 0.12]], 8, stalk, SKIN);
      B.tube([[0, 0.66, 0.02, 0.36], [0, 0.72, 0.02, 0.4], [0, 0.9, 0, 0.27], [0, 1.0, 0, 0.04]], 10, (i) => (i ? cap : gill), WET);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.14 + (i % 3) * 0.07; B.lump([Math.cos(a) * r, 0.96 - r * 0.62, Math.sin(a) * r], 0.035, 0.025, 0.035, wart, SKIN, 0.2, i + 1); }
      eyes(B, 0.055, 0.5, 0.125, 0.022, 0xd8d060, 2.2);
      B.box(0.09, 0.018, 0.02, [0, 0.4, 0.125], gill, SKIN);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.12, 0.46, 0]);
        A.tube([[s * 0.12, 0.46, 0, 0.035], [s * 0.26, 0.32, 0.08, 0.022], [s * 0.28, 0.2, 0.14, 0.006]], 5, stalk, SKIN);
        const L = R.part('legs', [s * 0.09, 0.18, 0]);
        L.tube([[s * 0.09, 0.2, 0, 0.065], [s * 0.12, 0.08, 0.02, 0.045], [s * 0.13, 0.01, 0.09, 0.03]], 6, stalk, SKIN);
      }
      return { scale: 0.95 };
    },
    bog_leech(R) {
      const back = 0x1e2416, belly = 0x4a3a22, maw = 0x6a1812, T = R.part('torso', [0, 0.2, 0]);
      T.tube([[0, 0.05, -0.85, 0.02], [0, 0.11, -0.62, 0.11, 0.09], [0, 0.2, -0.3, 0.23, 0.18], [0, 0.22, 0.05, 0.2, 0.17], [0, 0.2, 0.3, 0.16, 0.14]], 9, coat(9, back, belly, back), WET);
      for (let i = 0; i < 6; i++) { const z = -0.55 + i * 0.16, y = i < 2 ? 0.2 : 0.38; T.box(0.14 + Math.min(i, 3) * 0.04, 0.015, 0.03, [0, y, z], 0x5a5a20, WET); }
      const H = R.part('head', [0, 0.22, 0.3]);
      H.tube([[0, 0.21, 0.28, 0.17, 0.15], [0, 0.3, 0.5, 0.13], [0, 0.34, 0.62, 0.15]], 9, back, WET);
      H.lump([0, 0.34, 0.62], 0.1, 0.1, 0.035, maw, WET, 0.15, 3, 1);
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, x = Math.cos(a) * 0.11, y = 0.34 + Math.sin(a) * 0.11; H.spike([x, y, 0.62], [x * 0.55, 0.34 + (y - 0.34) * 0.55, 0.72], 0.02, BONE); }
      return { scale: 1.1 };
    },
    bog_horror(R) {
      const mud = 0x2a2a18, weed = 0x34421c, rot = 0x1a180e, T = R.part('torso', [0, 1.0, 0]);
      biped(R, 0.62, 0.14, mud, rot);
      T.lump([0, 0.8, 0], 0.27, 0.24, 0.23, mud, WET, 0.3, 2, 1);
      T.lump([0, 1.22, 0.06], 0.45, 0.42, 0.33, mud, WET, 0.32, 5, 1);
      for (let i = 0; i < 16; i++) { const a = i * 2.4, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.3, y = 1.25 + (i % 4) * 0.08; T.tri([x - 0.06, y, z], [x + 0.06, y, z], [x * 1.15, y - 0.42 - (i % 3) * 0.14, z * 1.2], i % 2 ? weed : rot, CLOTH); }
      for (const [x, y, z] of [[-0.24, 1.58, -0.1], [0.28, 1.5, -0.16], [0.04, 1.62, -0.18]]) { T.tube([[x, y - 0.12, z, 0.05], [x * 1.3, y + 0.16, z - 0.06, 0.03], [x * 1.2, y + 0.38, z - 0.02, 0.004]], 5, rot, HIDE); }
      const H = R.part('head', [0, 1.45, 0.28]);
      H.lump([0, 1.5, 0.33], 0.17, 0.15, 0.15, mud, WET, 0.25, 7, 1);
      H.box(0.16, 0.05, 0.06, [0, 1.42, 0.46], rot, WET);
      teeth(H, 3, 0.035, 1.45, 0.44, 0.48, 0.05);
      eyes(H, 0.065, 1.55, 0.47, 0.026, 0xc8d830, 2.8);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.4, 1.38, 0.02]);
        A.tube([[s * 0.4, 1.38, 0.02, 0.14], [s * 0.58, 0.98, 0.1, 0.09], [s * 0.6, 0.55, 0.22, 0.13]], 7, mud, WET);
        claws(A, s * 0.6, 0.52, 0.26, 3, 0.05, 0.14, BONE);
      }
      return { scale: 1.05 };
    },
    bog_wyrm(R) {
      const scale = 0x20301e, belly = 0x6a5a34, fin = 0x4a2418, T = R.part('torso', [0, 0.5, 0]);
      const coil = [];
      for (let i = 0; i <= 14; i++) { const a = i / 14 * 7.6 + 2.2, r = 0.62 - i * 0.012; coil.push([Math.cos(a) * r, 0.14 + i * 0.014, Math.sin(a) * r - 0.1, 0.03 + Math.min(i, 8) * 0.02]); }
      T.tube(coil, 8, coat(8, scale, belly, scale), HIDE);
      const end = coil[coil.length - 1];
      const H = R.part('head', [end[0], end[1], end[2]]);
      H.tube([[end[0], end[1], end[2], 0.19], [0, 0.7, 0.04, 0.17], [0, 1.15, -0.02, 0.14], [0, 1.52, 0.14, 0.12]], 9, coat(9, scale, belly, scale), HIDE);
      H.tube([[0, 1.54, 0.08, 0.14, 0.12], [0, 1.56, 0.3, 0.18, 0.11], [0, 1.5, 0.52, 0.09, 0.06], [0, 1.47, 0.66, 0.04, 0.03]], 8, coat(8, scale, belly, scale), HIDE);
      for (let i = 0; i < 6; i++) H.spike([0, 0.7 + i * 0.17, -0.1 - (i > 3 ? 0 : 0.04)], [0, 0.86 + i * 0.17, -0.34], 0.05, fin);
      for (const s of [-1, 1]) {
        H.tri([s * 0.14, 1.66, 0.22], [s * 0.46, 1.82, -0.04], [s * 0.16, 1.42, 0.08], fin, HIDE);
        H.tube([[s * 0.09, 1.66, 0.24, 0.045], [s * 0.2, 1.86, 0.06, 0.02], [s * 0.2, 1.96, -0.1, 0.002]], 5, BONE, HORN);
      }
      eyes(H, 0.11, 1.61, 0.42, 0.028, 0xe0a020, 2.6);
      teeth(H, 4, 0.05, 1.46, 0.46, 0.64, 0.055);
      const J = R.part('jaw', [0, 1.46, 0.24], H.index);
      J.tube([[0, 1.42, 0.2, 0.11, 0.045], [0, 1.34, 0.46, 0.07, 0.035], [0, 1.34, 0.6, 0.03, 0.018]], 7, belly, HIDE);
      teeth(J, 3, 0.042, 1.37, 0.4, 0.58, 0.045, 1);
    },
  };
}
