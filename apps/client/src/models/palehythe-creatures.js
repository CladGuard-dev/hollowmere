// The creatures of Palehythe and its three masters, built with the same rig as the rest (see creatures.js).
import { FUR, HIDE, HORN, WET, SKIN, CLOTH, PLATE, GLOW } from './kit.js';

export function palehytheSpecies({ eyes, teeth, legs4, limb, claws }) {
  const BONE = 0xb4a888, IRON = 0x3a3a40, BLACK = 0x0c0a0a, WAX = 0xc4b488, FLAME = 0xff9a28;
  const biped = (R, hip, legR, leg, boot, apart = 0.11) => {
    for (const s of [-1, 1]) {
      const L = R.part('legs', [s * apart, hip, 0]);
      L.tube([[s * apart, hip, 0, legR], [s * (apart + 0.02), hip * 0.52, 0.03, legR * 0.72], [s * (apart + 0.02), 0.09, 0, legR * 0.6]], 6, leg, CLOTH);
      L.box(0.13, 0.09, 0.21, [s * (apart + 0.02), 0.045, 0.04], boot, HIDE);
    }
  };
  /** A lit candle stub standing on a body part. */
  const candle = (P, x, y, z, h, r = 0.028) => {
    P.tube([[x, y, z, r * 1.3], [x, y + h, z, r]], 6, WAX, SKIN);
    P.spike([x, y + h, z], [x, y + h + r * 4, z], r * 0.8, FLAME, GLOW(3));
  };
  /** Ragged strips hanging from a ring. */
  const rags = (P, n, y, rx, rz, len, col) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, x = Math.cos(a) * rx, z = Math.sin(a) * rz;
      P.tri([x - 0.05, y, z], [x + 0.05, y, z], [x * 1.25, y - len * (0.6 + (i % 3) * 0.2), z * 1.25], i % 2 ? col : BLACK, CLOTH);
    }
  };

  return {
    // drowned, then dipped: swollen, coated in yellow wax, a candle stuck to one shoulder
    tallow_drowned(R) {
      const skin = 0x66705c, coat = 0x1e2a2c, T = R.part('torso', [0, 0.9, 0]);
      biped(R, 0.68, 0.095, coat, BLACK);
      T.tube([[0, 0.66, 0, 0.2, 0.16], [0, 0.92, 0.04, 0.24, 0.19], [0, 1.22, 0.08, 0.26, 0.17], [0, 1.36, 0.12, 0.12, 0.1]], 8, coat, CLOTH);
      rags(T, 11, 0.76, 0.2, 0.16, 0.36, coat);
      T.lump([-0.22, 1.3, 0.04], 0.15, 0.1, 0.14, WAX, SKIN, 0.35, 3, 1);
      for (let i = 0; i < 7; i++) T.spike([-0.3 + i * 0.045, 1.27 - (i % 3) * 0.04, 0.1], [-0.3 + i * 0.045, 1.06 - (i % 4) * 0.05, 0.16], 0.024, WAX, SKIN);
      candle(T, -0.24, 1.37, 0.02, 0.14);
      const H = R.part('head', [0, 1.42, 0.14]);
      H.lump([0, 1.5, 0.18], 0.14, 0.14, 0.13, skin, WET, 0.2, 4, 1);
      H.lump([0.02, 1.59, 0.14], 0.12, 0.07, 0.12, WAX, SKIN, 0.3, 6, 1);
      H.box(0.09, 0.05, 0.03, [0, 1.43, 0.3], BLACK, SKIN);
      eyes(H, 0.052, 1.52, 0.3, 0.018, 0xd8e0c0, 1.6);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.3, 1.24, 0.08]);
        A.tube([[s * 0.3, 1.24, 0.08, 0.09], [s * 0.38, 0.98, 0.16, 0.065], [s * 0.36, 0.76, 0.32, 0.05]], 6, (i) => (i ? skin : coat), WET);
        claws(A, s * 0.36, 0.74, 0.3, 3, 0.035, 0.07, BONE);
      }
      return { scale: 1.05 };
    },
    // a many-legged thing that wears candles on its back
    wick_crawler(R) {
      const shell = 0x2a1c18, belly = 0x5a3a2a, T = R.part('torso', [0, 0.34, 0]);
      T.tube([[0, 0.26, -0.55, 0.05], [0, 0.34, -0.34, 0.22, 0.17], [0, 0.36, 0, 0.26, 0.19], [0, 0.32, 0.3, 0.17, 0.13]], 8, shell, HORN);
      for (const [x, z, h] of [[0.02, -0.34, 0.26], [-0.12, -0.1, 0.18], [0.13, -0.02, 0.32], [-0.03, 0.14, 0.14], [0.14, -0.3, 0.12]]) candle(T, x, 0.5, z, h, 0.035);
      const H = R.part('head', [0, 0.32, 0.34]);
      H.lump([0, 0.33, 0.42], 0.14, 0.11, 0.13, belly, HORN, 0.2, 2, 1);
      for (const s of [-1, 1]) H.tube([[s * 0.06, 0.28, 0.5, 0.03], [s * 0.13, 0.22, 0.66, 0.018], [s * 0.04, 0.18, 0.74, 0.003]], 5, BONE, HORN);
      eyes(H, 0.06, 0.38, 0.53, 0.022, 0xffb030, 2.8);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const z = 0.2 - i * 0.24, L = R.part('legs', [s * 0.2, 0.32, z]);
        L.tube([[s * 0.2, 0.32, z, 0.045], [s * 0.45, 0.46, z + (1 - i) * 0.08, 0.03], [s * 0.58, 0.02, z + (1 - i) * 0.16, 0.008]], 5, shell, HORN);
      }
    },
    // a townsman in a long coat, and a smooth blank where a face should be
    blank_townsman(R) {
      const coat = 0x26242a, cuff = 0x46342a, blank = 0xaaa290, T = R.part('torso', [0, 1.05, 0]);
      biped(R, 0.8, 0.08, 0x1c1a20, BLACK);
      T.tube([[0, 0.5, 0, 0.23, 0.17], [0, 0.92, 0, 0.15, 0.11], [0, 1.3, 0, 0.23, 0.14], [0, 1.46, 0, 0.09, 0.08]], 8, coat, CLOTH);
      T.box(0.05, 0.7, 0.02, [0, 1.02, 0.14], cuff, CLOTH);
      for (let i = 0; i < 5; i++) T.lump([0, 0.8 + i * 0.13, 0.16], 0.018, 0.018, 0.012, 0x6a5a2a, PLATE, 0, i, 1);
      const H = R.part('head', [0, 1.5, 0]);
      H.lump([0, 1.6, 0.01], 0.115, 0.14, 0.115, blank, SKIN, 0.03, 1, 2);
      H.tube([[0, 1.69, 0, 0.19], [0, 1.71, 0, 0.19]], 10, BLACK, CLOTH);
      H.tube([[0, 1.7, 0, 0.11], [0, 1.86, 0, 0.09]], 10, BLACK, CLOTH);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.25, 1.33, 0]);
        A.tube([[s * 0.25, 1.33, 0, 0.065], [s * 0.3, 1.04, 0.02, 0.045], [s * 0.3, 0.8, 0.1, 0.035]], 6, coat, CLOTH);
        A.lump([s * 0.3, 0.76, 0.11], 0.04, 0.06, 0.04, blank, SKIN, 0, 1);
      }
      return { scale: 1.05 };
    },
    // a lean grey hound with a sealed writ nailed to its collar
    ledger_hound(R) {
      const hide = 0x34302e, dark = 0x17141a, T = R.part('torso', [0, 0.62, 0]);
      T.tube([[0, 0.62, -0.45, 0.09], [0, 0.64, -0.25, 0.15, 0.17], [0, 0.66, 0.05, 0.11, 0.14], [0, 0.7, 0.3, 0.18, 0.21], [0, 0.74, 0.45, 0.11]], 8, hide, FUR);
      for (let i = 0; i < 8; i++) T.spike([0, 0.8, -0.3 + i * 0.09], [0, 0.93 - (i % 2) * 0.04, -0.36 + i * 0.09], 0.028, dark, FUR);
      T.tube([[0, 0.7, 0.42, 0.13], [0, 0.76, 0.49, 0.12]], 8, 0x5a1c14, HIDE, { capA: false, capB: false });
      T.box(0.14, 0.18, 0.012, [0, 0.56, 0.52], 0xb8ac8c, CLOTH, [0.15, 0, 0.1]);
      T.lump([0.01, 0.53, 0.535], 0.028, 0.028, 0.012, 0x7a1410, WET, 0.1, 2, 1);
      const H = R.part('head', [0, 0.8, 0.48]);
      H.tube([[0, 0.8, 0.46, 0.11], [0, 0.86, 0.62, 0.1], [0, 0.8, 0.82, 0.05], [0, 0.79, 0.9, 0.025]], 7, hide, FUR);
      for (const s of [-1, 1]) H.spike([s * 0.07, 0.92, 0.58], [s * 0.12, 1.1, 0.5], 0.04, dark, FUR);
      eyes(H, 0.06, 0.885, 0.7, 0.018, 0xe04020, 2.6);
      const J = R.part('jaw', [0, 0.76, 0.58], H.index);
      J.tube([[0, 0.75, 0.56, 0.07, 0.03], [0, 0.71, 0.84, 0.03, 0.015]], 6, dark, FUR);
      teeth(H, 4, 0.038, 0.775, 0.68, 0.86, 0.04);
      legs4(R, [[0.14, 0.62, 0.3, 0.07], [0.15, 0.34, 0.27, 0.035], [0.15, 0.07, 0.31, 0.03]], [[0.13, 0.62, -0.3, 0.09], [0.16, 0.36, -0.22, 0.04], [0.15, 0.07, -0.34, 0.028]], (P, j) => { limb(P, j, hide, dark, 6); claws(P, j[2][0], 0.02, j[2][2] + 0.02, 3, 0.03, 0.06); });
      R.part('tail', [0, 0.66, -0.44]).tube([[0, 0.66, -0.44, 0.045], [0, 0.56, -0.72, 0.022], [0, 0.66, -0.94, 0.006]], 5, dark, FUR);
      return { scale: 1.1 };
    },
    // hunched at its work for a very long time: hood, apron, a curved blade in one hand and pumice in the other
    pumice_scribe(R) {
      const robe = 0x2c2620, apron = 0x6a5238, skin = 0x8a8474, T = R.part('torso', [0, 0.95, 0]);
      biped(R, 0.66, 0.075, robe, BLACK);
      T.tube([[0, 0.34, -0.04, 0.3, 0.23], [0, 0.8, 0, 0.17, 0.13], [0, 1.12, 0.12, 0.23, 0.17], [0, 1.26, 0.22, 0.11, 0.1]], 8, robe, CLOTH);
      T.box(0.3, 0.6, 0.03, [0, 0.76, 0.17], apron, HIDE, [0.14, 0, 0]);
      for (let i = 0; i < 3; i++) T.tube([[0.2, 0.86, 0.14 - i * 0.05, 0.022], [0.22, 0.62, 0.15 - i * 0.05, 0.02]], 5, 0xb8ac8c, CLOTH);
      const H = R.part('head', [0, 1.28, 0.26]);
      H.lump([0, 1.36, 0.3], 0.1, 0.11, 0.1, skin, SKIN, 0.1, 3, 1);
      H.lump([0, 1.42, 0.26], 0.15, 0.14, 0.16, robe, CLOTH, 0.14, 8, 1);
      for (const s of [-1, 1]) H.tube([[s * 0.045, 1.37, 0.39, 0.03], [s * 0.045, 1.37, 0.41, 0.03]], 7, 0x7a6a30, PLATE);
      eyes(H, 0.045, 1.37, 0.415, 0.018, 0xc8e8d8, 1.8);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.24, 1.14, 0.12]);
        A.tube([[s * 0.24, 1.14, 0.12, 0.07], [s * 0.32, 0.9, 0.22, 0.05], [s * 0.24, 0.84, 0.46, 0.03]], 6, robe, CLOTH);
        claws(A, s * 0.24, 0.82, 0.44, 4, 0.022, 0.08, skin);
        if (s > 0) A.tube([[0.24, 0.86, 0.48, 0.016], [0.22, 0.9, 0.64, 0.03, 0.008], [0.12, 0.84, 0.74, 0.004]], 4, 0x9aa0a8, PLATE);
        else A.lump([-0.24, 0.83, 0.5], 0.07, 0.055, 0.07, 0x8a867c, HORN, 0.4, 5, 1);
      }
      return { scale: 1.08 };
    },
    // the outline of a person, mostly rubbed away: torn pale cloth over nothing, lit from inside
    erased_shade(R) {
      const veil = 0x6a6872, inner = 0x2a2830, B = R.part('torso', [0, 1.0, 0]);
      B.tube([[0, 0.45, 0, 0.04], [0, 0.75, 0, 0.19, 0.13], [0, 1.15, 0.02, 0.21, 0.14], [0, 1.38, 0.02, 0.09]], 7, veil, CLOTH);
      rags(B, 13, 0.82, 0.19, 0.14, 0.62, veil);
      for (let i = 0; i < 9; i++) B.box(0.05 + (i % 3) * 0.02, 0.018, 0.008, [Math.sin(i * 2.7) * 0.34, 0.6 + (i % 5) * 0.2, Math.cos(i * 2.7) * 0.28], BONE, CLOTH, [i, i * 2, 0]);
      const H = R.part('head', [0, 1.42, 0.02]);
      H.lump([0, 1.55, 0.02], 0.13, 0.16, 0.12, inner, CLOTH, 0.3, 9, 1);
      H.lump([0, 1.54, 0.12], 0.05, 0.08, 0.02, 0xd8e8e0, GLOW(1.8), 0.4, 4, 1);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.21, 1.22, 0]);
        A.tube([[s * 0.21, 1.22, 0, 0.055], [s * 0.42, 1.02, 0.12, 0.028], [s * 0.46, 0.92, 0.36, 0.006]], 5, veil, CLOTH);
        claws(A, s * 0.46, 0.92, 0.34, 4, 0.025, 0.14, inner);
      }
      return { float: 0.22, scale: 1.1 };
    },

    /* ----- the three masters ----- */
    // a vast woman seated in her own wax, crowned with candles, two arms spread to keep her children in
    wick_mother(R) {
      const dress = 0x2a1a16, skin = 0x9a9080, T = R.part('torso', [0, 1.0, 0]);
      T.tube([[0, 0.02, 0, 0.92], [0, 0.1, 0, 0.82], [0, 0.5, 0, 0.52], [0, 0.95, 0, 0.3, 0.24], [0, 1.45, 0.04, 0.36, 0.24], [0, 1.68, 0.06, 0.15, 0.13]], 12, (i) => (i < 2 ? WAX : dress), CLOTH);
      for (let i = 0; i < 22; i++) { const a = i * 0.286, r = 0.55 + (i % 3) * 0.1; T.spike([Math.cos(a) * r * 0.82, 0.55 - (i % 4) * 0.07, Math.sin(a) * r * 0.82], [Math.cos(a) * r * 1.3, 0.03, Math.sin(a) * r * 1.3], 0.075, WAX, SKIN); }
      for (let i = 0; i < 9; i++) { const a = i * 0.7; candle(T, Math.cos(a) * 0.66, 0.2 + (i % 3) * 0.08, Math.sin(a) * 0.66, 0.2 + (i % 2) * 0.14, 0.05); }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) candle(T, s * (0.3 + i * 0.09), 1.55 - i * 0.04, -0.05, 0.1 + i * 0.06, 0.035);
      const H = R.part('head', [0, 1.74, 0.08]);
      H.lump([0, 1.9, 0.1], 0.19, 0.22, 0.18, skin, SKIN, 0.08, 3, 2);
      H.lump([0, 2.02, 0.05], 0.24, 0.14, 0.22, WAX, SKIN, 0.3, 7, 1);
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; candle(H, Math.cos(a) * 0.17, 2.08, 0.05 + Math.sin(a) * 0.15, 0.16 + (i % 3) * 0.1, 0.03); }
      for (const s of [-1, 1]) H.spike([s * 0.07, 1.9, 0.27], [s * 0.075, 1.62, 0.29], 0.028, WAX, SKIN);
      H.box(0.1, 0.035, 0.03, [0, 1.82, 0.27], BLACK, SKIN);
      eyes(H, 0.07, 1.93, 0.27, 0.028, FLAME, 3);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.36, 1.5, 0.06]);
        A.tube([[s * 0.36, 1.5, 0.06, 0.13], [s * 0.78, 1.24, 0.18, 0.08], [s * 1.05, 1.02, 0.55, 0.06]], 7, (i) => (i ? skin : dress), SKIN);
        claws(A, s * 1.05, 1.02, 0.52, 4, 0.06, 0.24, WAX);
        for (let i = 0; i < 4; i++) A.spike([s * (0.55 + i * 0.13), 1.36 - i * 0.08, 0.16], [s * (0.55 + i * 0.13), 0.98 - i * 0.1, 0.18], 0.04, WAX, SKIN);
      }
      return { scale: 1.45 };
    },
    // too tall, in a black greatcoat and a tricorn, a staff of office in one hand and a handbell in the other
    bailiff_of_none(R) {
      const coat = 0x141016, facing = 0x4a1410, mask = 0x9a927e, T = R.part('torso', [0, 1.5, 0]);
      biped(R, 1.2, 0.1, 0x201a20, BLACK, 0.15);
      T.tube([[0, 0.55, -0.02, 0.5, 0.33], [0, 1.25, 0, 0.22, 0.17], [0, 1.9, 0, 0.45, 0.24], [0, 2.08, 0, 0.14, 0.12]], 10, coat, CLOTH);
      for (const s of [-1, 1]) {
        T.box(0.09, 0.8, 0.03, [s * 0.11, 1.55, 0.22], facing, CLOTH, [0.04, 0, s * 0.12]);
        T.lump([s * 0.44, 1.93, 0], 0.17, 0.09, 0.17, 0x4a4438, PLATE, 0.2, s + 4, 1);
        for (let i = 0; i < 5; i++) T.lump([s * 0.18, 1.3 + i * 0.13, 0.24], 0.028, 0.028, 0.018, 0x8a7030, PLATE, 0, i, 1);
      }
      rags(T, 17, 0.75, 0.46, 0.31, 0.55, coat);
      for (let i = 0; i < 6; i++) T.box(0.1, 0.15, 0.01, [-0.3 + i * 0.12, 1.14 - (i % 2) * 0.09, 0.22 + (i % 3) * 0.02], 0xb8ac8c, CLOTH, [0.2, 0, (i - 3) * 0.14]);
      const H = R.part('head', [0, 2.14, 0]);
      H.lump([0, 2.3, 0.02], 0.15, 0.2, 0.14, mask, SKIN, 0.02, 1, 2);
      H.box(0.19, 0.018, 0.02, [0, 2.33, 0.155], BLACK, SKIN);
      eyes(H, 0.055, 2.33, 0.165, 0.016, 0xf0d8a0, 3);
      H.tube([[0, 2.43, 0, 0.3], [0, 2.47, 0, 0.3]], 3, BLACK, CLOTH);
      H.tube([[0, 2.45, 0, 0.17], [0, 2.66, 0, 0.11]], 8, BLACK, CLOTH);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.48, 1.9, 0]);
        A.tube([[s * 0.48, 1.9, 0, 0.12], [s * 0.62, 1.42, 0.05, 0.08], [s * 0.64, 1.02, 0.22, 0.06]], 7, coat, CLOTH);
        A.lump([s * 0.64, 0.98, 0.24], 0.065, 0.08, 0.065, mask, SKIN, 0.05, 2, 1);
        if (s > 0) {
          A.tube([[0.64, 0.1, 0.26, 0.035], [0.64, 2.25, 0.26, 0.035]], 6, 0x2a1a10, HIDE);
          A.lump([0.64, 2.38, 0.26], 0.12, 0.16, 0.12, 0x8a7030, PLATE, 0.12, 6, 1);
          A.spike([0.64, 2.5, 0.26], [0.64, 2.8, 0.26], 0.05, IRON, PLATE);
        } else {
          A.tube([[-0.64, 0.95, 0.26, 0.03], [-0.64, 0.8, 0.26, 0.03]], 6, 0x2a1a10, HIDE);
          A.tube([[-0.64, 0.8, 0.26, 0.05], [-0.64, 0.64, 0.26, 0.11], [-0.64, 0.54, 0.26, 0.17]], 10, 0x8a7030, PLATE);
        }
      }
      return { scale: 1.3 };
    },
    // gaunt and very tall, bent under his own stretching frame, a half-moon scraping blade in each long hand
    the_scraper(R) {
      const flesh = 0x6e665c, pale = 0x948a78, apron = 0x34160f, skins = 0x9c8c6c, page = 0xb4a888, wood = 0x241810, steel = 0x8a9098, T = R.part('torso', [0, 1.5, 0]);
      biped(R, 1.2, 0.085, 0x17110e, BLACK, 0.2);
      T.tube([[0, 1.1, -0.04, 0.2, 0.15], [0, 1.45, -0.02, 0.11, 0.1], [0, 1.95, 0.14, 0.42, 0.27], [0, 2.18, 0.28, 0.14, 0.12]], 9, flesh, SKIN);
      // ribs and the knuckled spine of someone who has not stood up in years
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) T.tube([[0, 1.64 + i * 0.11, 0.2 + i * 0.025, 0.025], [s * (0.22 + i * 0.045), 1.6 + i * 0.11, 0.24 + i * 0.02, 0.02], [s * (0.3 + i * 0.04), 1.56 + i * 0.11, 0.06, 0.012]], 5, pale, SKIN);
      for (let i = 0; i < 6; i++) T.spike([0, 1.4 + i * 0.14, -0.14 + i * 0.01], [0, 1.45 + i * 0.14, -0.36 + i * 0.015], 0.035, pale, SKIN);
      T.box(0.42, 1.25, 0.04, [0, 0.95, 0.2], apron, HIDE, [0.05, 0, 0]);
      for (let i = 0; i < 3; i++) T.tube([[-0.14 + i * 0.14, 1.28, 0.25, 0.016], [-0.14 + i * 0.14, 1.0, 0.27, 0.022]], 5, steel, PLATE);
      // the frame on his back, taller and wider than he is, with what he has finished stretched on it
      for (const s of [-1, 1]) T.tube([[s * 0.3, 1.2, -0.3, 0.045], [s * 1.02, 3.25, -0.55, 0.035]], 5, wood, HIDE);
      for (const [y, w, z] of [[3.1, 1.12, -0.53], [2.3, 0.9, -0.45]]) T.tube([[-w, y, z, 0.035], [w, y, z, 0.035]], 5, wood, HIDE);
      for (const [x, w, top, len, col] of [[-0.66, 0.26, 3.06, 0.95, skins], [0, 0.3, 3.06, 0.6, page], [0.64, 0.24, 3.06, 1.1, skins]]) {
        T.tri([x - w, top, -0.54], [x + w, top, -0.54], [x + w * 0.5, top - len, -0.5], col, HIDE);
        T.tri([x - w, top, -0.54], [x + w * 0.5, top - len, -0.5], [x - w * 0.8, top - len * 0.75, -0.5], col, HIDE);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x = s * (0.98 - i * 0.07), y = 3.08 - i * 0.26;
        T.box(0.17, 0.22, 0.008, [x + s * 0.08, y - 0.2 - (i % 2) * 0.06, -0.5], i % 2 ? page : 0x8c806a, CLOTH, [0, 0, s * (0.2 + i * 0.13)]);
        T.tube([[x, y, -0.52, 0.006], [x + s * 0.08, y - 0.12, -0.5, 0.006]], 3, IRON, CLOTH);
      }
      const H = R.part('head', [0, 2.16, 0.36]);
      H.lump([0, 2.3, 0.44], 0.14, 0.19, 0.14, pale, SKIN, 0.1, 4, 2);
      H.lump([0, 2.4, 0.37], 0.2, 0.17, 0.19, apron, HIDE, 0.12, 9, 1);
      for (const s of [-1, 1]) {
        H.tube([[s * 0.068, 2.33, 0.53, 0.06], [s * 0.068, 2.33, 0.62, 0.045]], 8, 0x6a5a30, PLATE);
        H.lump([s * 0.068, 2.33, 0.625], 0.032, 0.032, 0.012, 0xf8e0a8, GLOW(2.6), 0, 1, 1);
        H.lump([s * 0.09, 2.23, 0.53], 0.035, 0.06, 0.03, BLACK, SKIN, 0, 2, 1);
      }
      H.box(0.13, 0.022, 0.02, [0, 2.17, 0.57], BLACK, SKIN);
      for (let i = -2; i <= 2; i++) H.box(0.008, 0.07, 0.012, [i * 0.028, 2.17, 0.578], IRON, CLOTH, [0, 0, (i % 2) * 0.3]);
      for (const s of [-1, 1]) {
        const A = R.part('arms', [s * 0.42, 1.98, 0.14]);
        A.tube([[s * 0.42, 1.98, 0.14, 0.095], [s * 0.9, 1.56, 0.06, 0.055], [s * 0.86, 1.08, 0.5, 0.04]], 6, flesh, SKIN);
        A.lump([s * 0.9, 1.56, 0.06], 0.075, 0.075, 0.075, pale, SKIN, 0.2, 3, 1);
        claws(A, s * 0.86, 1.08, 0.5, 4, 0.03, 0.22, pale);
        // a half-moon blade on a short haft, its edge turned down
        A.tube([[s * 0.86, 1.3, 0.52, 0.035], [s * 0.86, 0.9, 0.56, 0.035]], 6, wood, HIDE);
        const hub = [s * 0.86, 0.92, 0.57], rim = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 + i / 8); return [s * 0.86 + Math.cos(a) * 0.52, 0.92 + Math.sin(a) * 0.46, 0.57]; });
        for (let i = 0; i < 8; i++) { A.tri(hub, rim[i], rim[i + 1], i % 2 ? steel : 0x767c86, PLATE); A.tube([[...rim[i], 0.022], [...rim[i + 1], 0.022]], 4, 0xd0d4da, PLATE); }
        // two thin lower hands that never stop working
        const B = R.part('arms', [s * 0.18, 1.62, 0.2]);
        B.tube([[s * 0.18, 1.62, 0.2, 0.05], [s * 0.44, 1.28, 0.44, 0.032], [s * 0.14, 1.34, 0.72, 0.022]], 5, flesh, SKIN);
        claws(B, s * 0.14, 1.34, 0.7, 4, 0.022, 0.2, pale);
      }
      return { scale: 1.3 };
    },
  };
}
