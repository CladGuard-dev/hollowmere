// Pack pictures for the skill expansion (game-data/src/expansion.ts), drawn with the same kit as icon-geo.js.
// Each answer is a draw function for soup().part(), or null when the older pictures already serve.
import { bevel, faceZ } from './models/gear/forge.js';
import { dye, tone, GLOW, HIDE, CLOTH, HORN, WET } from './models/kit.js';

const BONE = 0xc4b794, FAT = 0xd8c690, IRON = 0x3c3a40, WOOD = 0x5a3a24, LEAF = 0x4a5a30;

/* [skin or crust, flesh or filling] */
const MEAT = { raw_boar: [0x7a3a34, 0xa8544a], raw_bear: [0x5a2420, 0x8c3a30], raw_drake: [0x2e4a40, 0x8a3a40], boar_roast: [0x6a3c1c, 0x9a6030], bear_steak: [0x3e2012, 0x7a4024], drake_steak: [0x223028, 0x8a5030], burnt: [0x14100e, 0x241c18] };
const meat = (key) => (P) => {
  const [skin, flesh] = MEAT[key], raw = key.startsWith('raw_');
  P.lump([0.03, -0.02, 0], 0.27, 0.19, 0.14, skin, raw ? WET : HIDE, 0.14, 4, 1);
  P.lump([0.07, 0, 0.1], 0.17, 0.12, 0.07, flesh, raw ? WET : HIDE, 0.1, 9, 1);
  P.tube([[-0.18, -0.06, 0, 0.055], [-0.34, -0.16, 0, 0.038]], 6, BONE, HORN);
  for (const s of [-1, 1]) P.lump([-0.36, -0.17 + s * 0.035, s * 0.02], 0.045, 0.045, 0.04, BONE, HORN, 0.1, s + 3);
  if (!raw && key !== 'burnt') for (let i = -1; i <= 1; i++) P.tube([[i * 0.09 - 0.02, 0.1, 0.17, 0.012], [i * 0.09 + 0.08, -0.09, 0.16, 0.012]], 4, 0x1c0e08, CLOTH);
};

/* stews in an iron pot, pies and feasts on a board */
const STEW = { poachers_stew: [0x7a4a26, 0xb89a5a], hunters_broth: [0x6a6a2c, 0xc8a04a], drowned_pottage: [0x3a5250, 0xa8b0a0] };
const dish = (key) => (P) => {
  if (STEW[key]) {
    const [broth, bits] = STEW[key];
    P.tube([[0, -0.24, 0, 0.14], [0, -0.14, 0, 0.27], [0, 0.04, 0, 0.29], [0, 0.11, 0, 0.25], [0, 0.14, 0, 0.27]], 11, IRON, HIDE, { capB: false });
    P.tube([[0, 0.1, 0, 0.245], [0, 0.101, 0, 0.001]], 11, broth, WET);
    for (const [x, z, r] of [[-0.11, 0.05, 0.06], [0.09, 0.08, 0.05], [0.04, -0.08, 0.07], [-0.04, 0.12, 0.04]]) P.lump([x, 0.11, z], r, r * 0.6, r, bits, WET, 0.2, x * 50 + 7);
    P.tube([[0.14, 0.1, 0.02, 0.022], [0.3, 0.33, 0, 0.018]], 5, WOOD, HIDE);
    return;
  }
  P.tube([[0, -0.2, 0, 0.36], [0, -0.15, 0, 0.36]], 12, WOOD, HIDE);
  if (key === 'gravediggers_pie') {
    P.tube([[0, -0.15, 0, 0.24], [0, -0.03, 0, 0.29], [0, 0.03, 0, 0.27]], 12, 0x8a5a2a, CLOTH);
    P.lump([0, 0.03, 0], 0.24, 0.09, 0.24, 0xa87030, CLOTH, 0.08, 5, 1);
    for (const x of [-0.08, 0.04]) P.tube([[x, 0.11, 0.06, 0.012], [x + 0.06, 0.12, -0.06, 0.012]], 4, 0x3a1c0c, CLOTH);
  } else {
    const main = key === 'wake_feast' ? 0x26323a : 0x5a1c14;
    P.lump([0, -0.04, 0], 0.24, 0.11, 0.15, main, WET, 0.12, 2, 1);
    const side = key === 'wake_feast' ? [0x41366a, 0xb0903a] : [0x6a1430, 0xc8481a];
    for (const [i, [x, z]] of [[-0.23, 0.14], [0.21, 0.16], [0.26, -0.08], [-0.2, -0.16]].entries()) P.lump([x, -0.1, z], 0.07, 0.06, 0.07, side[i % 2], i % 2 ? GLOW(0.4) : WET, 0.15, i * 7 + 1, 1);
    if (key === 'executioners_supper') P.tube([[-0.02, 0.04, 0.05, 0.018], [0.14, 0.3, 0.05, 0.02]], 5, 0x777c84, HORN);
  }
};

const potash = (P) => {
  P.tube([[0, -0.24, 0, 0.3], [0, -0.14, 0, 0.19], [0, 0.02, 0, 0.09], [0, 0.09, 0, 0.004]], 11, 0x9a958c, CLOTH);
  for (const [x, y, z] of [[-0.18, -0.19, 0.18], [0.2, -0.2, 0.12], [0.06, -0.05, 0.16]]) P.lump([x, y, z], 0.045, 0.035, 0.04, 0x55504a, CLOTH, 0.3, x * 90 + 9);
};
const pitch = (P) => {
  P.tube([[0, -0.26, 0, 0.19], [0, -0.04, 0, 0.23], [0, 0.14, 0, 0.19]], 9, 0x4a3020, HIDE);
  for (const y of [-0.18, 0.08]) P.tube([[0, y, 0, 0.232], [0, y + 0.035, 0, 0.235]], 9, IRON, HIDE, { capA: false, capB: false });
  P.tube([[0, 0.141, 0, 0.175], [0, 0.15, 0, 0.001]], 9, 0x120c0a, WET);
  P.lump([0.03, 0.17, 0.02], 0.08, 0.04, 0.08, 0xd86a1c, GLOW(1.6), 0.25, 6);
  P.tube([[0.15, 0.13, 0.09, 0.035], [0.17, -0.05, 0.17, 0.014]], 5, 0x1c1008, WET);
};

const HERB_SEED = { marshwort: 0x8a7a4a, yarrow: 0xd8d2b4, nettle: 0x6a3a6a, bloodroot: 0x9a2a20, nightcap: 0x4a3a8a, wightsbane: 0x8fd0c0 };
const CROP = { gravewheat: 0xb8a878, blood_beet: 0x74142c, ember_pepper: 0xc4461a, corpse_lily: 0xd8d4c4 };
/** A tied cloth pouch of seed, banded in the plant's colour. */
const seeds = (col) => (P) => {
  P.tube([[0, -0.27, 0, 0.13], [0, -0.16, 0, 0.23], [0, 0.02, 0, 0.16], [0, 0.11, 0, 0.06], [0, 0.22, 0, 0.11]], 9, 0x7a6444, CLOTH, { capB: false });
  P.tube([[0, 0.085, 0, 0.085], [0, 0.13, 0, 0.085]], 9, col, CLOTH, { capA: false, capB: false });
  P.tube([[0, -0.08, 0, 0.218], [0, -0.02, 0, 0.19]], 9, col, CLOTH, { capA: false, capB: false });
  for (let i = 0; i < 5; i++) P.lump([0.14 + (i % 3) * 0.06, -0.27, 0.12 + (i % 2) * 0.08], 0.03, 0.022, 0.026, tone(col, 0.85), HIDE, 0.1, i);
};
const crop = {
  gravewheat: (P) => {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.085;
      P.tube([[i * 0.012, -0.3, 0, 0.012], [x, 0.16, 0, 0.009]], 4, 0x8a7a50, CLOTH);
      for (let k = 0; k < 4; k++) P.lump([x * (1.05 + k * 0.05) + (k % 2 ? 0.022 : -0.022), 0.16 + k * 0.055, 0], 0.026, 0.045, 0.026, CROP.gravewheat, CLOTH, 0.15, k + i * 5 + 11);
    }
    P.tube([[0, -0.19, 0, 0.055], [0, -0.14, 0, 0.055]], 8, 0x3a1c14, CLOTH);
  },
  blood_beet: (P) => {
    P.tube([[0, -0.34, 0, 0.008], [0, -0.22, 0, 0.09], [0, -0.06, 0, 0.21], [0, 0.07, 0, 0.17], [0, 0.11, 0, 0.05]], 10, CROP.blood_beet, WET);
    for (const [x, h] of [[-0.18, 0.3], [0.02, 0.38], [0.17, 0.27]]) { P.tube([[0, 0.1, 0, 0.022], [x, h, 0, 0.01]], 5, 0x8a2838, CLOTH); P.lump([x * 1.1, h, 0], 0.08, 0.1, 0.02, LEAF, CLOTH, 0.3, x * 30 + 8); }
  },
  ember_pepper: (P) => {
    for (const [x, y, lean] of [[-0.12, 0.08, -0.14], [0.11, 0.12, 0.12]]) {
      P.tube([[x + lean, y - 0.38, 0, 0.006], [x + lean * 0.4, y - 0.22, 0, 0.065], [x, y - 0.04, 0, 0.1], [x, y + 0.04, 0, 0.05]], 8, CROP.ember_pepper, GLOW(0.35));
      P.tube([[x, y + 0.04, 0, 0.045], [x + 0.02, y + 0.16, 0, 0.014]], 5, LEAF, CLOTH);
    }
  },
  corpse_lily: (P) => {
    P.tube([[0.02, -0.32, 0, 0.024], [0, 0.02, 0, 0.022]], 6, 0x3a4a30, CLOTH);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.tube([[0, 0.02, 0, 0.03], [Math.cos(a) * 0.17, 0.12 + Math.sin(a) * 0.15, 0.04, 0.062], [Math.cos(a) * 0.33, 0.12 + Math.sin(a) * 0.29, 0, 0.004]], 5, i % 2 ? CROP.corpse_lily : 0xc0b8b0, CLOTH); }
    P.lump([0, 0.11, 0.07], 0.06, 0.06, 0.04, 0x6a1430, GLOW(0.6), 0.2, 3, 1);
  },
};

const PART = {
  wyrm_marrow: (P) => {
    P.tube([[-0.26, -0.22, 0, 0.09], [0.24, 0.2, 0, 0.085]], 8, BONE, HORN);
    for (const [x, y] of [[-0.3, -0.26], [0.28, 0.24]]) for (const s of [-1, 1]) P.lump([x + s * 0.05, y - s * 0.06, 0], 0.07, 0.07, 0.065, BONE, HORN, 0.1, x * 20 + s + 9);
    P.lump([0.24, 0.2, 0.09], 0.055, 0.055, 0.02, 0x8fd0c0, GLOW(1.4), 0.15, 4, 1);
  },
  drake_sinew: (P) => {
    for (const [r, col, w] of [[0.25, 0xa8545c, 0.035], [0.17, 0x8a3a48, 0.033], [0.09, 0xb86a68, 0.03]]) P.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r * 0.8, i * 0.004, w]; }), 6, col, WET);
    P.tube([[0.2, -0.12, 0.08, 0.03], [0.36, -0.3, 0.08, 0.008]], 5, 0xa8545c, WET);
  },
  void_plate: (P) => {
    P.lump([0, 0, 0], 0.27, 0.33, 0.09, 0x23252e, [0.45, 0.25, 0.2], 0.12, 7, 1);
    for (const y of [-0.16, 0.02, 0.19]) P.tube([[-0.2, y - 0.05, 0.07, 0.014], [0, y + 0.03, 0.11, 0.022], [0.2, y - 0.05, 0.07, 0.014]], 5, 0x2fbdbd, GLOW(1.1));
  },
};

/* ---------- the expansion's own gear: shown apart from the tiers it shares a body model with ---------- */
const TEAL = 0x2fbdbd, DARK = 0x23252e, STEELY = 0x6c727c;
const mantle = (cloth, trim) => (P) => {
  P.tube([[0, -0.36, 0, 0.3, 0.09], [0, -0.1, 0, 0.23, 0.11], [0, 0.18, 0, 0.19, 0.11], [0, 0.27, 0, 0.11, 0.08]], 9, cloth, HIDE);
  P.tube([[0, -0.37, 0, 0.305, 0.095], [0, -0.31, 0, 0.292, 0.097]], 9, trim, CLOTH, { capA: false, capB: false });
  for (const s of [-1, 1]) { P.lump([s * 0.14, 0.23, 0.08], 0.1, 0.075, 0.08, tone(cloth, 1.35), CLOTH, 0.45, s + 7); P.spike([s * 0.16, 0.28, 0.06], [s * 0.3, 0.42, 0.04], 0.03, BONE, HORN); }
  P.lump([0, 0.2, 0.12], 0.05, 0.05, 0.03, trim, GLOW(0.5), 0.1, 3, 1);
};
const grips = (hide, stud) => (P) => {
  for (const s of [-1, 1]) {
    const x = s * 0.18;
    P.tube([[x, -0.3, 0, 0.1, 0.075], [x, -0.14, 0, 0.075, 0.06], [x, 0.04, 0, 0.11, 0.065], [x, 0.14, 0, 0.1, 0.055]], 8, hide, HIDE);
    for (let i = -1; i <= 2; i++) P.tube([[x + i * 0.045 - 0.022, 0.13, 0, 0.024], [x + i * 0.052 - 0.026, 0.28 - Math.abs(i - 0.5) * 0.03, 0, 0.018]], 5, hide, HIDE);
    P.tube([[x + s * 0.08, -0.03, 0.02, 0.03], [x + s * 0.17, 0.09, 0.03, 0.02]], 5, hide, HIDE);
    P.tube([[x, -0.29, 0, 0.108, 0.083], [x, -0.22, 0, 0.096, 0.076]], 8, stud, CLOTH, { capA: false, capB: false });
    for (let i = -1; i <= 1; i++) P.lump([x + i * 0.05, 0.08, 0.07], 0.018, 0.018, 0.016, BONE, HORN, 0.05, i + 9);
  }
};
const OWN = {
  bloodstained_mantle: [mantle(0x4a4648, 0x7a1c18), [-20, 14]], gallows_mantle: [mantle(0x3a2428, 0x5a3a8a), [-20, 14]],
  flayed_mantle: [mantle(0x6a2a22, 0xc4b794), [-20, 14]], undying_mantle: [mantle(0x1c2430, TEAL), [-20, 14]],
  tracker_grips: [grips(0x55504a, 0x3a2a1c), [-10, 20]], huntsman_grips: [grips(0x5a2222, 0xab8f66), [-10, 20]], headsman_grips: [grips(0x161a24, TEAL), [-10, 20]],
  ossuary_bulwark: [(P) => {
    P.tube([[0, -0.42, 0, 0.02, 0.02], [0, -0.18, 0, 0.22, 0.06], [0, 0.3, 0, 0.27, 0.065], [0, 0.36, 0, 0.22, 0.04]], 8, DARK, [0.45, 0.25, 0.2]);
    for (const y of [-0.08, 0.06, 0.2]) for (const s of [-1, 1]) P.tube([[s * 0.03, y, 0.075, 0.022], [s * 0.19, y + 0.08, 0.06, 0.012]], 5, BONE, HORN);
    P.tube([[0, -0.22, 0.075, 0.02], [0, 0.24, 0.08, 0.025]], 5, BONE, HORN);
    P.lump([0, 0.22, 0.11], 0.09, 0.09, 0.05, BONE, HORN, 0.1, 5);
    for (const s of [-1, 1]) P.lump([s * 0.033, 0.22, 0.16], 0.02, 0.024, 0.012, TEAL, GLOW(1.4), 0, 1);
  }, [-18, 10]],
  marrowbound_grimoire: [(P) => {
    P.box(0.46, 0.56, 0.14, [0, 0, 0], 0x1e1a2c, HIDE);
    P.box(0.42, 0.52, 0.1, [0.035, 0, 0], 0xb7a67e, CLOTH);
    P.box(0.46, 0.56, 0.025, [0, 0, 0.066], 0x1e1a2c, HIDE);
    for (const y of [-0.18, 0, 0.18]) P.tube([[-0.24, y, 0.09, 0.026], [-0.12, y, 0.092, 0.018]], 6, BONE, HORN);
    P.lump([0.05, 0.02, 0.1], 0.09, 0.09, 0.03, BONE, HORN, 0.1, 8, 1);
    P.lump([0.05, 0.02, 0.135], 0.04, 0.04, 0.012, 0x8fd0c0, GLOW(1.6), 0, 2, 1);
  }, [-24, 16]],
  riftbone_longbow: [(P) => {
    P.tube([[0.12, -0.46, 0, 0.012], [-0.06, -0.3, 0, 0.026], [-0.14, -0.1, 0, 0.034], [-0.11, 0, 0, 0.04], [-0.14, 0.1, 0, 0.034], [-0.06, 0.3, 0, 0.026], [0.12, 0.46, 0, 0.012]], 7, BONE, HORN);
    P.tube([[0.11, -0.45, 0, 0.005], [0.11, 0.45, 0, 0.005]], 4, 0x8fd0c0, GLOW(1.2));
    for (const [x, y] of [[-0.09, -0.26], [-0.15, -0.12], [-0.15, 0.12], [-0.09, 0.26]]) P.spike([x, y, 0], [x - 0.1, y * 1.12, 0], 0.026, DARK, HIDE);
    P.tube([[-0.112, -0.055, 0, 0.048], [-0.112, 0.055, 0, 0.048]], 7, 0x3a1c14, CLOTH);
  }, [0, 8, -38]],
};
const haft = (P) => P.tube([[0, -0.44, 0, 0.032], [0, 0.34, 0, 0.028]], 7, 0x2a1c18, HIDE);
const rift = (P, y) => P.lump([0, y, 0.05], 0.045, 0.045, 0.025, TEAL, GLOW(1.8), 0.1, 4, 1);
OWN.riftsteel_axe = [(P) => {
  haft(P);
  bevel(P, [[0, 0.14], [0.14, 0.12], [0.27, -0.02], [0.33, 0.22], [0.27, 0.46], [0.14, 0.34], [0, 0.33]], faceZ(0, 0, 0), 0.05, { face: DARK, edge: TEAL });
  bevel(P, [[0, 0.2], [-0.13, 0.235], [0, 0.29]], faceZ(0, 0, 0), 0.045, { face: DARK, edge: STEELY });
  rift(P, 0.235);
}, [-14, 8, -40]];
OWN.riftsteel_pickaxe = [(P) => { haft(P); P.tube([[-0.38, 0.12, 0, 0.004], [-0.2, 0.27, 0, 0.035], [0, 0.32, 0, 0.055], [0.2, 0.27, 0, 0.035], [0.38, 0.12, 0, 0.004]], 6, STEELY, [0.45, 0.25, 0.2]); for (const s of [-1, 1]) P.tube([[s * 0.2, 0.29, 0.02, 0.012], [s * 0.37, 0.13, 0, 0.006]], 4, TEAL, GLOW(1.2)); rift(P, 0.32); }, [-14, 8, -40]];
OWN.riftsteel_harpoon = [(P) => { haft(P); P.tube([[0, 0.3, 0, 0.045], [0, 0.56, 0, 0.004]], 6, STEELY, [0.45, 0.25, 0.2]); for (const s of [-1, 1]) P.tube([[s * 0.02, 0.3, 0, 0.026], [s * 0.13, 0.4, 0, 0.02], [s * 0.11, 0.52, 0, 0.003]], 5, DARK, HIDE); rift(P, 0.3); P.tube([[0, 0.4, 0.035, 0.01], [0, 0.53, 0.012, 0.005]], 4, TEAL, GLOW(1.3)); }, [-14, 8, -40]];

/* the high gathering grounds' goods */
const gallowsLogs = (P) => {
  for (const [y, z] of [[-0.14, 0.04], [0.14, -0.02]]) {
    P.tube([[-0.34, y - 0.06, z, 0.12], [0.34, y + 0.06, z, 0.11]], 8, 0x2a1e1a, HIDE);
    P.lump([0.35, y + 0.063, z], 0.035, 0.085, 0.085, 0x8a4a34, HIDE, 0.1, 7);
  }
  P.tube([[-0.05, -0.29, 0.1, 0.02], [0.02, 0.28, 0.1, 0.02]], 5, 0x8a7a5a, HIDE);
};
const marrowOre = (P) => {
  P.lump([0, -0.08, 0], 0.34, 0.24, 0.24, 0x4a3e38, HIDE, 0.28, 21);
  P.lump([-0.08, 0.12, 0.06], 0.17, 0.22, 0.14, 0xbdb29a, HIDE, 0.2, 22);
  P.lump([0.18, 0.05, 0.1], 0.12, 0.14, 0.1, 0xa89c84, HIDE, 0.2, 23);
  for (const [x, y] of [[-0.18, -0.1], [0.08, -0.15], [0.22, -0.03]]) P.lump([x, y, 0.22], 0.045, 0.035, 0.03, 0x9a2a22, HIDE, 0.3, x * 90);
};
const lanternFish = (cooked) => (P) => {
  const back = cooked ? 0x6e3c1e : 0x2e3e3a, belly = cooked ? 0xb07a38 : 0x8a9a88;
  P.lump([0, 0.02, 0], 0.3, 0.17, 0.11, back, HIDE, 0.08, 31);
  P.lump([-0.03, -0.07, 0.03], 0.22, 0.09, 0.1, belly, HIDE, 0.08, 32);
  P.tube([[0.26, 0.02, 0, 0.05], [0.4, 0.02, 0, 0.02]], 6, back, HIDE);
  for (const s of [-1, 1]) P.tube([[0.38, 0.02, 0, 0.035], [0.5, 0.02 + s * 0.16, 0, 0.004]], 4, back, HIDE);
  for (let k = 0; k < 4; k++) P.tube([[-0.28 + k * 0.05, -0.04, 0.09, 0.016], [-0.27 + k * 0.05, 0.02, 0.1, 0.002]], 4, 0xe8e0c8, HIDE);
  P.lump([-0.17, 0.08, 0.1], 0.035, 0.035, 0.02, 0x14100c, HIDE, 0, 33);
  if (!cooked) { P.tube([[-0.14, 0.16, 0, 0.012], [-0.28, 0.33, 0, 0.008], [-0.4, 0.24, 0, 0.008]], 4, back, HIDE); P.lump([-0.4, 0.2, 0.02], 0.05, 0.05, 0.05, 0xf0b040, GLOW(2.2), 0.05, 34); }
};

/* ---------- Palehythe's goods ---------- */
const STEELISH = [0.45, 0.25, 0.2];
const lumpOf = (col, surf, seed, bits, bitCol) => (P) => {
  P.lump([0, -0.04, 0], 0.3, 0.2, 0.22, col, surf, 0.3, seed);
  for (let i = 0; i < bits; i++) P.lump([((i * 7) % 9 - 4) * 0.055, ((i * 5) % 5 - 2) * 0.05, 0.2], 0.05, 0.04, 0.03, bitCol, surf, 0.3, seed + i + 1);
};
const palefin = (cooked) => (P) => {
  const back = cooked ? 0x7a4a26 : 0x9aa4a0, belly = cooked ? 0xc08a48 : 0xd0d4c8;
  P.tube([[-0.36, 0, 0, 0.004], [-0.22, 0.02, 0, 0.11, 0.07], [0.08, 0.02, 0, 0.13, 0.08], [0.3, 0.01, 0, 0.035]], 8, back, HIDE);
  P.lump([-0.04, -0.07, 0.03], 0.22, 0.06, 0.07, belly, HIDE, 0.06, 3);
  for (const s of [-1, 1]) P.tube([[0.27, 0.01, 0, 0.03], [0.46, s * 0.15, 0, 0.004]], 4, back, HIDE);
  P.tube([[-0.08, 0.1, 0, 0.035], [0.06, 0.24, 0, 0.004]], 4, back, HIDE);
  P.lump([-0.22, 0.05, 0.08], 0.032, 0.032, 0.018, cooked ? 0x2a1c10 : 0x3a1410, HIDE, 0, 4);
};
Object.assign(OWN, {
  corpse_wax: [lumpOf(0xc4b488, [0.3, 0.2, 0.1], 61, 4, 0x8a7a58), [-14, 26]],
  grave_iron: [(P) => { for (const [a, b, r] of [[[-0.34, -0.24], [0.26, 0.2], 0.05], [[-0.2, 0.24], [0.3, -0.22], 0.042]]) { P.tube([[...a, 0, r], [...b, 0.04, r]], 5, 0x4a3a34, HIDE); P.lump([b[0], b[1], 0.04], 0.09, 0.09, 0.06, 0x5a3424, HIDE, 0.3, r * 900); } P.tube([[-0.04, -0.3, 0.09, 0.03], [0.12, -0.12, 0.11, 0.03], [0.04, -0.02, 0.1, 0.03]], 5, 0x3a3a40, STEELISH); }, [-10, 20]],
  grey_thread: [(P) => { for (let i = 0; i < 4; i++) { const r = 0.3 - i * 0.05; P.tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r * 0.62 + i * 0.012, i * 0.04, 0.03]; }), 5, i % 2 ? 0x9a988e : 0x6e6c66, CLOTH); } P.tube([[0.24, -0.1, 0.14, 0.022], [0.3, -0.34, 0.14, 0.014]], 4, 0x9a988e, CLOTH); }, [-12, 24]],
  pumice_stone: [lumpOf(0x8e8a82, HIDE, 71, 9, 0x4e4a46), [-18, 24]],
  shade_gall: [(P) => { P.lump([0, -0.05, 0], 0.22, 0.26, 0.19, 0x2a2430, [0.3, 0.3, 0.1], 0.14, 81); P.lump([-0.07, 0.02, 0.17], 0.07, 0.09, 0.04, 0x9ac8c0, GLOW(1.2), 0.2, 82); P.tube([[0, 0.2, 0, 0.05], [0.09, 0.35, 0, 0.008]], 5, 0x4a3a50, HIDE); }, [-14, 18]],
  bone_chalk: [(P) => { for (const [x, y, h, lean] of [[-0.16, -0.28, 0.5, -0.06], [0.04, -0.28, 0.64, 0.04], [0.2, -0.28, 0.38, 0.1]]) P.tube([[x, y, 0, 0.09], [x + lean, y + h, 0, 0.055]], 5, 0xd8d0bc, CLOTH); P.lump([0, -0.27, 0.05], 0.34, 0.07, 0.18, 0x8a8478, HIDE, 0.3, 91); }, [-18, 20]],
  drownwood_logs: [(P) => { for (const [y, z] of [[-0.14, 0.05], [0.14, -0.04]]) { P.tube([[-0.34, y - 0.04, z, 0.12], [0.34, y + 0.04, z, 0.105]], 7, 0x3c4038, WET); P.lump([0.35, y + 0.043, z], 0.03, 0.08, 0.08, 0x8a9080, HIDE, 0.1, 7); } for (const x of [-0.18, 0.04, 0.2]) P.tube([[x, 0.2, 0.06, 0.016], [x + 0.03, -0.02, 0.13, 0.006]], 4, 0x4a6a4a, WET); }, [-22, 26]],
  raw_palefin: [palefin(false), [-6, 14]],
  palefin: [palefin(true), [-6, 14]],
  wick_heart: [(P) => { P.lump([0, -0.08, 0], 0.22, 0.2, 0.17, 0xc4b488, [0.3, 0.2, 0.1], 0.2, 101); P.lump([0, -0.06, 0.15], 0.09, 0.09, 0.05, 0x7a2a1c, WET, 0.2, 102); P.tube([[0, 0.1, 0, 0.02], [0.02, 0.2, 0, 0.014]], 4, 0x1a1210, CLOTH); P.tube([[0.02, 0.19, 0, 0.05], [0.02, 0.27, 0, 0.055], [0, 0.42, 0, 0.003]], 6, 0xffa030, GLOW(2.4)); }, [-12, 18]],
  bailiff_seal: [(P) => { P.tube([[0, -0.2, 0, 0.23], [0, -0.12, 0, 0.21]], 10, 0x8a7030, STEELISH); P.tube([[0, -0.12, 0, 0.09], [0, 0.16, 0, 0.055], [0, 0.24, 0, 0.1], [0, 0.34, 0, 0.04]], 8, 0x2a1a10, HIDE); P.lump([0.24, -0.24, 0.1], 0.13, 0.05, 0.11, 0x7a1410, WET, 0.3, 103); }, [-18, 30]],
  scraper_edge: [(P) => { const rim = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 + i / 8); return [Math.cos(a) * 0.38, 0.14 + Math.sin(a) * 0.34, 0]; }); for (let i = 0; i < 8; i++) { P.tri([0, 0.14, 0], rim[i], rim[i + 1], i % 2 ? 0x9aa0a8 : 0x6e747e, STEELISH); P.tube([[...rim[i], 0.022], [...rim[i + 1], 0.022]], 4, 0xd0d4da, STEELISH); } P.tube([[0, 0.14, 0, 0.04], [0, 0.34, 0, 0.035]], 6, 0x2a1a10, HIDE); }, [-10, 12]],
  scrapers_knife: [(P) => { P.tube([[-0.34, -0.34, 0, 0.055], [-0.1, -0.12, 0, 0.05]], 7, 0x2a1a10, HIDE); P.tube([[-0.1, -0.12, 0, 0.075], [-0.06, -0.08, 0, 0.07]], 7, 0x8a7030, STEELISH); P.tube([[-0.06, -0.08, 0, 0.09, 0.02], [0.14, 0.18, 0, 0.11, 0.018], [0.38, 0.26, 0, 0.06, 0.012], [0.46, 0.14, 0, 0.004]], 4, 0xaab0b8, STEELISH); }, [-10, 14]],
});

/** The draw function and camera turn for one of the expansion's goods, or null. */
export function expansionArt(key, look) {
  if (OWN[key]) return { draw: OWN[key][0], view: OWN[key][1] };
  if (look.family !== 'misc') return null;
  const { piece, material: m } = look, at = (draw, view = [-16, 22]) => ({ draw, view });
  if (piece === 'meat') return at(meat(m), [-12, 24]);
  if (piece === 'dish') return at(dish(m), [-14, 34]);
  if (piece === 'powder') return at(potash);
  if (m === 'gallows_logs') return at(gallowsLogs, [-22, 26]);
  if (m === 'marrowstone') return at(marrowOre, [-18, 24]);
  if (m === 'raw_lanternjaw' || m === 'lanternjaw') return at(lanternFish(m === 'lanternjaw'), [-6, 14]);
  if (m === 'pitch') return at(pitch, [-14, 30]);
  if (piece === 'trophy' && PART[m]) return at(PART[m]);
  if (piece === 'seed' && (HERB_SEED[m] ?? CROP[m])) return at(seeds(HERB_SEED[m] ?? CROP[m]), [-18, 24]);
  if (piece === 'produce' && crop[m]) return at(crop[m], [-16, 18]);
  return null;
}
