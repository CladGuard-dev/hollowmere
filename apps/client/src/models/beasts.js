// The tameable herds, the little lights that follow a player, and the saddles. Built with the creature kit, so
// each moving part costs one draw call and the walk cycle in game.js moves them like any other beast.
import { pack, modelMat, FUR, HIDE, HORN, WET, SKIN, CLOTH, PLATE, GLOW } from './kit.js';

/** Where the saddle sits on each mount: the height of its back, how far along, and half its width there. */
export const SADDLE = {
  moor_mule: { y: 1.08, z: -0.04, w: 0.25 },
  fernwick_stag: { y: 1.16, z: -0.02, w: 0.21 },
  bog_strider: { y: 1.14, z: -0.05, w: 0.24 },
  cinder_hound: { y: 0.98, z: 0.0, w: 0.24, hook: true },
  gloomdrake_hatchling: { y: 0.86, z: 0.02, w: 0.22, hook: true },
};

export function beastSpecies({ eyes, teeth, coat, legs4, limb, paw, claws, hoof }) {
  const BLACK = 0x0e0c0b, HORNCOL = 0x8d7c5c;
  return {
    moor_mule(R) {
      const hide = 0x4a3d33, dark = 0x2a221d, pale = 0x7a6a58, T = R.part('torso', [0, 0.84, 0]);
      T.tube([[0, 0.86, -0.56, 0.1], [0, 0.88, -0.42, 0.24, 0.24], [0, 0.82, -0.08, 0.25, 0.25], [0, 0.85, 0.24, 0.23, 0.26], [0, 0.88, 0.44, 0.13, 0.15]], 9, coat(9, hide, pale, dark), FUR);
      const H = R.part('head', [0, 1.0, 0.42]);
      H.tube([[0, 0.9, 0.36, 0.13, 0.17], [0, 1.14, 0.56, 0.09, 0.11], [0, 1.3, 0.66, 0.085, 0.09]], 8, coat(8, hide, pale, dark), FUR);
      H.tube([[0, 1.32, 0.62, 0.095, 0.1], [0, 1.24, 0.82, 0.07, 0.072], [0, 1.14, 0.96, 0.062, 0.06]], 8, coat(8, hide, pale, hide), FUR);
      H.lump([0, 1.13, 0.97], 0.058, 0.05, 0.045, pale, SKIN);
      for (const s of [-1, 1]) H.tube([[s * 0.06, 1.39, 0.62, 0.035, 0.022], [s * 0.11, 1.56, 0.56, 0.05, 0.016], [s * 0.15, 1.72, 0.52, 0.004]], 5, dark, FUR);
      eyes(H, 0.078, 1.3, 0.72, 0.016, 0x2a1a10, 0.4);
      for (let i = 0; i < 9; i++) H.spike([0, 1.04 + i * 0.043, 0.38 + i * 0.03], [0, 1.2 + i * 0.038, 0.32 + i * 0.03], 0.035, BLACK, FUR);
      legs4(R, [[0.17, 0.72, 0.3, 0.09], [0.17, 0.42, 0.31, 0.05], [0.17, 0.1, 0.3, 0.038]], [[0.17, 0.76, -0.38, 0.12], [0.18, 0.44, -0.46, 0.055], [0.18, 0.1, -0.4, 0.038]], (P, j) => { limb(P, j, hide, dark); hoof(P, j[2][0], j[2][2], 0.055); });
      const Ta = R.part('tail', [0, 0.92, -0.54]);
      Ta.tube([[0, 0.92, -0.53, 0.035], [0, 0.66, -0.68, 0.025]], 5, hide, FUR);
      Ta.tube([[0, 0.66, -0.68, 0.035], [0, 0.46, -0.72, 0.075], [0, 0.28, -0.72, 0.004]], 6, BLACK, FUR);
    },

    ashen_fox(R) {
      const fur = 0x5a504a, back = 0x35302d, pale = 0x9c948a, ember = 0x8a3a1c, T = R.part('torso', [0, 0.36, 0]);
      T.tube([[0, 0.37, -0.28, 0.06], [0, 0.38, -0.18, 0.12, 0.12], [0, 0.36, 0.05, 0.11, 0.11], [0, 0.38, 0.2, 0.12, 0.13], [0, 0.42, 0.28, 0.07]], 8, coat(8, fur, pale, back), FUR);
      const H = R.part('head', [0, 0.45, 0.26]);
      H.tube([[0, 0.42, 0.24, 0.08], [0, 0.52, 0.34, 0.095, 0.082], [0, 0.49, 0.44, 0.052, 0.045], [0, 0.47, 0.56, 0.014]], 8, coat(8, fur, pale, back), FUR);
      H.lump([0, 0.47, 0.56], 0.018, 0.016, 0.018, BLACK, WET);
      for (const s of [-1, 1]) H.tube([[s * 0.055, 0.58, 0.32, 0.045, 0.02], [s * 0.09, 0.72, 0.29, 0.004]], 4, ember, FUR);
      eyes(H, 0.044, 0.53, 0.42, 0.014, 0xd87a20, 1.8);
      legs4(R, [[0.085, 0.3, 0.16, 0.045], [0.09, 0.16, 0.15, 0.026], [0.09, 0.03, 0.18, 0.022]], [[0.085, 0.32, -0.18, 0.062], [0.095, 0.18, -0.12, 0.03], [0.095, 0.03, -0.2, 0.022]], (P, j) => { limb(P, j, fur, back); paw(P, j[2][0], j[2][2], 0.05, 0.035, 0.08, BLACK); });
      const Ta = R.part('tail', [0, 0.4, -0.26]);
      Ta.tube([[0, 0.4, -0.25, 0.04], [0, 0.42, -0.42, 0.095], [0, 0.48, -0.6, 0.085], [0, 0.55, -0.74, 0.004]], 7, (i) => (i > 1 ? ember : fur), FUR);
    },

    glow_moth(R) {
      const husk = 0x2b2620, dust = 0x6c6a58, light = 0xb8e8a0, B = R.part('body', [0, 0.9, 0]);
      B.tube([[0, 0.9, -0.2, 0.012], [0, 0.89, -0.11, 0.055], [0, 0.9, 0.02, 0.06], [0, 0.92, 0.12, 0.04], [0, 0.93, 0.16, 0.012]], 7, (i) => (i < 2 ? light : husk), FUR);
      B.lump([0, 0.88, -0.13], 0.045, 0.04, 0.06, light, GLOW(1.5));
      eyes(B, 0.028, 0.94, 0.15, 0.012, 0xd8ffc0, 2);
      for (const s of [-1, 1]) {
        B.tube([[s * 0.02, 0.96, 0.14, 0.006], [s * 0.09, 1.07, 0.24, 0.003]], 3, dust, CLOTH);
        const W = R.part('wings', [s * 0.04, 0.93, 0]);
        W.tri([s * 0.04, 0.93, 0.08], [s * 0.38, 1.02, 0.14], [s * 0.3, 0.95, -0.04], dust, CLOTH);
        W.tri([s * 0.04, 0.93, 0.08], [s * 0.3, 0.95, -0.04], [s * 0.04, 0.92, -0.05], husk, CLOTH);
        W.tri([s * 0.04, 0.92, -0.03], [s * 0.26, 0.91, -0.18], [s * 0.08, 0.89, -0.2], dust, CLOTH);
        W.lump([s * 0.24, 0.975, 0.06], 0.03, 0.006, 0.03, light, GLOW(1));
      }
      return { float: 1 };
    },

    fernwick_stag(R) {
      const fur = 0x54392a, back = 0x35241a, pale = 0x8a755e, moss = 0x3c4a28, T = R.part('torso', [0, 0.95, 0]);
      T.tube([[0, 0.97, -0.5, 0.09], [0, 0.98, -0.36, 0.2, 0.2], [0, 0.92, -0.06, 0.19, 0.2], [0, 0.95, 0.22, 0.21, 0.26], [0, 1.0, 0.4, 0.11, 0.13]], 9, coat(9, fur, pale, back), FUR);
      for (let i = 0; i < 7; i++) T.lump([(i % 3 - 1) * 0.09, 1.16 - (i % 2) * 0.03, 0.3 - i * 0.09], 0.07, 0.025, 0.07, moss, CLOTH, 0.4, i);
      const H = R.part('head', [0, 1.1, 0.38]);
      H.tube([[0, 1.0, 0.34, 0.11, 0.14], [0, 1.3, 0.52, 0.075, 0.09], [0, 1.48, 0.58, 0.07]], 8, coat(8, fur, pale, back), FUR);
      H.tube([[0, 1.5, 0.55, 0.08], [0, 1.45, 0.7, 0.058, 0.06], [0, 1.39, 0.83, 0.038, 0.036]], 8, coat(8, fur, pale, fur), FUR);
      H.lump([0, 1.39, 0.84], 0.033, 0.028, 0.026, BLACK, WET);
      eyes(H, 0.062, 1.5, 0.63, 0.014, 0xc8b060, 1.2);
      for (const s of [-1, 1]) {
        H.tube([[s * 0.06, 1.55, 0.54, 0.028, 0.015], [s * 0.14, 1.6, 0.48, 0.004]], 4, fur, FUR);
        H.tube([[s * 0.045, 1.57, 0.57, 0.034], [s * 0.17, 1.82, 0.47, 0.026], [s * 0.34, 1.96, 0.46, 0.018], [s * 0.42, 2.12, 0.52, 0.004]], 5, HORNCOL, HORN);
        for (const [a, b] of [[[0.11, 1.7, 0.52], [0.1, 1.82, 0.72]], [[0.22, 1.87, 0.46], [0.18, 2.08, 0.4]], [[0.34, 1.96, 0.46], [0.5, 2.0, 0.34]]]) H.tube([[s * a[0], a[1], a[2], 0.02], [s * b[0], b[1], b[2], 0.003]], 4, HORNCOL, HORN);
      }
      legs4(R, [[0.13, 0.82, 0.26, 0.08], [0.14, 0.46, 0.27, 0.035], [0.14, 0.1, 0.27, 0.027]], [[0.13, 0.86, -0.34, 0.11], [0.15, 0.5, -0.44, 0.042], [0.15, 0.1, -0.36, 0.027]], (P, j) => { limb(P, j, fur, back); hoof(P, j[2][0], j[2][2], 0.042); });
      const Ta = R.part('tail', [0, 1.02, -0.48]);
      Ta.tube([[0, 1.03, -0.47, 0.05], [0, 0.96, -0.6, 0.045], [0, 0.88, -0.63, 0.004]], 6, pale, FUR);
    },

    bog_strider(R) {
      const skin = 0x2f3a2e, back = 0x1d251d, belly = 0x6e6a4c, wart = 0x4c5238, T = R.part('torso', [0, 0.95, 0]);
      T.tube([[0, 0.93, -0.5, 0.07], [0, 0.96, -0.32, 0.22, 0.19], [0, 0.94, 0.02, 0.25, 0.21], [0, 0.98, 0.28, 0.19, 0.18], [0, 1.02, 0.42, 0.1]], 9, coat(9, skin, belly, back), WET);
      for (let i = 0; i < 16; i++) T.lump([((i * 0.618) % 1 - 0.5) * 0.34, 1.13 - (i % 3) * 0.02, 0.26 - i * 0.045], 0.028 + (i % 3) * 0.008, 0.022, 0.03, wart, WET, 0.3, i);
      const H = R.part('head', [0, 1.04, 0.4]);
      H.tube([[0, 1.0, 0.36, 0.1], [0, 1.22, 0.56, 0.07], [0, 1.34, 0.66, 0.08]], 7, coat(7, skin, belly, back), WET);
      H.tube([[0, 1.36, 0.62, 0.11, 0.08], [0, 1.32, 0.82, 0.085, 0.05], [0, 1.28, 0.98, 0.04, 0.022]], 8, coat(8, skin, belly, back), WET);
      for (const s of [-1, 1]) { H.lump([s * 0.085, 1.43, 0.66], 0.042, 0.042, 0.042, wart, WET); H.spike([s * 0.05, 1.44, 0.58], [s * 0.15, 1.62, 0.38], 0.025, belly, HORN); }
      eyes(H, 0.1, 1.445, 0.69, 0.019, 0xb8d040, 1.8);
      teeth(H, 5, 0.06, 1.3, 0.76, 0.95, 0.032);
      // long wading legs that splay at the foot, so the mud bears them
      legs4(R, [[0.2, 0.86, 0.26, 0.085], [0.3, 0.56, 0.36, 0.048], [0.28, 0.06, 0.3, 0.032]], [[0.2, 0.86, -0.28, 0.105], [0.32, 0.6, -0.46, 0.052], [0.29, 0.06, -0.34, 0.032]], (P, j) => {
        limb(P, j, skin, back);
        for (const a of [-0.75, 0, 0.75]) P.tube([[j[2][0], 0.05, j[2][2], 0.028], [j[2][0] + Math.sin(a) * 0.19, 0.012, j[2][2] + Math.cos(a) * 0.19, 0.008]], 4, back, WET);
      });
      const Ta = R.part('tail', [0, 0.93, -0.48]);
      Ta.tube([[0, 0.93, -0.47, 0.065], [0, 0.76, -0.72, 0.042], [0, 0.6, -0.96, 0.004]], 6, coat(6, skin, belly, back), WET);
    },

    cinder_hound(R) {
      const hide = 0x1c1715, ash = 0x3a322e, ember = 0xff5a14, T = R.part('torso', [0, 0.78, 0]);
      T.tube([[0, 0.8, -0.48, 0.1], [0, 0.8, -0.34, 0.17, 0.17], [0, 0.75, -0.1, 0.14, 0.15], [0, 0.78, 0.18, 0.24, 0.27], [0, 0.84, 0.38, 0.19, 0.2], [0, 0.88, 0.48, 0.1]], 9, coat(9, hide, ash, hide), FUR);
      for (let i = 0; i < 9; i++) { // cracks in the hide that still burn
        const s = i % 2 ? 1 : -1, z = 0.32 - i * 0.085, y = 0.68 + (i % 3) * 0.08;
        T.tube([[s * 0.215, y, z, 0.006], [s * 0.225, y + 0.07, z - 0.04, 0.011], [s * 0.2, y + 0.13, z - 0.02, 0.003]], 3, ember, GLOW(1.7));
      }
      for (let i = 0; i < 8; i++) T.spike([0, 0.99 - Math.max(0, i - 3) * 0.02, 0.36 - i * 0.1], [0, 1.12 - i * 0.012, 0.28 - i * 0.1], 0.035, ash, HORN);
      const H = R.part('head', [0, 0.94, 0.46]);
      H.tube([[0, 0.86, 0.42, 0.14, 0.16], [0, 1.0, 0.58, 0.11, 0.12]], 8, hide, FUR);
      H.tube([[0, 1.04, 0.54, 0.12], [0, 1.02, 0.68, 0.11, 0.095], [0, 0.98, 0.82, 0.07, 0.06], [0, 0.97, 0.9, 0.045, 0.038]], 8, coat(8, hide, ash, hide), FUR);
      for (const s of [-1, 1]) H.tube([[s * 0.08, 1.12, 0.6, 0.045, 0.028], [s * 0.15, 1.24, 0.46, 0.03], [s * 0.14, 1.3, 0.28, 0.003]], 5, ash, HORN);
      eyes(H, 0.06, 1.06, 0.74, 0.022, 0xff7a1a, 3);
      teeth(H, 4, 0.045, 0.945, 0.76, 0.89, 0.035);
      const J = R.part('jaw', [0, 0.95, 0.64], H.index);
      J.tube([[0, 0.93, 0.62, 0.075, 0.035], [0, 0.88, 0.78, 0.05, 0.024], [0, 0.87, 0.86, 0.03, 0.016]], 6, ash, FUR);
      J.lump([0, 0.93, 0.74], 0.035, 0.014, 0.07, ember, GLOW(1.4));
      legs4(R, [[0.18, 0.7, 0.28, 0.12], [0.2, 0.44, 0.24, 0.065], [0.2, 0.15, 0.33, 0.045], [0.2, 0.05, 0.35, 0.045]], [[0.15, 0.74, -0.32, 0.13], [0.18, 0.47, -0.22, 0.062], [0.18, 0.23, -0.44, 0.04], [0.18, 0.05, -0.39, 0.04]], (P, j) => {
        limb(P, j, hide, ash); paw(P, j[3][0], j[3][2] - 0.01, 0.12, 0.07, 0.16, hide); claws(P, j[3][0], 0.015, j[3][2] + 0.1, 3, 0.034, 0.055, 0x6a4a3a);
      });
      const Ta = R.part('tail', [0, 0.82, -0.46]);
      Ta.tube([[0, 0.82, -0.45, 0.055], [0, 0.9, -0.66, 0.045], [0, 1.04, -0.8, 0.03]], 6, hide, FUR);
      Ta.tube([[0, 1.04, -0.8, 0.045], [0, 1.16, -0.86, 0.065], [0, 1.3, -0.9, 0.003]], 6, ember, GLOW(1.5));
    },

    // Relic companions: each a small shade of the Sanctum keeper it fell from.
    relic_solari(R) { // a little hooded sun-keeper inside a ring of rays
      const gold = 0xc4942c, bone = 0xd8d0bc, fire = 0xffa428;
      const B = R.part('torso', [0, 0.95, 0]);
      B.tube([[0, 0.58, -0.03, 0.008], [0, 0.72, -0.01, 0.07], [0, 0.9, 0, 0.12, 0.09], [0, 1.02, 0, 0.14, 0.09], [0, 1.08, 0, 0.05]], 8, (i) => (i < 1 ? gold : bone), CLOTH);
      B.lump([0, 0.95, 0.095], 0.035, 0.045, 0.02, fire, GLOW(2.4), 0.05, 2, 1);
      for (const s of [-1, 1]) B.tube([[s * 0.13, 1.02, 0, 0.035], [s * 0.19, 0.9, 0.05, 0.028], [s * 0.15, 0.84, 0.11, 0.014]], 5, gold, PLATE);
      B.lump([0, 1.16, 0], 0.075, 0.085, 0.075, gold, PLATE, 0.03, 4, 1);
      for (const s of [-1, 1]) B.box(0.026, 0.014, 0.012, [s * 0.028, 1.165, 0.074], 0xfff0b0, GLOW(3));
      const C = R.part('core', [0, 1.16, -0.07]);
      for (let i = 0; i < 12; i++) {
        const t = i / 12 * Math.PI * 2, t2 = (i + 1) / 12 * Math.PI * 2, far = i % 2 ? 0.25 : 0.35;
        C.tube([[Math.cos(t) * 0.14, 1.16 + Math.sin(t) * 0.14, -0.07, 0.014], [Math.cos(t2) * 0.14, 1.16 + Math.sin(t2) * 0.14, -0.07, 0.014]], 4, gold, GLOW(1.1));
        C.spike([Math.cos(t) * 0.15, 1.16 + Math.sin(t) * 0.15, -0.07], [Math.cos(t) * far, 1.16 + Math.sin(t) * far, -0.08], 0.026, i % 2 ? gold : fire, GLOW(i % 2 ? 1.2 : 1.9));
      }
      const O = R.part('orbit', [0, 0.82, 0]);
      for (let i = 0; i < 3; i++) { const t = i / 3 * Math.PI * 2; O.lump([Math.cos(t) * 0.25, 0.8, Math.sin(t) * 0.25], 0.022, 0.032, 0.022, fire, GLOW(2.2), 0.3, i + 1); }
      return { float: 1, scale: 1.15 };
    },
    relic_umbral(R) { // a horned shade trailing rags, two violet crescents circling it
      const black = 0x17121f, iron = 0x3a3048, violet = 0xa050ff;
      const B = R.part('torso', [0, 0.95, 0]);
      B.tube([[0, 0.84, 0, 0.08], [0, 0.98, 0, 0.13, 0.09], [0, 1.07, 0, 0.11, 0.08], [0, 1.1, 0, 0.04]], 8, black, CLOTH);
      for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2; B.spike([Math.cos(t) * 0.075, 0.88, Math.sin(t) * 0.06], [Math.cos(t) * 0.14, 0.62 - (i % 3) * 0.06, Math.sin(t) * 0.1 - 0.04], 0.045, i % 2 ? black : iron, CLOTH); }
      B.lump([0, 0.97, 0.095], 0.032, 0.032, 0.02, violet, GLOW(2.8), 0.05, 1, 1);
      B.lump([0, 1.18, 0], 0.08, 0.085, 0.08, black, CLOTH, 0.06, 5, 1);
      for (const s of [-1, 1]) {
        B.box(0.03, 0.013, 0.012, [s * 0.03, 1.19, 0.08], violet, GLOW(3.4), [0, 0, s * 0.35]);
        B.tube([[s * 0.06, 1.23, 0, 0.032], [s * 0.18, 1.3, -0.02, 0.022], [s * 0.2, 1.43, -0.01, 0.012], [s * 0.14, 1.52, 0.03, 0.002]], 5, 0x6a5a80, HORN);
        B.spike([s * 0.12, 1.06, 0], [s * 0.24, 1.18, -0.05], 0.045, iron);
      }
      const O = R.part('orbit', [0, 0.95, 0]);
      for (const s of [-1, 1]) {
        const arc = [];
        for (let i = 0; i <= 6; i++) { const t = -1.2 + i / 6 * 2.4; arc.push([s * (0.2 + Math.cos(t) * 0.14), 0.95 + Math.sin(t) * 0.17, 0]); }
        for (let i = 0; i < 6; i++) O.tube([[...arc[i], 0.004 + Math.sin(i / 6 * Math.PI) * 0.022], [...arc[i + 1], 0.004 + Math.sin((i + 1) / 6 * Math.PI) * 0.022]], 4, violet, GLOW(2));
      }
      return { float: 1, scale: 1.15 };
    },
    relic_tempest(R) { // a storm eaglet, white wings beating, sparks about it
      const white = 0xd6d8dc, grey = 0x8a94a4, blue = 0x23406c, gold = 0xc89a38, spark = 0x8adcff;
      const B = R.part('torso', [0, 0.95, 0]);
      B.tube([[0, 0.9, -0.18, 0.02], [0, 0.93, -0.08, 0.085], [0, 0.97, 0.05, 0.1], [0, 1.03, 0.13, 0.065]], 8, blue, CLOTH);
      B.lump([0, 0.95, 0.11], 0.04, 0.055, 0.03, spark, GLOW(2.2), 0.05, 1, 1);
      B.lump([0, 1.1, 0.15], 0.07, 0.072, 0.078, white, CLOTH, 0.08, 6, 1);
      B.tube([[0, 1.1, 0.2, 0.035, 0.032], [0, 1.09, 0.27, 0.022], [0, 1.05, 0.3, 0.005]], 5, gold, HORN);
      for (const s of [-1, 1]) {
        B.box(0.022, 0.018, 0.012, [s * 0.047, 1.125, 0.212], spark, GLOW(3.2), [0, s * 0.6, 0]);
        B.spike([s * 0.03, 1.15, 0.12], [s * 0.08, 1.23, -0.02], 0.02, white, CLOTH);
        B.spike([s * 0.04, 0.9, 0.04], [s * 0.05, 0.79, 0.08], 0.016, gold, HORN);
      }
      for (let i = -2; i <= 2; i++) B.spike([i * 0.022, 0.92, -0.14], [i * 0.075, 0.84, -0.33], 0.032, i % 2 ? grey : white, CLOTH);
      for (const s of [-1, 1]) {
        const W = R.part('wings', [s * 0.07, 1.0, 0]);
        W.tube([[s * 0.07, 1.0, 0, 0.032], [s * 0.22, 1.12, -0.02, 0.022], [s * 0.42, 1.14, -0.03, 0.008]], 5, white, CLOTH);
        for (let i = 0; i < 6; i++) {
          const k = i / 5, x = s * (0.1 + k * 0.31), y = 1.02 + Math.min(1, k * 1.8) * 0.11;
          W.spike([x, y, -0.01 - k * 0.02], [x + s * k * 0.14, y - 0.2 - Math.sin(k * 2.4) * 0.07, -0.05 - k * 0.03], 0.038, i > 3 ? spark : i % 2 ? grey : white, i > 3 ? GLOW(1.3) : CLOTH);
        }
      }
      const O = R.part('orbit', [0, 0.95, 0]);
      for (let i = 0; i < 3; i++) {
        const t = i / 3 * Math.PI * 2, x = Math.cos(t) * 0.33, z = Math.sin(t) * 0.33, y = 0.8 + i * 0.07;
        O.tube([[x, y + 0.08, z, 0.004], [x + 0.035, y + 0.02, z, 0.011], [x - 0.01, y - 0.01, z, 0.011], [x + 0.025, y - 0.08, z, 0.002]], 3, spark, GLOW(2.6));
      }
      return { float: 1, scale: 1.15 };
    },
  };
}

/* ---------- tack ---------- */
const built = new Map();
/** A saddle for a mount of this kind, trimmed in the metal it was smithed from. Geometry is shared. */
export function saddleMesh(kind, metal = 0x8a8f94) {
  const at = SADDLE[kind];
  if (!at) return null;
  const key = `${kind}|${metal}`;
  let geo = built.get(key);
  if (!geo) {
    const { y, z, w, hook } = at, P = pack([0, 0, 0]), leather = 0x3a2416, dark = 0x22150d, cloth = 0x4a1c18, brass = 0x9a7a34;
    // the blanket, the seat, and a high pommel and cantle
    P.tube([[0, y - 0.11, z - 0.24, w * 0.98, 0.1], [0, y - 0.09, z, w * 1.06, 0.11], [0, y - 0.11, z + 0.22, w * 0.95, 0.1]], 9, cloth, CLOTH, { capA: false, capB: false });
    P.tube([[0, y - 0.02, z - 0.19, w * 0.6, 0.075], [0, y - 0.04, z, w * 0.56, 0.06], [0, y - 0.01, z + 0.17, w * 0.42, 0.065]], 8, leather, HIDE);
    P.tube([[0, y + 0.01, z + 0.15, 0.06], [0, y + 0.12, z + 0.19, 0.035], [0, y + 0.14, z + 0.2, 0.048]], 6, dark, HIDE);
    P.tube([[-w * 0.5, y + 0.01, z - 0.19, 0.03], [0, y + 0.11, z - 0.22, 0.045], [w * 0.5, y + 0.01, z - 0.19, 0.03]], 6, dark, HIDE);
    for (const s of [-1, 1]) {
      P.box(0.035, 0.25, 0.22, [s * w * 1.04, y - 0.18, z], leather, HIDE, [0, 0, s * 0.12], 0.9, 1.1);
      // stirrup on its leather, in the saddle's own metal
      P.box(0.02, 0.24, 0.035, [s * (w * 1.12), y - 0.36, z + 0.03], dark, HIDE);
      P.tube([[s * (w * 1.12), y - 0.47, z - 0.03, 0.014], [s * (w * 1.12), y - 0.55, z + 0.03, 0.014], [s * (w * 1.12), y - 0.47, z + 0.09, 0.014]], 5, metal, PLATE);
      for (let i = 0; i < 3; i++) P.lump([s * w * 1.09, y - 0.13 - i * 0.07, z + 0.1], 0.018, 0.018, 0.012, i === 1 ? brass : metal, PLATE);
      P.lump([s * w * 0.5, y + 0.02, z - 0.2], 0.028, 0.028, 0.028, metal, PLATE);
    }
    P.tube([[0, y + 0.145, z + 0.2, 0.03], [0, y + 0.17, z + 0.2, 0.012]], 6, metal, PLATE);
    if (hook) { // the brass lantern on its hook, so the rider's off-hand stays free
      const x = w * 1.25, lz = z + 0.34;
      P.tube([[w * 0.6, y, z + 0.18, 0.012], [x * 0.9, y + 0.2, lz - 0.05, 0.012], [x, y + 0.14, lz, 0.009]], 5, brass, PLATE);
      P.tube([[x, y + 0.1, lz, 0.015], [x, y + 0.06, lz, 0.055], [x, y + 0.045, lz, 0.04]], 6, brass, PLATE);
      P.tube([[x, y + 0.045, lz, 0.038], [x, y - 0.06, lz, 0.038]], 6, 0xffc060, GLOW(2.6));
      P.tube([[x, y - 0.06, lz, 0.05], [x, y - 0.085, lz, 0.035]], 6, brass, PLATE);
    }
    built.set(key, (geo = P.build()));
  }
  const m = new THREE.Mesh(geo, modelMat());
  m.castShadow = true;
  return m;
}
