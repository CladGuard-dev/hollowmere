// Metal armour and shields, one design per tier (the order of tiers.js), in two builds:
//   light: open helm, mail or coat with a little plate, slim limbs, the face and trousers showing;
//   heavy: closed helm, broad shoulders, plate skirt, thick legs and big feet.
// Each function writes into the bone's geometry that figure.js hands it (`x` is the shared figure context:
// head height, body table, helpers). w = { heavy, tier }; colours come from tiers.js, not from the item dye.
import { metalOf } from './tiers.js';
import { STEEL, EDGE, DEEP, WRAP, RAG, OCT, rivet, loft, band, bevel, faceZ, faceX, faceY, ngon } from './forge.js';
import { CLOTH, HIDE, MAIL, GLOW, tone, recolour } from '../kit.js';
import { drape, capeCollar, hang } from './cape.js';

const SLIT = 0x0c0a09;
const SIDES = [-1, 1];

/** The soft colour under the plates: mail on the iron-like tiers, padding or leather on the others. */
export function under(w, part) {
  const m = metalOf(w.tier), mail = w.tier === 3 || w.tier === 5 || w.tier === 6;
  if (w.heavy) return { col: tone(m.deep, part === 'body' ? 0.9 : 1.05), surf: MAIL };
  if (part === 'leg') return { col: tone(m.under, 0.92), surf: CLOTH };
  return mail ? { col: m.under, surf: MAIL, grain: 0.3 } : { col: m.under, surf: w.tier === 1 || w.tier === 7 ? CLOTH : HIDE };
}
export const handTone = (g) => (g.heavy ? metalOf(g.tier).plate : tone(metalOf(g.tier).strap, 1.1));

/* ---------- heads ---------- */
/** Dark openings are thin plates standing just proud of the helm's face. */
const slit = (P, H, y, z, wdt, h = 0.018, tilt = 0, col = SLIT, x = 0) => P.box(wdt, h, 0.014, [x, H + y, z], col, DEEP, [tilt, 0, 0]);
const seam = (P, pts, col, r = 0.006) => P.tube(pts.map(([a, b, c]) => [a, b, c, r]), 3, col, GLOW(2.2), { capA: false, capB: false });

const HEAVY_HEAD = [null,
  (P, m, H) => { // tin: a riveted pot, never quite round, with a patch
    loft(P, [[H + 0.035, 0.122, 0.13], [H + 0.17, 0.126, 0.136], [H + 0.3, 0.134, 0.142, -0.004, 0.012]], m.plate);
    loft(P, [[H + 0.3, 0.14, 0.148, -0.004, 0.012], [H + 0.322, 0.122, 0.13, -0.004, 0.012]], m.edge, EDGE, OCT, { capA: false, capB: true });
    band(P, H + 0.182, 0.022, 0.13, 0.14, m.deep, { surf: DEEP });
    band(P, H + 0.03, 0.02, 0.124, 0.132, m.edge);
    slit(P, H, 0.155, 0.128, 0.15, 0.02, 0, SLIT);
    for (const [a, b] of [[-0.035, 0.085], [0, 0.07], [0.035, 0.085], [-0.02, 0.052], [0.02, 0.052]]) rivet(P, [a, H + b, 0.13], 0.008, SLIT, [0, 0, 1], DEEP);
    bevel(P, [[-0.05, -0.035], [0.04, -0.05], [0.055, 0.03], [-0.03, 0.045]], faceZ(0.045, H + 0.255, 0.134, 0.06), 0.008, { face: m.patch, edge: m.edge });
    for (const a of [-0.09, -0.035, 0.035, 0.09]) rivet(P, [a, H + 0.193, 0.138 - Math.abs(a) * 0.2], 0.01, m.edge);
  },
  (P, m, H) => { // bronze: domed antique helm, T-shaped opening, pointed cheeks, a fore-and-aft crest
    loft(P, [[H + 0.14, 0.126, 0.138], [H + 0.23, 0.124, 0.136], [H + 0.285, 0.098, 0.11], [H + 0.318, 0.05, 0.058], [H + 0.325, 0.006]], m.plate);
    loft(P, [[H + 0.06, 0.13, 0.138, -0.03], [H + 0.15, 0.122, 0.128, -0.012]], m.plate);
    for (const s of SIDES) bevel(P, [[s * 0.012, 0.13], [s * 0.118, 0.14], [s * 0.102, 0.045], [s * 0.034, 0.008]], (u, v, t) => [u, H + v, 0.135 - Math.abs(u) * 0.45 + t], 0.009, { face: m.plate, edge: m.edge });
    band(P, H + 0.172, 0.022, 0.13, 0.142, m.edge);
    slit(P, H, 0.155, 0.133, 0.14, 0.02);
    slit(P, H, 0.085, 0.118, 0.022, 0.12);
    bevel(P, [[0.13, 0.2], [0.17, 0.33], [0.09, 0.42], [-0.04, 0.45], [-0.15, 0.39], [-0.21, 0.27], [-0.17, 0.2], [-0.08, 0.3], [0.04, 0.305]], (u, v, t) => [t, H + v, u], 0.014, { face: m.strap, edge: m.edge, inset: 0.16, centre: [-0.02, 0.36] });
  },
  (P, m, H) => { // iron: a soldier's wide-brimmed kettle and a plain bevor, eyes in the shade between
    loft(P, [[H + 0.19, 0.122, 0.13], [H + 0.265, 0.108, 0.116], [H + 0.318, 0.064, 0.07], [H + 0.335, 0.006]], m.plate);
    loft(P, [[H + 0.176, 0.228, 0.236], [H + 0.212, 0.126, 0.134]], m.plate, STEEL, 12);
    loft(P, [[H + 0.162, 0.224, 0.232], [H + 0.178, 0.23, 0.238]], m.edge, EDGE, 12);
    band(P, H + 0.212, 0.022, 0.125, 0.133, m.deep, { surf: DEEP });
    for (const a of [-0.085, -0.03, 0.03, 0.085]) rivet(P, [a, H + 0.224, 0.13 - Math.abs(a) * 0.3], 0.008, m.edge);
    loft(P, [[H + 0.005, 0.098, 0.108, 0.02], [H + 0.085, 0.13, 0.148, 0.008], [H + 0.128, 0.122, 0.14, 0.006]], m.plate);
    loft(P, [[H + 0.128, 0.124, 0.142, 0.006], [H + 0.144, 0.12, 0.138, 0.006]], m.edge, EDGE);
    loft(P, [[H + 0.06, 0.11, 0.112, -0.02], [H + 0.21, 0.118, 0.12, -0.012]], m.deep, DEEP);
  },
  (P, m, H) => { // black steel: six hard facets and a jutting wedge of a visor, studded
    loft(P, [[H + 0.03, 0.112, 0.122], [H + 0.21, 0.14, 0.146], [H + 0.29, 0.128, 0.13], [H + 0.31, 0.07, 0.085]], m.plate, STEEL, 6, { capA: false, capB: true });
    P.tube([[0, H + 0.105, 0.09, 0.105, 0.09], [0, H + 0.085, 0.16, 0.06, 0.055], [0, H + 0.07, 0.235, 0.004]], 4, m.plate, STEEL, { capA: false });
    P.tube([[0, H + 0.19, 0.11, 0.012], [0, H + 0.11, 0.19, 0.012], [0, H + 0.07, 0.24, 0.006]], 4, m.edge, EDGE);
    for (const s of SIDES) P.box(0.072, 0.018, 0.014, [s * 0.046, H + 0.172, 0.13], SLIT, DEEP, [0, s * 0.35, s * 0.18]);
    for (const s of SIDES) P.box(0.098, 0.028, 0.03, [s * 0.052, H + 0.205, 0.13], m.edge, EDGE, [0, s * 0.35, s * 0.18]);
    for (const s of SIDES) for (const [a, b, c] of [[0.122, 0.25, 0.062], [0.128, 0.15, 0.062], [0.11, 0.075, 0.066]]) rivet(P, [s * a, H + b, c], 0.014, m.accent, [s, 0, 0.6]);
    bevel(P, [[0.11, 0.29], [0.02, 0.37], [-0.14, 0.34], [-0.13, 0.27]], (u, v, t) => [t, H + v, u], 0.012, { face: m.plate, edge: m.edge });
    loft(P, [[H - 0.01, 0.135, 0.135, -0.03], [H + 0.07, 0.116, 0.12, -0.012]], m.patch, STEEL, 6);
  },
  (P, m, H) => { // cobalt: a smooth fluted armet, rounded visor, discs at the temples
    loft(P, [[H + 0.02, 0.104, 0.114], [H + 0.09, 0.12, 0.134], [H + 0.18, 0.128, 0.14], [H + 0.265, 0.112, 0.122], [H + 0.32, 0.066, 0.076], [H + 0.342, 0.006]], m.plate, STEEL, 12);
    P.tube([[0, H + 0.035, 0.085, 0.05, 0.03], [0, H + 0.105, 0.128, 0.102, 0.05], [0, H + 0.152, 0.118, 0.112, 0.042]], 8, m.plate, STEEL, { capB: false });
    band(P, H + 0.188, 0.02, 0.133, 0.146, m.accent);
    slit(P, H, 0.168, 0.137, 0.16, 0.018);
    for (const x of [-0.048, -0.016, 0.016, 0.048]) P.box(0.012, 0.055, 0.012, [x, H + 0.09, 0.176 - Math.abs(x) * 0.35], SLIT, DEEP, [-0.18, 0, 0]);
    for (const [x, hi] of [[0, 0.04], [-0.052, 0.022], [0.052, 0.022]]) P.tube([[x, H + 0.21, 0.132, 0.006, 0.012], [x, H + 0.29, 0.095, 0.009, hi], [x * 0.9, H + 0.34 - Math.abs(x) * 0.5, 0.0, 0.009, hi], [x, H + 0.27, -0.115, 0.004]], 4, m.edge, EDGE);
    for (const s of SIDES) bevel(P, ngon(8, 0.052), faceX(s * 0.134, H + 0.13, 0.01, s), 0.01, { face: m.accent, edge: m.edge, dome: 0.008 });
    loft(P, [[H - 0.005, 0.138, 0.14, -0.02], [H + 0.06, 0.11, 0.116, -0.006]], m.patch, STEEL, 12);
  },
  (P, m, H) => { // gold-plate: tall ceremonial helm, a calm mask and a crown of blades
    loft(P, [[H + 0.035, 0.11, 0.118], [H + 0.2, 0.128, 0.136]], m.patch, STEEL);
    loft(P, [[H + 0.2, 0.13, 0.138], [H + 0.29, 0.108, 0.116], [H + 0.37, 0.052, 0.058], [H + 0.45, 0.02], [H + 0.49, 0.005]], m.plate);
    bevel(P, [[-0.09, 0.175], [0.09, 0.175], [0.075, 0.09], [0, 0.012], [-0.075, 0.09]], (u, v, t) => [u, H + v, 0.145 - Math.abs(u) * 0.5 + t], 0.01, { face: m.plate, edge: m.edge, inset: 0.18, dome: 0.008 });
    for (const s of SIDES) P.box(0.052, 0.012, 0.014, [s * 0.038, H + 0.146, 0.142], SLIT, DEEP, [0, s * 0.45, s * 0.14]);
    P.box(0.012, 0.075, 0.016, [0, H + 0.105, 0.158], m.edge, EDGE);
    slit(P, H, 0.058, 0.142, 0.036, 0.008);
    band(P, H + 0.19, 0.028, 0.136, 0.146, m.accent);
    for (let i = -2; i <= 2; i++) { const a = i * 0.62, hi = i ? (Math.abs(i) === 1 ? 0.09 : 0.065) : 0.13; bevel(P, [[-0.03, 0], [0.03, 0], [0.012, hi * 0.6], [0, hi], [-0.012, hi * 0.6]], (u, v, t) => [Math.sin(a) * (0.14 + t) + Math.cos(a) * u, H + 0.21 + v, Math.cos(a) * (0.15 + t) - Math.sin(a) * u], 0.008, { face: m.accent, edge: m.edge }); }
    loft(P, [[H - 0.02, 0.128, 0.13, -0.035], [H + 0.08, 0.108, 0.11, -0.012]], m.cloth, RAG);
  },
  (P, m, H) => { // gloomstone: a block of cut stone, one side risen into a crag
    loft(P, [[H + 0.025, 0.115, 0.124], [H + 0.16, 0.148, 0.148], [H + 0.285, 0.134, 0.132, -0.008, -0.014]], m.plate, STEEL, 6);
    loft(P, [[H + 0.285, 0.134, 0.132, -0.008, -0.014], [H + 0.335, 0.07, 0.08, -0.02, -0.05]], m.edge, STEEL, 6, { capA: false, capB: true });
    bevel(P, [[-0.13, -0.045], [-0.02, -0.02], [0.12, -0.005], [0.11, 0.04], [-0.02, 0.034], [-0.14, 0.025]], faceZ(0, H + 0.197, 0.142, -0.1), 0.02, { face: m.patch, edge: m.edge, inset: 0.3 });
    P.box(0.17, 0.022, 0.016, [0.006, H + 0.158, 0.142], SLIT, DEEP, [0, 0, 0.09]);
    bevel(P, [[-0.07, -0.02], [0.02, -0.05], [0.09, 0.03], [0.02, 0.115], [-0.02, 0.21], [-0.075, 0.09]], faceZ(-0.11, H + 0.28, -0.02), 0.036, { face: m.plate, edge: m.edge, inset: 0.35, rim: 0.008 });
    P.lump([0.098, H + 0.29, -0.02], 0.045, 0.06, 0.05, m.patch, STEEL, 0.4, 6);
    bevel(P, [[-0.05, 0.06], [0.02, 0.0], [0.052, 0.07], [0.01, 0.105]], (u, v, t) => [u - 0.02, H + v, 0.132 + t - Math.abs(u) * 0.3], 0.016, { face: m.patch, edge: m.edge });
  },
  (P, m, H) => { // voidalloy: a narrow helm split down the face, two swept fins
    loft(P, [[H + 0.025, 0.088, 0.1, 0.012], [H + 0.15, 0.13, 0.142], [H + 0.265, 0.116, 0.126], [H + 0.318, 0.055, 0.07, -0.02], [H + 0.33, 0.006, 0.006, -0.03]], m.plate, STEEL, 6);
    for (const s of SIDES) {
      bevel(P, [[0.085, 0.205], [0.0, 0.265], [-0.14, 0.285], [-0.31, 0.292], [-0.2, 0.232], [-0.11, 0.18], [-0.02, 0.17]], (u, v, t) => [s * (0.118 - u * 0.06) + t, H + v, u], 0.024, { face: m.plate, edge: m.edge, centre: [-0.07, 0.245] });
      P.box(0.066, 0.011, 0.012, [s * 0.047, H + 0.163, 0.13], m.glow, GLOW(2.6), [0, s * 0.5, s * 0.24]);
      bevel(P, [[s * 0.018, 0.14], [s * 0.1, 0.165], [s * 0.085, 0.07], [s * 0.02, 0.015]], (u, v, t) => [u, H + v, 0.142 - Math.abs(u) * 0.55 + t], 0.008, { face: m.patch, edge: m.edge });
    }
    seam(P, [[0, H + 0.02, 0.118], [0, H + 0.09, 0.14], [0.006, H + 0.14, 0.146], [-0.004, H + 0.2, 0.14], [0, H + 0.28, 0.106]], m.glow, 0.005);
  },
];

const LIGHT_HEAD = [null,
  (P, m, H, x) => { // tin: a shallow dented cap on a chin strap
    x.shell(P, x.edge(0.212, 0.17, 0.15), 0.022, m.plate, STEEL, { top: 0.3 });
    x.shell(P, x.edge(0.205, 0.163, 0.143), 0.028, m.edge, EDGE, { top: 0.224 });
    bevel(P, ngon(5, 0.055, 0.045, 0.3), (u, v, t) => [u + 0.03, H + 0.304 + t - u * 0.25, v - 0.02], 0.008, { face: m.patch, edge: m.edge });
    for (const s of SIDES) { P.box(0.012, 0.15, 0.018, [s * 0.104, H + 0.1, 0.018], m.strap, WRAP, [-0.3, 0, s * 0.14]); rivet(P, [s * 0.11, H + 0.2, 0.05], 0.012, m.edge, [s, 0, 0.5]); }
  },
  (P, m, H, x) => { // bronze: a pointed cap with a knob, lamellar flaps over the ears
    x.shell(P, x.edge(0.205, 0.15, 0.1), 0.02, m.plate, STEEL, { top: 0.3 });
    loft(P, [[H + 0.28, 0.076, 0.082, -0.01], [H + 0.37, 0.016, 0.016, -0.012]], m.plate);
    P.lump([0, H + 0.39, -0.012], 0.024, 0.03, 0.024, m.edge, EDGE, 0, 1);
    band(P, H + 0.2, 0.024, 0.112, 0.12, m.edge, { z: -0.004 });
    for (const s of SIDES) for (let i = 0; i < 3; i++) bevel(P, [[-0.048, 0.022], [0.046, 0.022], [0.038, -0.026], [-0.04, -0.026]], faceX(s * (0.112 + i * 0.008), H + 0.175 - i * 0.044, -0.008, s), 0.007, { face: i % 2 ? m.patch : m.plate, edge: m.edge });
  },
  (P, m, H, x) => { // iron: mail coif round the face, rounded cap and nasal bar
    P.grain = 0.3;
    x.shell(P, (a) => (Math.abs(a) < 0.9 ? 0.215 : -0.02), 0.022, m.under, MAIL, { top: 0.29, flare: 0.12, n: 16 });
    x.shell(P, x.edge(0.04, -0.02, -0.02), 0.022, m.under, MAIL, { top: 0.075, flare: 0.12, n: 16 });
    P.grain = 0.08;
    loft(P, [[H + 0.214, 0.122, 0.13], [H + 0.285, 0.09, 0.098, -0.006], [H + 0.325, 0.03, 0.032, -0.008]], m.plate, STEEL, OCT, { capA: false, capB: true });
    band(P, H + 0.208, 0.026, 0.124, 0.134, m.edge);
    P.box(0.028, 0.115, 0.016, [0, H + 0.16, 0.13], m.edge, EDGE);
  },
  (P, m, H, x) => { // black steel: faceted cap, a spectacle guard and stepped neck lames
    loft(P, [[H + 0.2, 0.128, 0.138], [H + 0.29, 0.11, 0.116, -0.008], [H + 0.325, 0.05, 0.06, -0.016]], m.plate, STEEL, 6, { capA: false, capB: true });
    band(P, H + 0.19, 0.03, 0.134, 0.146, m.edge, { sides: 6 });
    for (const s of SIDES) {
      for (const [u, v, wd, h] of [[0.043, 0.176, 0.066, 0.016], [0.043, 0.128, 0.05, 0.014], [0.075, 0.152, 0.016, 0.05]]) P.box(wd, h, 0.016, [s * u, H + v, 0.128], m.plate, STEEL);
      rivet(P, [s * 0.09, H + 0.212, 0.112], 0.014, m.accent, [s * 0.6, 0, 1]);
    }
    P.box(0.02, 0.07, 0.018, [0, H + 0.155, 0.132], m.edge, EDGE);
    for (let i = 0; i < 3; i++) loft(P, [[H + 0.13 - i * 0.05, 0.13 + i * 0.012, 0.134 + i * 0.012, -0.028 - i * 0.006], [H + 0.19 - i * 0.05, 0.118 + i * 0.012, 0.122 + i * 0.012, -0.026 - i * 0.006]], i % 2 ? m.patch : m.plate, STEEL, 6);
    bevel(P, [[0.1, 0.3], [0.0, 0.365], [-0.13, 0.32]], (u, v, t) => [t, H + v, u], 0.01, { face: m.plate, edge: m.edge });
  },
  (P, m, H, x) => { // cobalt: a tall pointed skull with the visor swung up off the brow
    x.shell(P, x.edge(0.205, 0.08, 0.04), 0.022, m.plate, STEEL, { top: 0.28 });
    loft(P, [[H + 0.24, 0.108, 0.116, -0.008], [H + 0.33, 0.062, 0.066, -0.035], [H + 0.405, 0.006, 0.006, -0.07]], m.plate, STEEL, 10);
    band(P, H + 0.2, 0.022, 0.118, 0.128, m.accent, { z: -0.004, sides: 10 });
    P.tube([[0, H + 0.245, 0.118, 0.106, 0.026], [0, H + 0.295, 0.165, 0.076, 0.022], [0, H + 0.322, 0.2, 0.012, 0.008]], 8, m.plate, STEEL);
    band(P, H + 0.238, 0.014, 0.1, 0.02, m.edge, { z: 0.13 });
    for (const s of SIDES) bevel(P, ngon(8, 0.032), faceX(s * 0.122, H + 0.21, 0.02, s), 0.01, { face: m.accent, edge: m.edge, dome: 0.008 });
    P.tube([[0, H + 0.3, 0.04, 0.008, 0.016], [0, H + 0.385, -0.05, 0.008, 0.016], [0, H + 0.4, -0.08, 0.005]], 4, m.edge, EDGE);
  },
  (P, m, H, x) => { // gold-plate: low cap and circlet, small wings at the temples, a veil behind
    x.shell(P, x.edge(0.215, 0.18, 0.12), 0.018, m.patch, STEEL, { top: 0.3 });
    band(P, H + 0.205, 0.035, 0.116, 0.126, m.plate, { surf: STEEL });
    band(P, H + 0.232, 0.014, 0.12, 0.13, m.edge);
    bevel(P, [[-0.022, 0], [0.022, 0], [0, 0.06]], faceZ(0, H + 0.235, 0.128, 0.2), 0.008, { face: m.accent, edge: m.edge });
    for (const s of SIDES) bevel(P, [[0.035, 0.19], [0.02, 0.245], [-0.05, 0.3], [-0.13, 0.345], [-0.09, 0.285], [-0.135, 0.27], [-0.075, 0.23], [-0.05, 0.19]], (u, v, t) => [s * (0.126 + (v - 0.19) * 0.22) + t, H + v, u], 0.01, { face: m.plate, edge: m.edge, centre: [-0.03, 0.235] });
    x.shell(P, x.edge(-0.03, -0.03, -0.06), 0.026, m.cloth, RAG, { top: 0.25, a0: 1.5, a1: 4.78, flare: 0.1 });
  },
  (P, m, H, x) => { // gloomstone: a faceted cap with one slab down the left cheek
    loft(P, [[H + 0.195, 0.128, 0.138], [H + 0.28, 0.118, 0.12, -0.008, -0.01], [H + 0.33, 0.05, 0.06, -0.02, -0.04]], m.plate, STEEL, 6, { capA: false, capB: true });
    x.shell(P, x.edge(0.2, 0.09, 0.06), 0.02, m.deep, DEEP, { top: 0.21 });
    bevel(P, [[0.072, 0.22], [-0.075, 0.215], [-0.055, 0.075], [0.025, 0.035], [0.05, 0.14]], faceX(-0.124, H, 0.012, -1), 0.018, { face: m.patch, edge: m.edge });
    bevel(P, [[-0.1, -0.012], [0.02, -0.02], [0.115, 0.01], [0.08, 0.035], [-0.085, 0.03]], faceZ(-0.008, H + 0.208, 0.132, 0.1), 0.016, { face: m.plate, edge: m.edge });
    bevel(P, [[-0.05, 0], [0.04, -0.015], [0.0, 0.05], [-0.03, 0.12]], faceZ(-0.07, H + 0.29, -0.03), 0.028, { face: m.plate, edge: m.edge, rim: 0.006 });
  },
  (P, m, H, x) => { // voidalloy: an open band, two swept blades and one lit stone
    x.shell(P, x.edge(0.232, 0.19, 0.1), 0.014, m.deep, DEEP, { top: 0.3 });
    band(P, H + 0.205, 0.038, 0.114, 0.124, m.plate, { surf: STEEL, sides: 6 });
    band(P, H + 0.238, 0.012, 0.118, 0.128, m.edge, { sides: 6 });
    for (const s of SIDES) bevel(P, [[0.06, 0.212], [-0.05, 0.248], [-0.25, 0.255], [-0.11, 0.2], [-0.02, 0.188]], (u, v, t) => [s * (0.124 - u * 0.06) + t, H + v, u], 0.016, { face: m.plate, edge: m.edge, centre: [-0.055, 0.232] });
    bevel(P, [[-0.03, 0], [0, 0.06], [0.03, 0], [0, -0.025]], faceZ(0, H + 0.225, 0.128, 0.1), 0.01, { face: m.patch, edge: m.edge });
    P.box(0.02, 0.02, 0.012, [0, H + 0.232, 0.142], m.glow, GLOW(2.6), [0, 0, 0.78]);
  },
];

export function head(P, w, x) {
  const m = metalOf(w.tier);
  (w.heavy ? HEAVY_HEAD : LIGHT_HEAD)[w.tier](P, m, x.H, x);
}

/* ---------- trunk ---------- */
/** Half width and depth of the trunk plus a margin, as a loft row. */
const over = (x, y, gx, gz = gx) => { const [rx, rz, z] = x.girth(x.tbl, y); return [y, rx + gx, rz + gz, z]; };
function waistBelt(P, x, col, grow, buckle) {
  const [y, rx, rz, z] = over(x, 1.0, grow);
  loft(P, [[0.962, rx + 0.003, rz + 0.003, z], [1.018, rx, rz, z]], col, WRAP, 10);
  bevel(P, ngon(4, 0.038, 0.034, Math.PI / 4), faceZ(0, 0.99, z + rz * 0.95 + 0.006), 0.01, { face: buckle, edge: buckle, one: true, dome: 0.008 });
}
/** A diagonal strap across chest or back. */
function baldric(P, x, col, grow, dir = 1, side = 1) {
  P.tube([[-0.15, 1.45], [-0.05, 1.31], [0.04, 1.17], [0.125, 1.02]].map(([a, y]) => { const [, rz, z] = x.girth(x.tbl, y); return [a * dir, y, z + side * (rz + grow), 0.026, 0.009]; }), 4, col, WRAP);
}
/** A hanging panel, front (side 1) or back (-1), with a lit hem. */
function panel(P, side, y0, y1, w0, w1, z, col, hem) {
  const a = (y1 - y0), pts = [[-w0, 0], [w0, 0], [w1, a], [0, a - 0.05], [-w1, a]];
  bevel(P, pts, (u, v, t) => [u, y0 + v, side * (z - v * 0.05) + t], 0.006, { face: col, edge: hem, surf: RAG, edgeSurf: RAG, inset: 0.14, centre: [0, a / 2] });
}
/** Rows of overlapping bands: lamellar, seen as a sawtooth outline. */
function lames(P, x, y0, n, step, g, a, b, sides = 10) {
  for (let i = 0; i < n; i++) {
    const y = y0 + i * step, lo = over(x, y, g + 0.014), hi = over(x, y + step, g);
    loft(P, [[y, lo[1], lo[2], lo[3]], [y + step * 1.08, hi[1], hi[2], hi[3]]], i % 2 ? b : a, STEEL, sides);
  }
}

const HEAVY_BODY = [null,
  (P, m, w, x) => { // tin: riveted sheets of different scrap, strapped round
    loft(P, [over(x, 1.04, 0.022), over(x, 1.19, 0.032), over(x, 1.34, 0.03, 0.038), over(x, 1.45, 0.022, 0.03), [1.515, 0.13, 0.095]], m.plate);
    for (const [u, v, wd, h, col] of [[-0.075, 1.36, 0.07, 0.065, m.patch], [0.07, 1.19, 0.08, 0.06, m.deep], [0.085, 1.4, 0.05, 0.045, m.edge]]) {
      const z = x.front(x.tbl, v, 0.036);
      bevel(P, [[-wd, -h], [wd * 0.8, -h * 0.8], [wd, h * 0.7], [-wd * 0.6, h]], faceZ(u, v, z + 0.006, 0.05), 0.01, { face: col, edge: m.edge });
      for (const [a, b] of [[-0.6, -0.6], [0.6, 0.6], [-0.4, 0.65], [0.6, -0.5]]) rivet(P, [u + a * wd, v + b * h, z + 0.02], 0.009, m.edge);
    }
    for (const y of [1.11, 1.27]) { const r = over(x, y, 0.044); loft(P, [[y - 0.018, r[1], r[2], r[3]], [y + 0.018, r[1], r[2], r[3]]], m.strap, WRAP); }
    waistBelt(P, x, m.strap, 0.05, m.edge);
  },
  (P, m, w, x) => { // bronze: rows of lamellae under broad leather shoulder straps and a chest disc
    lames(P, x, 1.035, 6, 0.072, 0.024, m.plate, m.patch);
    loft(P, [over(x, 1.466, 0.022), [1.52, 0.125, 0.095]], m.plate);
    for (const s of SIDES) P.tube([[s * 0.1, 1.33, x.front(x.tbl, 1.33, 0.048), 0.028, 0.01], [s * 0.125, 1.47, 0.12, 0.028, 0.012], [s * 0.12, 1.515, 0, 0.028, 0.012], [s * 0.11, 1.45, -0.125, 0.028, 0.01]], 4, m.strap, WRAP);
    bevel(P, ngon(10, 0.07), faceZ(0, 1.33, x.front(x.tbl, 1.33, 0.056)), 0.014, { face: m.plate, edge: m.edge, dome: 0.016, one: true });
    rivet(P, [0, 1.33, x.front(x.tbl, 1.33, 0.092)], 0.02, m.accent);
    waistBelt(P, x, m.strap, 0.05, m.edge);
  },
  (P, m, w, x) => { // iron: one plain breastplate with a centre ridge and a rolled neck
    loft(P, [over(x, 1.04, 0.02), over(x, 1.19, 0.03, 0.036), over(x, 1.34, 0.03, 0.045), over(x, 1.45, 0.02, 0.028), [1.515, 0.135, 0.095]], m.plate);
    P.tube([1.06, 1.2, 1.33, 1.45].map((y) => [0, y, x.front(x.tbl, y, 0.042), 0.011, 0.013]), 4, m.edge, EDGE);
    for (const [y, g] of [[1.04, 0.032], [1.5, 0.03]]) { const r = over(x, y, g); loft(P, [[y - 0.016, r[1], r[2], r[3]], [y + 0.012, r[1], r[2], r[3]]], m.edge, EDGE); }
    for (const s of SIDES) { rivet(P, [s * 0.13, 1.42, x.front(x.tbl, 1.42, 0.014)], 0.012, m.edge); rivet(P, [s * 0.09, 1.1, x.front(x.tbl, 1.1, 0.02)], 0.012, m.edge); }
    loft(P, [[1.49, 0.12, 0.105], [1.58, 0.082, 0.084, -0.006]], m.plate);
    waistBelt(P, x, m.strap, 0.04, m.edge);
  },
  (P, m, w, x) => { // black steel: a keeled, four-faced breast, high collar, oxblood cloth and big rivets
    const f = x.female ? 0.88 : 1;
    loft(P, [[1.04, 0.15 * f, 0.125], [1.2, 0.19 * f, 0.155], [1.37, 0.285 * f, 0.19], [1.47, 0.27 * f, 0.15], [1.51, 0.15, 0.1]], m.plate, STEEL, 6);
    for (const s of SIDES) {
      bevel(P, [[s * 0.008, 1.23], [s * 0.15 * f, 1.42], [s * 0.14 * f, 1.47], [s * 0.012, 1.34]], (u, v, t) => [u, v, 0.185 - Math.abs(u) * 0.22 + t], 0.008, { face: m.cloth, edge: m.edge, surf: RAG });
      for (const [a, y, z] of [[0.19, 1.43, 0.115], [0.1, 1.16, 0.14], [0.045, 1.08, 0.135]]) rivet(P, [s * a * f, y, z], 0.018, m.accent, [s * 0.4, 0, 1]);
      bevel(P, [[s * 0.03, 0], [s * 0.14, 0], [s * 0.15, 0.085], [s * 0.05, 0.12]], (u, v, t) => [u, 1.47 + v, 0.075 - Math.abs(u) * 0.3 + t], 0.012, { face: m.plate, edge: m.edge });
    }
    panel(P, 1, 1.07, 0.72, 0.075, 0.062, 0.148, m.cloth, m.strap);
    waistBelt(P, x, m.strap, 0.04, m.accent);
  },
  (P, m, w, x) => { // cobalt: a globed, fluted breast with a brass rim and a guarded neck
    loft(P, [over(x, 1.035, 0.016), over(x, 1.11, 0.014), over(x, 1.22, 0.036, 0.05), over(x, 1.34, 0.038, 0.062), over(x, 1.44, 0.024, 0.04), [1.515, 0.14, 0.1]], m.plate, STEEL, 12);
    for (const u of [-0.1, -0.05, 0, 0.05, 0.1]) P.tube([[u * 0.35, 1.13], [u * 0.75, 1.23], [u, 1.34], [u * 1.1, 1.43]].map(([a, y], i) => [a, y, x.front(x.tbl, y, [0.022, 0.056, 0.07, 0.046][i]) - Math.abs(a) * 0.22, 0.009, 0.011]), 3, m.edge, EDGE);
    for (const [y, g] of [[1.052, 0.026], [1.462, 0.032]]) { const r = over(x, y, g); loft(P, [[y - 0.014, r[1], r[2], r[3]], [y + 0.014, r[1], r[2], r[3]]], m.accent, EDGE, 12); }
    loft(P, [[1.49, 0.125, 0.11], [1.575, 0.088, 0.09, -0.006]], m.plate, STEEL, 12);
    loft(P, [[1.572, 0.092, 0.094, -0.006], [1.592, 0.09, 0.092, -0.006]], m.accent, EDGE, 12);
    waistBelt(P, x, m.strap, 0.036, m.accent);
  },
  (P, m, w, x) => { // gold-plate: scalloped gorget, raised sun device and a long ceremonial fall
    loft(P, [over(x, 1.04, 0.02), over(x, 1.2, 0.028, 0.036), over(x, 1.36, 0.03, 0.04), over(x, 1.45, 0.022, 0.028), [1.515, 0.13, 0.095]], m.patch);
    const star = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, r = i % 2 ? 0.05 : i % 4 ? 0.092 : 0.13; return [Math.sin(a) * r, Math.cos(a) * r * 0.95]; });
    bevel(P, star, faceZ(0, 1.3, x.front(x.tbl, 1.3, 0.05)), 0.012, { face: m.plate, edge: m.edge, inset: 0.3, one: true });
    bevel(P, ngon(8, 0.042), faceZ(0, 1.3, x.front(x.tbl, 1.3, 0.064)), 0.012, { face: m.accent, edge: m.edge, dome: 0.012, one: true });
    const col = [[-0.19, 1.5], [0.19, 1.5], [0.17, 1.44], [0.115, 1.465], [0.07, 1.415], [0, 1.445], [-0.07, 1.415], [-0.115, 1.465], [-0.17, 1.44]];
    bevel(P, col, (u, v, t) => [u, v, 0.165 - Math.abs(u) * 0.3 - (v - 1.415) * 0.5 + t], 0.012, { face: m.plate, edge: m.edge, centre: [0, 1.48], inset: 0.16 });
    loft(P, [[1.49, 0.13, 0.112], [1.6, 0.088, 0.09, -0.01]], m.plate);
    loft(P, [[1.598, 0.094, 0.096, -0.01], [1.62, 0.09, 0.092, -0.01]], m.edge, EDGE);
    waistBelt(P, x, m.cloth, 0.038, m.accent);
    panel(P, 1, 0.98, 0.5, 0.085, 0.1, 0.15, m.cloth, m.plate);
    panel(P, -1, 0.98, 0.56, 0.11, 0.13, 0.14, m.cloth, m.plate);
  },
  (P, m, w, x) => { // gloomstone: slabs of broken stone, none matched, a ridge running askew
    const f = x.female ? 0.88 : 1;
    loft(P, [[1.04, 0.15 * f, 0.12], [1.22, 0.2 * f, 0.155], [1.4, 0.265 * f, 0.165], [1.51, 0.15, 0.1]], m.deep, DEEP, 6);
    const slab = (pts, z, col) => bevel(P, pts.map(([u, v]) => [u * f, v]), (u, v, t) => [u, v, z - Math.abs(u) * 0.34 + t], 0.022, { face: col, edge: m.edge, inset: 0.2, rim: 0.006 });
    slab([[-0.235, 1.46], [-0.04, 1.5], [0.035, 1.36], [-0.09, 1.25], [-0.21, 1.31]], 0.19, m.plate);
    slab([[0.0, 1.49], [0.2, 1.45], [0.18, 1.33], [0.075, 1.34]], 0.183, m.patch);
    slab([[0.075, 1.31], [0.19, 1.29], [0.14, 1.13], [-0.015, 1.2], [0.02, 1.3]], 0.178, m.plate);
    slab([[-0.15, 1.23], [-0.03, 1.2], [0.1, 1.11], [0.06, 1.03], [-0.13, 1.06]], 0.162, m.patch);
    loft(P, [[1.48, 0.14, 0.11], [1.565, 0.1, 0.095, -0.006, -0.015]], m.plate, STEEL, 6);
    waistBelt(P, x, m.strap, 0.04, m.edge);
  },
  (P, m, w, x) => { // voidalloy: two halves of a breastplate that do not quite meet, light in the gap
    const f = x.female ? 0.88 : 1;
    loft(P, [[1.04, 0.125 * f, 0.108], [1.18, 0.15 * f, 0.13], [1.37, 0.27 * f, 0.15], [1.47, 0.26 * f, 0.125], [1.515, 0.13, 0.095]], m.deep, DEEP);
    for (const s of SIDES) {
      bevel(P, [[s * 0.018, 1.49], [s * 0.2 * f, 1.47], [s * 0.245 * f, 1.36], [s * 0.1 * f, 1.23], [s * 0.012, 1.2], [s * 0.04, 1.33]], (u, v, t) => [u, v, 0.2 - Math.abs(u) * 0.33 - Math.max(0, v - 1.4) * 0.45 + t], 0.016, { face: m.plate, edge: m.edge, centre: [s * 0.1 * f, 1.37] });
      for (let i = 0; i < 3; i++) bevel(P, [[s * 0.012, 0.02], [s * (0.13 - i * 0.012), 0.05], [s * (0.115 - i * 0.012), -0.012], [s * 0.012, -0.03]], (u, v, t) => [u, 1.17 - i * 0.052 + v, 0.165 - i * 0.008 - Math.abs(u) * 0.3 + t], 0.009, { face: i % 2 ? m.patch : m.plate, edge: m.edge });
      bevel(P, [[s * 0.06, 0], [s * 0.16, 0.0], [s * 0.19, 0.13], [s * 0.09, 0.055]], (u, v, t) => [u, 1.485 + v, -0.02 - Math.abs(u) * 0.2 + t], 0.014, { face: m.plate, edge: m.edge });
    }
    seam(P, [[0.004, 1.48, 0.18], [-0.012, 1.4, 0.212], [0.01, 1.32, 0.205], [-0.006, 1.25, 0.19], [0.0, 1.21, 0.175]], m.glow, 0.008);
    waistBelt(P, x, m.strap, 0.026, m.edge);
  },
];

/** A closed collar, coat or mail body over the trunk for the light builds. */
const shirt = (P, x, col, surf, g, y0 = 1.0) => loft(P, [y0, 1.12, 1.25, 1.38, 1.47].map((y) => over(x, y, g)).concat([[1.53, 0.075, 0.07, -0.004]]), col, surf, 10);
/** A skirt from the waist, open or jagged. */
function hem(P, x, to, col, surf, lip, jag = 0, flare = 0.035) {
  const [, rx, rz] = over(x, 0.99, 0.012), n = 12;
  const ring = (y, kx, kz, j) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [Math.sin(a) * kx, y + (j && i % 2 ? j : 0), Math.cos(a) * kz]; });
  P.skin([ring(0.99, rx, rz), ring(to, 0.165 + flare, 0.122 + flare * 0.7, jag)], col, surf, { capA: false, capB: false });
  if (lip) P.skin([ring(to + 0.03, 0.167 + flare, 0.124 + flare * 0.7, jag), ring(to, 0.169 + flare, 0.126 + flare * 0.7, jag)], lip, surf, { capA: false, capB: false });
}
/** Hanging strips round the hips, each tipped with metal. */
function strips(P, len, col, tip, rz0 = 0.125) {
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), at = (u, v, t) => [sx * (0.168 + (0.97 - v) * 0.12 + t) + cz * u, v, cz * (rz0 + (0.97 - v) * 0.1 + t) - sx * u];
    bevel(P, [[-0.033, 0.975], [0.033, 0.975], [0.031, 0.975 - len], [-0.031, 0.975 - len]], at, 0.006, { face: col, edge: col, surf: WRAP, edgeSurf: WRAP, one: true });
    bevel(P, [[-0.033, 0.975 - len], [0.033, 0.975 - len], [0, 0.93 - len]], at, 0.009, { face: tip, edge: tip, one: true });
  }
}

const LIGHT_BODY = [null,
  (P, m, w, x) => { // tin: a padded jack with scraps wired on, rope belt
    shirt(P, x, m.under, CLOTH, 0.014);
    for (const u of [-0.07, 0, 0.07]) P.tube([1.03, 1.18, 1.33, 1.45].map((y) => [u, y, x.front(x.tbl, y, 0.018) - Math.abs(u) * 0.2, 0.006, 0.006]), 3, tone(m.under, 0.62), WRAP);
    for (const [u, v, r, col, n] of [[-0.085, 1.37, 0.078, m.plate, 5], [0.072, 1.24, 0.06, m.patch, 4], [0.03, 1.08, 0.05, m.plate, 6]]) {
      const z = x.front(x.tbl, v, 0.02) - Math.abs(u) * 0.16;
      bevel(P, ngon(n, r, r * 0.85, 0.4 + u * 4), faceZ(u, v, z + 0.01), 0.009, { face: col, edge: m.edge });
      for (const s of SIDES) rivet(P, [u + s * r * 0.5, v + s * r * 0.3, z + 0.02], 0.009, m.edge);
    }
    baldric(P, x, m.strap, 0.028);
    waistBelt(P, x, 0x7a6a48, 0.022, m.deep);
    hem(P, x, 0.78, tone(m.under, 0.85), CLOTH, null, 0.07);
  },
  (P, m, w, x) => { // bronze: short lamellar vest over an oxblood tunic, strip skirt
    shirt(P, x, m.cloth, CLOTH, 0.01);
    lames(P, x, 1.05, 4, 0.072, 0.014, m.plate, m.patch);
    for (const s of SIDES) P.tube([[s * 0.095, 1.33, x.front(x.tbl, 1.33, 0.024), 0.022, 0.008], [s * 0.11, 1.46, 0.105, 0.022, 0.01], [s * 0.1, 1.51, -0.01, 0.022, 0.01], [s * 0.09, 1.34, -0.135, 0.022, 0.008]], 4, m.strap, WRAP);
    waistBelt(P, x, m.strap, 0.034, m.edge);
    strips(P, 0.17, m.strap, m.plate);
  },
  (P, m, w, x) => { // iron: a mail hauberk to the thigh, belt and baldric
    P.grain = 0.3;
    shirt(P, x, m.under, MAIL, 0.012);
    loft(P, [[1.0, 0.145, 0.108], [0.87, 0.18, 0.13], [0.72, 0.195, 0.142]], tone(m.under, 0.95), MAIL, 12);
    P.grain = 0.08;
    loft(P, [[0.745, 0.194, 0.141], [0.718, 0.2, 0.146]], m.edge, EDGE, 12);
    loft(P, [[1.485, 0.124, 0.105], [1.56, 0.068, 0.07, -0.006]], m.strap, WRAP);
    baldric(P, x, m.strap, 0.022);
    waistBelt(P, x, m.strap, 0.024, m.edge);
    rivet(P, [-0.04, 1.3, x.front(x.tbl, 1.3, 0.034)], 0.02, m.edge);
  },
  (P, m, w, x) => { // black steel: studded coat of plates over oxblood, split tails
    shirt(P, x, m.cloth, HIDE, 0.016);
    for (let row = 0; row < 5; row++) for (const u of [-0.105, -0.038, 0.038, 0.105]) {
      const y = 1.09 + row * 0.082, z = x.front(x.tbl, y, 0.022) - Math.abs(u) * 0.18;
      rivet(P, [u * (row < 2 ? 0.8 : 1), y, z], 0.017, m.accent);
    }
    for (const y of [1.13, 1.295]) { const r = over(x, y, 0.02); loft(P, [[y - 0.008, r[1], r[2], r[3]], [y + 0.008, r[1], r[2], r[3]]], m.strap, WRAP, 10); }
    for (const s of SIDES) {
      bevel(P, [[s * 0.012, 1.36], [s * 0.09, 1.49], [s * 0.04, 1.515]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.03) + t], 0.007, { face: m.plate, edge: m.edge });
      for (const f of SIDES) panel(P, f, 0.975, 0.7, 0.05, 0.062, 0.122, m.cloth, m.strap);
    }
    panel(P, 1, 0.975, 0.77, 0.068, 0.05, 0.142, m.strap, m.plate);
    waistBelt(P, x, m.strap, 0.028, m.accent);
  },
  (P, m, w, x) => { // cobalt: mail with a fluted breast placard and a short blue tabard
    P.grain = 0.3; shirt(P, x, m.under, MAIL, 0.012); P.grain = 0.08;
    bevel(P, [[-0.125, 1.43], [-0.06, 1.465], [0, 1.44], [0.06, 1.465], [0.125, 1.43], [0.095, 1.22], [0, 1.13], [-0.095, 1.22]], (u, v, t) => [u, v, x.front(x.tbl, v, 0.035) - Math.abs(u) * 0.28 + t], 0.012, { face: m.plate, edge: m.edge, centre: [0, 1.31] });
    for (const u of [-0.045, 0, 0.045]) P.tube([[u * 0.5, 1.18], [u, 1.29], [u * 1.25, 1.41]].map(([a, y]) => [a, y, x.front(x.tbl, y, 0.05) - Math.abs(a) * 0.28, 0.007, 0.008]), 3, m.accent, EDGE);
    for (const f of SIDES) panel(P, f, 0.99, 0.64, 0.095, 0.11, 0.138, m.cloth, m.accent);
    loft(P, [[1.485, 0.122, 0.103], [1.558, 0.068, 0.07, -0.006]], m.plate);
    waistBelt(P, x, m.strap, 0.024, m.accent);
  },
  (P, m, w, x) => { // gold-plate: mail under a broad scaled collar, a wine sash and fall
    P.grain = 0.3; shirt(P, x, m.under, MAIL, 0.012); P.grain = 0.08;
    for (let row = 0; row < 3; row++) {
      const y = 1.49 - row * 0.055, n = 12, rx = 0.12 + row * 0.05, rz = 0.098 + row * 0.024;
      for (let i = 0; i < n; i++) {
        const a = (i + (row % 2) * 0.5) / n * Math.PI * 2, at = (u, v, t) => [Math.sin(a) * (rx + t - v * 0.5) + Math.cos(a) * u, y + v, Math.cos(a) * (rz + t - v * 0.3) - Math.sin(a) * u];
        bevel(P, [[-0.031, 0.02], [0.031, 0.02], [0.026, -0.03], [0, -0.052], [-0.026, -0.03]], at, 0.006, { face: (i + row) % 3 ? m.plate : m.patch, edge: m.edge, one: true });
      }
    }
    P.tube([[-0.14, 1.03, x.front(x.tbl, 1.03, 0.02) - 0.05, 0.03, 0.012], [0, 1.02, x.front(x.tbl, 1.02, 0.028), 0.035, 0.012], [0.135, 1.05, x.front(x.tbl, 1.05, 0.02) - 0.05, 0.03, 0.012]], 4, m.cloth, RAG);
    waistBelt(P, x, m.cloth, 0.02, m.accent);
    loft(P, [[1.0, 0.145, 0.108], [0.8, 0.185, 0.132]], m.under, MAIL, 12);
    panel(P, 1, 0.985, 0.55, 0.07, 0.085, 0.144, m.cloth, m.plate);
  },
  (P, m, w, x) => { // gloomstone: dark wrappings with a scatter of broken plates climbing one side
    shirt(P, x, m.under, CLOTH, 0.012);
    for (const [u, v, r, a, col] of [[-0.11, 1.41, 0.088, 0.3, m.plate], [-0.015, 1.33, 0.066, 1.4, m.patch], [0.045, 1.22, 0.06, 0.2, m.plate], [0.09, 1.11, 0.055, 1.0, m.patch], [0.09, 1.41, 0.042, 2.0, m.plate], [-0.08, 1.14, 0.038, 0.7, m.plate]])
      bevel(P, [[0, r], [r * 0.95, r * 0.2], [r * 0.4, -r * 0.8], [-r * 0.85, -r * 0.35]].map(([p, q]) => [p * Math.cos(a) - q * Math.sin(a), p * Math.sin(a) + q * Math.cos(a)]), faceZ(u, v, x.front(x.tbl, v, 0.03) - Math.abs(u) * 0.2), 0.016, { face: col, edge: m.edge, rim: 0.004 });
    baldric(P, x, m.strap, 0.018, -1);
    waistBelt(P, x, m.strap, 0.022, m.edge);
    hem(P, x, 0.72, m.under, CLOTH, m.deep, 0.11);
  },
  (P, m, w, x) => { // voidalloy: a fitted night coat, two angled plates and a thread of light between
    shirt(P, x, m.under, HIDE, 0.012);
    const front = (u, v, t) => [u, v, x.front(x.tbl, v, 0.032) - Math.abs(u) * 0.24 + t];
    bevel(P, [[-0.16, 1.47], [0.075, 1.5], [-0.03, 1.33], [-0.135, 1.3]], front, 0.012, { face: m.plate, edge: m.edge });
    bevel(P, [[0.125, 1.45], [0.14, 1.27], [0.02, 1.08], [-0.075, 1.13], [0.015, 1.31]], front, 0.012, { face: m.patch, edge: m.edge, centre: [0.045, 1.25] });
    seam(P, [[0.092, 1.49], [-0.012, 1.34], [-0.075, 1.21], [-0.11, 1.09]].map(([u, v]) => [u, v, x.front(x.tbl, v, 0.035) - Math.abs(u) * 0.2]), m.glow, 0.005);
    waistBelt(P, x, m.strap, 0.02, m.edge);
    for (const s of SIDES) {
      bevel(P, [[s * 0.02, 0.99], [s * 0.17, 0.99], [s * 0.21, 0.62], [s * 0.16, 0.48], [s * 0.05, 0.66]], (u, v, t) => [u, v, -0.13 - (0.99 - v) * 0.12 + t], 0.006, { face: m.cloth, edge: m.deep, surf: RAG, edgeSurf: RAG, centre: [s * 0.11, 0.8] });
      panel(P, 1, 0.975, 0.76, 0.0 + 0.04, 0.02, 0.132, m.cloth, m.plate);
      bevel(P, [[s * 0.05, 0.98], [s * 0.19, 0.985], [s * 0.2, 0.83], [s * 0.1, 0.8]], (u, v, t) => [u, v, 0.135 - Math.abs(u) * 0.2 + (0.98 - v) * 0.1 + t], 0.01, { face: m.plate, edge: m.edge });
    }
  },
];

/** The backplates: what another player mostly sees. */
function back(P, m, w, x) {
  const t = w.tier, at = (y, g) => x.girth(x.tbl, y)[2] - x.girth(x.tbl, y)[1] - g;
  const plate = (pts, y, g, col, th = 0.012, o = {}) => bevel(P, pts, (u, v, q) => [u, y + v, at(y + v, g) + Math.abs(u) * 0.2 - q], th, { face: col, edge: m.edge, one: true, ...o });
  const spine = (col, r, g) => P.tube([1.07, 1.2, 1.33, 1.45].map((y) => [0, y, at(y, g), r, r]), 4, col, EDGE);
  if (t === 1) { plate([[-0.11, -0.07], [0.04, -0.09], [0.07, 0.06], [-0.08, 0.09]], 1.33, 0.048, m.patch); plate([[-0.03, -0.05], [0.1, -0.04], [0.09, 0.05], [-0.01, 0.045]], 1.16, 0.05, m.deep); for (const [u, v] of [[-0.09, 1.27], [0.02, 1.4], [0.08, 1.13], [0.0, 1.2]]) rivet(P, [u, v, at(v, 0.066)], 0.012, m.edge, [0, 0, -1]); }
  else if (t === 2) { plate(ngon(10, 0.075), 1.33, 0.05, m.plate, 0.014, { dome: 0.014 }); rivet(P, [0, 1.33, at(1.33, 0.082)], 0.022, m.accent, [0, 0, -1]); }
  else if (t === 3) { spine(m.edge, 0.011, 0.048); plate([[-0.15, -0.02], [0.15, -0.02], [0.15, 0.02], [-0.15, 0.02]], 1.23, 0.046, m.strap, 0.008); }
  else if (t === 4) { plate([[-0.17, 0.11], [0, 0.04], [0.17, 0.11], [0.11, -0.09], [0, -0.17], [-0.11, -0.09]], 1.35, 0.052, m.patch, 0.014, { centre: [0, -0.02] }); for (const u of [-0.11, -0.04, 0.04, 0.11]) rivet(P, [u, 1.37, at(1.37, 0.07) + Math.abs(u) * 0.2], 0.018, m.accent, [0, 0, -1]); panel(P, -1, 1.02, 0.7, 0.075, 0.066, 0.14, m.cloth, m.strap); }
  else if (t === 5) { for (const u of [-0.09, -0.045, 0, 0.045, 0.09]) P.tube([[u * 0.4, 1.12], [u * 0.8, 1.26], [u * 1.15, 1.42]].map(([a, y]) => [a, y, at(y, 0.046) + Math.abs(a) * 0.2, 0.009, 0.01]), 3, m.edge, EDGE); plate([[-0.1, -0.012], [0.1, -0.012], [0.1, 0.012], [-0.1, 0.012]], 1.11, 0.04, m.accent, 0.008); }
  else if (t === 6) { plate([[0, 0.12], [0.035, 0.035], [0.12, 0], [0.035, -0.035], [0, -0.12], [-0.035, -0.035], [-0.12, 0], [-0.035, 0.035]], 1.31, 0.05, m.plate, 0.014, { centre: [0, 0] }); rivet(P, [0, 1.31, at(1.31, 0.074)], 0.024, m.accent, [0, 0, -1]); }
  else if (t === 7) { plate([[-0.2, 0.1], [-0.02, 0.13], [0.01, -0.03], [-0.13, -0.09]], 1.34, 0.05, m.plate, 0.022, { rim: 0.006 }); plate([[0.03, 0.12], [0.17, 0.07], [0.12, -0.06], [0.04, -0.01]], 1.33, 0.046, m.patch, 0.02, { rim: 0.006 }); plate([[-0.09, 0.05], [0.09, 0.02], [0.05, -0.09], [-0.07, -0.06]], 1.16, 0.044, m.plate, 0.02, { rim: 0.006 }); }
  else { for (const s of SIDES) plate([[s * 0.018, 0.16], [s * 0.19, 0.11], [s * 0.09, -0.03], [s * 0.018, -0.17]], 1.3, 0.05, m.plate, 0.014, { centre: [s * 0.07, 0.04] }); P.tube([1.14, 1.25, 1.36, 1.46].map((y, i) => [i % 2 ? 0.006 : -0.006, y, at(y, 0.056), 0.006]), 3, m.glow, GLOW(2.2), { capA: false, capB: false }); }
}

/* ---------- the two highest light kits: more on the chest, light in the joints, and a cloak in rags ---------- */
const VIOLET = 0x7442e0; // gloomstone's own light
function regalia(P, m, w, x) {
  const t = w.tier, top = t === 8, k = x.female ? 0.9 : 1, glow = top ? m.glow : VIOLET;
  const front = (y, g) => x.front(x.tbl, y, g), back = (y, g) => x.girth(x.tbl, y)[2] - x.girth(x.tbl, y)[1] - g;
  for (const s of SIDES) {
    // a keeled breastplate in two halves, and a high collar fin
    bevel(P, [[s * 0.012, 1.47], [s * 0.17 * k, 1.49], [s * 0.19 * k, 1.36], [s * 0.09, 1.22], [s * 0.012, 1.17]], (u, v, q) => [u, v, front(v, 0.05) + 0.022 - Math.abs(u) * 0.3 + q], 0.016, { face: m.plate, edge: m.edge, centre: [s * 0.09 * k, 1.36] });
    bevel(P, [[s * 0.06, 1.47], [s * 0.17 * k, 1.49], [s * (top ? 0.2 : 0.17), top ? 1.68 : 1.61], [s * 0.1, 1.54]], (u, v, q) => [u, v, -0.085 - Math.abs(u) * 0.12 + q], 0.014, { face: m.plate, edge: m.edge });
    seam(P, [[s * 0.028, 1.45], [s * 0.075, 1.36], [s * 0.04, 1.24]].map(([u, v]) => [u, v, front(v, 0.078) + 0.02 - Math.abs(u) * 0.3]), glow, top ? 0.008 : 0.006);
  }
  bevel(P, ngon(top ? 6 : 4, 0.036, 0.048), faceZ(0, 1.33, front(1.33, 0.08) + 0.018), 0.018, { face: glow, edge: m.edge, surf: GLOW(2.2), dome: 0.014 });
  if (top) for (const s of SIDES) for (const [bx, by, tx, ty] of [[0.12, 1.5, 0.2, 1.8], [0.18, 1.46, 0.33, 1.68]]) P.spike([s * bx * k, by, -0.12], [s * tx * k, ty, -0.19], 0.032, m.plate);
  if (x.wear?.back) return; // a cape of their own hangs there
  // the torn cloak: a band across the shoulders and rags of uneven length
  P.tube([[-0.17 * k, 1.46, back(1.46, 0.02), 0.035], [0, 1.47, back(1.47, 0.045), 0.04], [0.17 * k, 1.46, back(1.46, 0.02), 0.035]], 6, m.cloth, CLOTH);
  (top ? [0.55, 0.36, 0.62, 0.4, 0.5] : [0.72, 0.56, 0.8, 0.6, 0.68]).forEach((end, i) => {
    const u = (i - 2) * 0.078 * k, sway = (i - 2) * 0.022, mid = (1.46 + end) / 2;
    const path = [[u, 1.46, back(1.46, 0.035), 0.046, 0.009], [u + sway, mid, back(1.2, 0.09), 0.052, 0.009], [u + sway * 2.2, end, back(1.0, 0.11) - 0.05, 0.004, 0.004]];
    P.tube(path, 4, i % 2 ? m.cloth : tone(m.cloth, 1.35), CLOTH);
    if (top && i % 2 === 0) seam(P, [[path[1][0], mid - 0.04, path[1][2] - 0.016], [path[2][0] - sway * 0.3, end + 0.08, path[2][2] - 0.006]], glow, 0.005);
  });
}

export function body(P, w, x) {
  const m = metalOf(w.tier);
  (w.heavy ? HEAVY_BODY : LIGHT_BODY)[w.tier](P, m, w, x);
  if (w.heavy) return back(P, m, w, x);
  if (w.tier >= 7) regalia(P, m, w, x);
  // the light builds' backs: the rest of whatever is strapped on in front
  const at = (y, g) => x.girth(x.tbl, y)[2] - x.girth(x.tbl, y)[1] - g;
  if (w.tier === 1 || w.tier === 3 || w.tier === 7) baldric(P, x, m.strap, 0.024, w.tier === 7 ? -1 : 1, -1);
  if (w.tier === 1) bevel(P, ngon(5, 0.065), faceZ(0.05, 1.3, at(1.3, 0.03)), 0.009, { face: m.patch, edge: m.edge });
  if (w.tier === 4) for (let row = 0; row < 4; row++) for (const u of [-0.075, 0, 0.075]) rivet(P, [u, 1.12 + row * 0.095, at(1.12 + row * 0.095, 0.02) + Math.abs(u) * 0.18], 0.016, m.accent, [0, 0, -1]);
  if (w.tier === 8) bevel(P, [[-0.14, 0.1], [0.06, 0.13], [0.13, -0.11], [0.0, -0.03]], (u, v, q) => [u, 1.33 + v, at(1.33 + v, 0.03) + Math.abs(u) * 0.2 - q], 0.012, { face: m.plate, edge: m.edge, one: true });
}

/* Heavy plate skirts ride the thigh bones, so they part with the stride instead of being walked through.
   `s` is the leg's side, `cx` the thigh's centre line, at(u, y, w) places a point on the front. */
const TASSET = [null,
  [[-0.075, 0.99], [0.085, 0.99], [0.1, 0.77], [0.01, 0.73], [-0.065, 0.8]], // tin: uneven sheet
  null, // bronze wears strips
  [[-0.078, 0.99], [0.088, 0.99], [0.098, 0.74], [-0.068, 0.74]], // iron: square
  [[-0.08, 0.99], [0.095, 0.99], [0.125, 0.79], [0.04, 0.63], [-0.05, 0.78]], // black steel: pointed
  [[-0.078, 0.99], [0.088, 0.99], [0.11, 0.8], [0.075, 0.72], [0.015, 0.75], [-0.05, 0.72], [-0.072, 0.8]], // cobalt: rounded
  [[-0.075, 0.99], [0.088, 0.99], [0.12, 0.82], [0.09, 0.7], [0.05, 0.76], [0.01, 0.66], [-0.03, 0.76], [-0.07, 0.7]], // gold: scalloped
  [[-0.08, 0.99], [0.095, 0.99], [0.14, 0.86], [0.06, 0.68], [-0.02, 0.8], [-0.07, 0.78]], // gloom: broken
  [[-0.07, 0.99], [0.085, 0.99], [0.15, 0.62], [0.055, 0.76], [-0.055, 0.86]], // void: long blade
];
export function hips(T, w, s, x) {
  if (!w.heavy) return;
  const m = metalOf(w.tier), cx = s * 0.095;
  if (w.tier === 2) { // lamellar strips
    for (const [u, wd] of [[-0.052, 0.024], [0.0, 0.025], [0.052, 0.025]]) {
      bevel(T, [[-wd, 0.985], [wd, 0.985], [wd, 0.79], [0, 0.755], [-wd, 0.79]], (a, v, t) => [cx + s * (a + u), v, 0.138 - Math.abs(u) * 0.3 + (0.985 - v) * 0.08 + t], 0.01, { face: m.plate, edge: m.edge, centre: [0, 0.88] });
      rivet(T, [cx + s * u, 0.93, 0.152 - Math.abs(u) * 0.3], 0.012, m.edge);
    }
    bevel(T, [[-0.07, 0.985], [0.07, 0.985], [0.075, 0.8], [-0.075, 0.8]], faceX(cx + s * 0.12, 0, 0, s), 0.01, { face: m.patch, edge: m.edge });
    return;
  }
  const pts = TASSET[w.tier];
  bevel(T, pts.map(([u, v]) => [u * s, v]), (u, v, t) => [cx + u, v, 0.14 - Math.abs(u + s * -0.01) * 0.28 + (0.99 - v) * 0.1 + t], 0.012, { face: w.tier === 4 || w.tier === 8 ? m.patch : m.plate, edge: m.edge, centre: [s * 0.01, 0.87] });
  // hip plate at the side
  bevel(T, pts.map(([u, v]) => [u * 0.9, 0.99 - (0.99 - v) * 0.85]), faceX(cx + s * 0.118, 0, 0, s), 0.011, { face: m.plate, edge: m.edge, centre: [0.01, 0.89] });
  if (w.tier === 6) rivet(T, [cx + s * 0.01, 0.9, 0.165], 0.022, m.accent);
  if (w.tier === 4 || w.tier === 1) for (const u of [-0.045, 0.055]) rivet(T, [cx + s * u, 0.945, 0.158], 0.014, m.tier === 1 ? m.edge : m.accent);
  if (w.tier === 8) seam(T, [[cx + s * 0.03, 0.97, 0.156], [cx + s * 0.058, 0.83, 0.17], [cx + s * 0.1, 0.72, 0.17]], m.glow, 0.004);
}

/* ---------- shoulders and arms ---------- */
export function arm(U, F, w, s, ax, x, gloved) {
  const m = metalOf(w.tier), Y = x.SHOULDER_Y, E = Y - x.ELBOW, t = w.tier, k = (x.female ? 0.9 : 1) * (w.heavy ? 1.17 : 1); // heavy shoulders carry the outline
  /* a rounded cap over the shoulder: centre pushed out by dx, radius r */
  const cap = (dx, dy, r, col, sides = OCT, rim = m.edge) => {
    U.tube([[ax - s * 0.015, Y + dy + 0.07 * k, 0, r * 0.4, r * 0.5], [ax + s * dx, Y + dy + 0.038, 0, r * 0.92, r], [ax + s * (dx + 0.014), Y + dy - 0.04, 0, r, r * 1.08]], sides, col, STEEL, { capB: false });
    U.tube([[ax + s * (dx + 0.013), Y + dy - 0.026, 0, r * 1.02, r * 1.1], [ax + s * (dx + 0.016), Y + dy - 0.05, 0, r * 1.04, r * 1.12]], sides, rim, EDGE, { capA: false, capB: false });
  };
  const flat = (pts, th, col, y, z, o = {}) => bevel(U, pts.map(([u, v]) => [u * s * k, v]), (u, v, q) => [ax + u, y + v, z + q], th, { face: col, edge: m.edge, ...o, centre: o.centre && [o.centre[0] * s * k, o.centre[1]] });
  /* a plate lying over the top of the shoulder, rising to the outside */
  const roof = (pts, col, y, lift, th = 0.016, o = {}) => bevel(U, pts.map(([u, v]) => [u * s * k, v * k]), (u, v, q) => [ax + u, y + u * s * lift + q - v * v * 1.2, v], th, { face: col, edge: m.edge, ...o, centre: o.centre && [o.centre[0] * s * k, o.centre[1] * k] });
  if (w.heavy) {
    // rerebrace on the upper arm and vambrace on the forearm
    loft(U, [[E + 0.03, 0.058 * k, 0.06 * k, 0, ax], [Y - 0.1, 0.07 * k, 0.072 * k, 0, ax]], m.plate);
    bevel(U, ngon(6, 0.048, 0.055), faceX(ax + s * 0.06 * k, E + 0.008, 0, s), 0.012, { face: m.patch, edge: m.edge, dome: 0.012, one: true });
    if (!gloved) loft(F, [[E - 0.22, 0.042 * k, 0.044 * k, 0.004, ax], [E - 0.04, 0.062 * k, 0.064 * k, 0, ax]], m.plate);
    if (t === 1) { // a pot lid on the left, stacked sheet on the right
      if (s < 0) { bevel(U, ngon(8, 0.125, 0.11), (u, v, q) => [ax + s * (0.055 + u * 0.8) + s * q * 0.5, Y + 0.075 - u * 0.6 + q, v], 0.016, { face: m.plate, edge: m.edge, dome: 0.03 }); rivet(U, [ax + s * 0.075, Y + 0.12, 0], 0.026, m.deep, [s * 0.5, 1, 0]); }
      else { roof([[-0.06, -0.09], [0.11, -0.08], [0.14, 0.05], [0.02, 0.1], [-0.07, 0.07]], m.patch, Y + 0.07, -0.25); roof([[0.02, -0.095], [0.15, -0.05], [0.12, 0.09], [0.04, 0.085]], m.plate, Y + 0.035, -0.55); for (const z of [-0.05, 0.05]) rivet(U, [ax + s * 0.03, Y + 0.095, z], 0.013, m.edge, [0, 1, 0]); }
    } else if (t === 2) { // round dome with a fringe of bronze-tipped strips
      cap(0.035, 0.0, 0.105 * k, m.plate, 10);
      rivet(U, [ax + s * 0.12 * k, Y + 0.04, 0], 0.03, m.accent, [s, 0.5, 0]);
      for (const z of [-0.066, -0.022, 0.022, 0.066]) { bevel(U, [[-0.019, 0], [0.019, 0], [0.019, -0.125], [0, -0.15], [-0.019, -0.125]], (u, v, q) => [ax + s * (0.128 * k - v * 0.1 - Math.abs(z) * 0.22 + q), Y - 0.035 + v, z + u], 0.007, { face: m.strap, edge: m.edge, surf: WRAP, centre: [0, -0.07] }); }
    } else if (t === 3) { // two square lames
      roof([[-0.06, -0.095], [0.13, -0.095], [0.15, 0], [0.13, 0.095], [-0.06, 0.095]], m.plate, Y + 0.078, -0.3, 0.02);
      for (const [dy, out] of [[0.0, 0.1], [-0.062, 0.108]]) { bevel(U, [[-0.095, 0.035], [0.095, 0.035], [0.088, -0.035], [-0.088, -0.035]], faceX(ax + s * out * k, Y + dy, 0, s), 0.014, { face: dy ? m.patch : m.plate, edge: m.edge }); }
      for (const z of [-0.075, 0.075]) flat([[-0.04, 0.085], [0.11, 0.045], [0.12, -0.075], [-0.02, -0.05]], 0.012, m.plate, Y, z);
      rivet(U, [ax + s * 0.04, Y + 0.1, 0.06], 0.016, m.edge, [0, 1, 0]);
    } else if (t === 4) { // hard wedges raked upward
      roof([[-0.07, -0.1], [0.11, -0.11], [0.23, 0], [0.11, 0.11], [-0.07, 0.1]], m.plate, Y + 0.052, 0.3, 0.022, { centre: [0.04, 0] });
      for (const z of [-0.085, 0.085]) flat([[-0.05, 0.075], [0.19, 0.105], [0.11, -0.04], [0.0, -0.055]], 0.014, m.patch, Y, z);
      roof([[0.0, -0.095], [0.15, -0.095], [0.175, 0.095], [0.0, 0.095]], m.patch, Y - 0.028, -0.35, 0.014);
      for (const z of [-0.06, 0.06]) rivet(U, [ax + s * 0.07 * k, Y + 0.095, z], 0.02, m.accent, [0, 1, 0]);
      rivet(U, [ax + s * 0.2 * k, Y + 0.11, 0], 0.022, m.accent, [s, 0.4, 0]);
    } else if (t === 5) { // great fluted domes with upright guards beside the neck
      cap(0.04, 0.008, 0.12 * k, m.plate, 12, m.accent);
      cap(0.07, -0.062, 0.088 * k, m.patch, 10, m.accent);
      for (const z of [-0.05, 0, 0.05]) U.tube([[ax - s * 0.02, Y + 0.092 * k, z * 0.5, 0.008], [ax + s * 0.08 * k, Y + 0.08 * k, z * 1.6, 0.01], [ax + s * 0.155 * k, Y - 0.02, z * 2, 0.006]], 3, m.edge, EDGE);
      flat([[-0.06, 0.06], [-0.052, 0.185], [0.0, 0.205], [0.045, 0.175], [0.03, 0.07]], 0.011, m.plate, Y, 0.0, { centre: [-0.01, 0.12] });
    } else if (t === 6) { // three scalloped lames, widening, with a standing finial
      for (let i = 0; i < 3; i++) {
        const y = Y + 0.085 - i * 0.055, out = 0.135 + i * 0.022;
        roof([[-0.055, -0.09 - i * 0.008], [out - 0.035, -0.095 - i * 0.008], [out, -0.055], [out - 0.022, -0.028], [out + 0.012, 0], [out - 0.022, 0.028], [out, 0.055], [out - 0.035, 0.095 + i * 0.008], [-0.055, 0.09 + i * 0.008]], i === 1 ? m.patch : m.plate, y, -0.2 - i * 0.12, 0.012, { centre: [0.04, 0] });
      }
      flat([[-0.035, 0.09], [-0.01, 0.13], [0.0, 0.21], [0.02, 0.135], [0.06, 0.09]], 0.012, m.accent, Y, 0, { centre: [0.005, 0.12] });
    } else if (t === 7) { // one side a great slab of stone, the other a stub
      const big = s < 0;
      U.lump([ax + s * (big ? 0.075 : 0.045), Y + (big ? 0.062 : 0.035), 0], (big ? 0.14 : 0.095) * k, big ? 0.088 : 0.066, (big ? 0.13 : 0.1) * k, m.plate, STEEL, 0.22, big ? 4 : 9);
      if (big) { flat([[-0.01, 0.09], [0.06, 0.12], [0.15, 0.255], [0.17, 0.11], [0.2, 0.06]], 0.035, m.patch, Y, -0.02, { rim: 0.008, centre: [0.11, 0.12] }); roof([[0.02, -0.1], [0.2, -0.05], [0.22, 0.06], [0.06, 0.11]], m.edge, Y - 0.005, -0.2, 0.02); }
      else roof([[-0.03, -0.09], [0.13, -0.06], [0.1, 0.085], [-0.02, 0.08]], m.patch, Y + 0.09, -0.3, 0.018);
    } else { // one broad crescent blade sweeping up from each shoulder
      cap(0.02, -0.004, 0.092 * k, m.plate, 6);
      roof([[-0.04, -0.1], [0.1, -0.12], [0.2, -0.05], [0.25, 0.02], [0.17, 0.09], [0.02, 0.1], [-0.05, 0.07]], m.patch, Y + 0.072, 0.18, 0.016, { centre: [0.07, 0] });
      flat([[0.0, 0.075], [0.11, 0.105], [0.19, 0.17], [0.215, 0.285], [0.27, 0.15], [0.245, 0.05], [0.15, 0.03]], 0.018, m.plate, Y, -0.028, { centre: [0.17, 0.1] });
      seam(U, [[ax + s * 0.02 * k, Y + 0.094, 0.068], [ax + s * 0.12 * k, Y + 0.11, 0.074], [ax + s * 0.21 * k, Y + 0.112, 0.03]], m.glow, 0.005);
    }
    return;
  }
  // light: small and mostly one-sided, so the outline stays narrow
  if (t === 2) for (let i = 0; i < 3; i++) loft(U, [[Y - 0.035 - i * 0.04, 0.073 * k, 0.078 * k, 0, ax + s * 0.008], [Y + 0.012 - i * 0.04, 0.062 * k, 0.067 * k, 0, ax + s * 0.004]], i % 2 ? m.patch : m.plate);
  else if (t === 3) loft(U, [[Y - 0.07, 0.069 * k, 0.073 * k, 0, ax], [Y - 0.045, 0.071 * k, 0.075 * k, 0, ax]], m.strap, WRAP);
  else if (t === 4 && s < 0) { cap(0.02, 0.0, 0.082 * k, m.plate, 6); roof([[-0.03, -0.07], [0.14, -0.03], [0.12, 0.07], [-0.03, 0.07]], m.patch, Y + 0.085, -0.15); rivet(U, [ax + s * 0.1, Y + 0.03, 0.07], 0.016, m.accent, [s, 0, 1]); }
  else if (t === 4) loft(U, [[Y - 0.07, 0.069 * k, 0.073 * k, 0, ax], [Y - 0.03, 0.071 * k, 0.075 * k, 0, ax]], m.strap, WRAP);
  else if (t === 5) bevel(U, ngon(10, 0.064), faceZ(ax + s * 0.012, Y - 0.005, 0.082), 0.012, { face: m.plate, edge: m.accent, dome: 0.02 });
  else if (t === 6) { cap(0.008, -0.012, 0.074 * k, m.plate, 10); }
  else if (t === 7 && s > 0) { U.lump([ax + 0.03, Y + 0.04, 0], 0.085 * k, 0.058, 0.085, m.plate, STEEL, 0.28, 2); roof([[0.0, -0.06], [0.13, -0.03], [0.09, 0.06]], m.patch, Y + 0.09, -0.1, 0.02); }
  else if (t === 8 && s < 0) { cap(0.012, -0.008, 0.076 * k, m.plate, 6); flat([[0.0, 0.065], [0.075, 0.1], [0.11, 0.215], [0.15, 0.08], [0.11, 0.035]], 0.013, m.plate, Y, -0.02, { centre: [0.09, 0.08] }); }
  // vambrace strips on the forearm when nothing covers the hands
  if (!w.heavy && t >= 7) { // full shoulders on both sides, over whatever is already there
    const top = t === 8, g = top ? 1.14 : 1;
    roof([[-0.06, -0.11], [0.12, -0.125], [0.21, -0.02], [0.14, 0.11], [-0.05, 0.1]].map(([u, v]) => [u * g, v * g]), m.plate, Y + 0.1, top ? 0.28 : 0.05, 0.026, { centre: [0.04, 0] });
    roof([[0.02, -0.1], [0.2, -0.09], [0.21, 0.08], [0.03, 0.09]], m.patch, Y + 0.035, -0.4, 0.018);
    for (const [u, rise, z] of top ? [[0.07, 0.17, -0.05], [0.14, 0.2, 0], [0.2, 0.15, 0.04]] : [[0.11, 0.1, -0.03], [0.17, 0.09, 0.04]]) U.spike([ax + s * u * k, Y + 0.11 + (top ? u * 0.25 : 0), z], [ax + s * (u + 0.07) * k, Y + 0.11 + rise + (top ? u * 0.3 : 0), z * 1.4], 0.026, m.plate);
    seam(U, [[ax + s * 0.0, Y + 0.13, 0.1], [ax + s * 0.1 * k, Y + 0.15, 0.112], [ax + s * 0.19 * k, Y + 0.13 + (top ? 0.03 : 0), 0.06]], top ? m.glow : VIOLET, top ? 0.008 : 0.0055);
  }
  if (!gloved && t > 1) loft(F, [[E - 0.2, 0.042 * k, 0.044 * k, 0.004, ax], [E - 0.07, 0.056 * k, 0.058 * k, 0, ax]], t === 7 ? m.deep : m.strap, WRAP);
}

/* ---------- hands ---------- */
export function hands(F, g, s, ax, x) {
  const m = metalOf(g.tier), E = x.SHOULDER_Y - x.ELBOW, t = g.tier, hv = g.heavy;
  if (!hv) { // light gauntlets: a slim cuff and a plate on the back of the hand
    const top = E - (t === 6 || t === 5 ? 0.1 : 0.12);
    loft(F, [[E - 0.232, 0.042, 0.044, 0.004, ax], [top, 0.058, 0.06, 0.002, ax]], t === 1 || t === 7 ? m.under : m.strap, WRAP);
    bevel(F, t === 4 || t === 8 ? [[-0.034, 0], [0.034, 0], [0.022, 0.11], [0, 0.15], [-0.022, 0.11]] : [[-0.032, 0], [0.032, 0], [0.04, 0.11], [-0.04, 0.11]], faceX(ax + s * 0.058, E - 0.225, 0.003, s), 0.008, { face: t === 1 ? m.patch : m.plate, edge: m.edge });
    loft(F, [[top, 0.062, 0.064, 0.002, ax], [top + 0.022, 0.061, 0.063, 0.002, ax]], m.edge, EDGE);
    F.box(0.026, 0.05, 0.068, [ax + s * 0.024, E - 0.268, 0.008], m.plate, STEEL);
    // and each metal's own fitting on the cuff
    const out = ax + s * 0.06, mid = E - 0.17;
    if (t === 1) rivet(F, [out, mid, 0.02], 0.016, m.edge, [s, 0, 0]);
    else if (t === 2) for (const y of [-0.025, 0.025]) F.box(0.014, 0.014, 0.075, [out, mid + y, 0.003], m.edge, EDGE);
    else if (t === 3) F.box(0.012, 0.1, 0.022, [out, mid, 0.003], m.edge, EDGE);
    else if (t === 4) for (const y of [-0.028, 0.028]) rivet(F, [out, mid + y, 0.003], 0.018, m.accent, [s, 0, 0]);
    else if (t === 5) bevel(F, ngon(8, 0.032), faceX(out, mid, 0.003, s), 0.009, { face: m.plate, edge: m.accent, dome: 0.012 });
    else if (t === 6) bevel(F, ngon(4, 0.028, 0.048), faceX(out, mid, 0.003, s), 0.009, { face: m.accent, edge: m.edge, dome: 0.012 });
    else if (t === 7) F.lump([out - s * 0.008, mid, -0.008], 0.028, 0.045, 0.036, m.patch, STEEL, 0.4, 4);
    else bevel(F, [[-0.02, -0.02], [0.02, -0.01], [-0.055, 0.085]], faceX(out, mid + 0.02, 0.003, s), 0.009, { face: m.plate, edge: m.edge, centre: [-0.012, 0.01] });
    return;
  }
  const sides = t === 4 || t === 7 || t === 8 ? 6 : t === 5 || t === 6 ? 10 : OCT, wide = [0, 0.074, 0.076, 0.072, 0.082, 0.092, 0.088, 0.086, 0.082][t], top = E - (t >= 5 ? 0.075 : 0.095);
  loft(F, [[E - 0.232, 0.048, 0.05, 0.004, ax], [E - 0.2, 0.056, 0.058, 0.004, ax], [top, wide, wide * 1.04, 0.002, ax]], m.plate, STEEL, sides);
  loft(F, [[top, wide + 0.006, wide * 1.04 + 0.006, 0.002, ax], [top + 0.024, wide + 0.004, wide * 1.04 + 0.004, 0.002, ax]], t === 5 || t === 6 ? m.accent : m.edge, EDGE, sides);
  // the fist: a solid block with a knuckle plate
  F.box(0.066, 0.085, 0.088, [ax + s * 0.006, E - 0.278, 0.01], m.plate, STEEL, null, 1.0, 0.88);
  bevel(F, [[-0.042, -0.02], [0.042, -0.02], [0.038, 0.028], [-0.038, 0.028]], faceX(ax + s * 0.046, E - 0.29, 0.012, s), 0.008, { face: m.patch, edge: m.edge });
  if (t === 1) loft(F, [[E - 0.19, 0.064, 0.066, 0.003, ax], [E - 0.165, 0.067, 0.069, 0.003, ax]], m.strap, WRAP);
  if (t === 2) for (const z of [-0.035, 0, 0.035]) P3(F, ax + s * (wide - 0.006), E - 0.14, z, s, m);
  if (t === 4) { bevel(F, [[-0.04, 0], [0.04, 0], [0.0, 0.105]], faceX(ax + s * wide, top - 0.005, -0.012, s), 0.012, { face: m.plate, edge: m.edge }); for (const z of [-0.025, 0.025]) rivet(F, [ax + s * 0.052, E - 0.29, z], 0.017, m.accent, [s, 0, 0]); }
  if (t === 5) for (const z of [-0.03, 0.03]) F.tube([[ax + s * 0.055, E - 0.22, z * 0.5, 0.007], [ax + s * wide, top, z, 0.009]], 3, m.edge, EDGE);
  if (t === 6) rivet(F, [ax + s * (wide - 0.008), E - 0.12, 0], 0.028, m.accent, [s, 0.2, 0]);
  if (t === 7) F.lump([ax + s * 0.035, E - 0.13, -0.01], 0.055, 0.075, 0.062, m.patch, STEEL, 0.3, s < 0 ? 3 : 8);
  if (t === 8) { bevel(F, [[-0.02, 0], [0.04, 0.02], [-0.085, 0.175], [-0.045, 0.02]], faceX(ax + s * wide, top - 0.08, -0.012, s), 0.012, { face: m.patch, edge: m.edge, centre: [-0.025, 0.05] }); F.box(0.008, 0.075, 0.008, [ax + s * (wide - 0.004), E - 0.15, 0.02], m.glow, GLOW(2.2), [0.3, 0, -s * 0.2]); }
}
const P3 = (F, x, y, z, s, m) => bevel(F, [[-0.014, 0.075], [0.014, 0.075], [0.012, -0.06], [-0.012, -0.06]], faceX(x, y, z, s), 0.008, { face: m.patch, edge: m.edge });

/* ---------- legs ---------- */
export function legs(T, S, w, s, x, k) {
  S.mud = 0.42; // the shins pick up the road
  const m = metalOf(w.tier), Y = x.HIP_Y, K = Y - x.KNEE, t = w.tier, cx = s * 0.095;
  if (w.heavy) {
    const sides = t === 4 || t === 7 || t === 8 ? 6 : t === 5 ? 12 : OCT, f = t === 8 ? 0.93 : 1;
    T.tube([[cx, Y - 0.02, 0.004, 0.096 * k], [cx, Y - 0.2, 0.006, 0.1 * k * f], [cx, K + 0.05, 0.004, 0.074 * k]], sides, m.plate, STEEL, { capA: false, capB: false });
    loft(T, [[K + 0.085, 0.084 * k, 0.086 * k, 0.004, cx], [K + 0.11, 0.087 * k, 0.089 * k, 0.004, cx]], m.edge, EDGE, sides);
    S.tube([[cx, K - 0.03, 0.006, 0.08 * k], [cx, K - 0.13, 0.01, 0.092 * k * f], [cx, K - 0.34, 0.006, 0.062 * k]], sides, m.plate, STEEL, { capA: false, capB: false });
    if (t !== 7) S.tube([[cx, K - 0.04, 0.084 * k, 0.012], [cx, K - 0.14, 0.104 * k * f, 0.014], [cx, K - 0.33, 0.07 * k, 0.01]], 4, t === 5 || t === 6 ? m.accent : m.edge, EDGE);
    if (t === 1) for (const y of [-0.12, -0.26]) loft(S, [[K + y - 0.014, 0.096, 0.1, 0.006, cx], [K + y + 0.014, 0.096, 0.1, 0.006, cx]], m.strap, WRAP);
    if (t === 8) seam(S, [[cx + s * 0.02, K - 0.06, 0.092], [cx + s * 0.055, K - 0.18, 0.076], [cx + s * 0.03, K - 0.3, 0.07]], m.glow, 0.004);
  } else {
    // trousers show at the thigh; a shin plate and a small knee below
    if (t === 3 || t === 5) { T.grain = 0.3; T.tube([[cx, Y - 0.02, 0.002, 0.086 * k], [cx, Y - 0.22, 0.004, 0.082 * k]], OCT, m.under, MAIL, { capA: false, capB: false }); T.grain = 0.08; }
    const half = t === 6 || t === 5 ? 0.05 : 0.042;
    bevel(S, t === 4 || t === 8 ? [[-half, -0.06], [0, -0.035], [half, -0.06], [half * 0.7, -0.29], [0, -0.33], [-half * 0.7, -0.29]] : [[-half, -0.06], [half, -0.06], [half * 0.66, -0.31], [-half * 0.66, -0.31]], (u, v, q) => [cx + u, K + v, 0.07 * k - Math.abs(u) * 0.34 + q], 0.01, { face: t === 1 ? m.patch : m.plate, edge: m.edge, dome: 0.01 });
    for (const y of [-0.09, -0.25]) loft(S, [[K + y - 0.01, 0.062 * k, 0.064 * k, -0.002, cx], [K + y + 0.01, 0.064 * k, 0.066 * k, -0.002, cx]], m.strap, WRAP);
    if (t === 2) for (const y of [-0.12, -0.175, -0.23]) S.box(0.07, 0.014, 0.012, [cx, K + y, 0.078], m.edge, EDGE);
    if (t === 6) rivet(S, [cx, K - 0.12, 0.084], 0.02, m.accent);
  }
  // knee pieces, one shape per metal
  const r = w.heavy ? 1 : 0.68, z = (w.heavy ? 0.088 : 0.062) * k;
  const cop = (pts, th, o = {}) => bevel(S, pts.map(([u, v]) => [u * s * r, v * r]), faceZ(cx, K, z, 0), th * r, { face: m.plate, edge: m.edge, dome: 0.018 * r, ...o });
  if (t === 1) { cop(ngon(5, 0.072, 0.068, 0.3), 0.012, { face: m.patch }); rivet(S, [cx, K, z + 0.045 * r], 0.012, m.edge); }
  else if (t === 2) { cop(ngon(10, 0.066), 0.014); rivet(S, [cx, K, z + 0.042 * r], 0.022 * r, m.accent); }
  else if (t === 3) cop([[-0.06, 0.055], [0.06, 0.055], [0.068, -0.02], [0, -0.072], [-0.068, -0.02]], 0.014);
  else if (t === 4) cop([[-0.06, 0.045], [0.02, 0.11], [0.085, 0.035], [0.055, -0.07], [-0.055, -0.06]], 0.016, { dome: 0.045 * r });
  else if (t === 5) { cop(ngon(10, 0.06, 0.07), 0.014); cop([[0.04, 0.02], [0.11, 0.075], [0.125, 0.005], [0.105, -0.06], [0.04, -0.03]], 0.008, { centre: undefined, dome: 0 }); }
  else if (t === 6) { cop([[0, 0.105], [0.03, 0.055], [0.085, 0.05], [0.07, 0], [0.085, -0.045], [0, -0.075], [-0.085, -0.045], [-0.07, 0], [-0.085, 0.05], [-0.03, 0.055]], 0.012); rivet(S, [cx, K, z + 0.04 * r], 0.022 * r, m.accent); }
  else if (t === 7) S.lump([cx, K + 0.01, z - 0.01], 0.08 * r, 0.092 * r, 0.058 * r, m.patch, STEEL, 0.35, s < 0 ? 5 : 11);
  else cop([[-0.055, 0.02], [0.02, 0.065], [0.095, 0.15], [0.07, 0.01], [0.035, -0.075], [-0.045, -0.04]], 0.014, { centre: [s * 0.01 * r, 0] });
}

/* ---------- feet ---------- */
export function feet(S, w, s, x, k) {
  S.mud = 0.42;
  const m = metalOf(w.tier), K = x.HIP_Y - x.KNEE, t = w.tier, cx = s * 0.095, floor = K - 0.48;
  if (!w.heavy) { // a leather boot with a metal toe and ankle band
    const lea = t === 6 ? m.cloth : tone(m.strap, t === 7 || t === 8 ? 1.1 : 0.95);
    S.tube([[cx, K - 0.22, -0.002, 0.06 * k], [cx, K - 0.34, 0, 0.052 * k], [cx, K - 0.43, 0, 0.056 * k]], OCT, lea, HIDE);
    loft(S, [[K - 0.215, 0.07 * k, 0.074 * k, -0.002, cx], [K - 0.245, 0.068 * k, 0.072 * k, -0.002, cx]], t >= 5 ? m.accent : m.edge, EDGE);
    S.box(0.104 * k, 0.058, 0.2, [cx, K - 0.442, 0.035], lea, HIDE, null, 0.86, 0.82);
    S.box(0.112 * k, 0.02, 0.212, [cx, floor + 0.01, 0.038], tone(lea, 0.55), HIDE);
    const toe = t === 4 || t === 8 ? [[-0.052, 0.05], [0.052, 0.05], [0, 0.2]] : t === 2 ? [[-0.052, 0.07], [0.052, 0.07], [0.048, 0.125], [-0.048, 0.125]] : [[-0.054, 0.07], [0.054, 0.07], [0.04, 0.14], [0, 0.155], [-0.04, 0.14]];
    bevel(S, toe, faceY(cx, K - 0.412, 0.001), 0.009, { face: t === 1 ? m.patch : m.plate, edge: m.edge, dome: 0.008 });
    const tongue = [null,
      [[-0.028, -0.02], [0.02, -0.025], [0.024, 0.045], [-0.016, 0.055]], // tin: a crooked patch
      [[-0.03, -0.02], [0.03, -0.02], [0.022, 0.04], [0, 0.06], [-0.022, 0.04]], // bronze
      [[-0.022, -0.02], [0.022, -0.02], [0.018, 0.06], [-0.018, 0.06]], // iron: plain
      [[-0.026, -0.01], [0, -0.035], [0.026, -0.01], [0, 0.085]], // black steel
      [[-0.016, -0.025], [0.016, -0.025], [0.032, 0.055], [0, 0.04], [-0.032, 0.055]], // cobalt
      [[-0.02, -0.025], [0.02, -0.025], [0.036, 0.015], [0.014, 0.065], [-0.014, 0.065], [-0.036, 0.015]], // gold-plate
      [[-0.032, -0.02], [0.018, -0.03], [0.026, 0.02], [-0.006, 0.075]], // gloomstone
      [[-0.014, -0.03], [0.014, -0.03], [0.038, 0.08], [0, 0.03], [-0.038, 0.08]], // voidalloy
    ][t];
    bevel(S, tongue.map(([u, v]) => [u * s, v]), faceZ(cx, K - 0.34, 0.056 * k, 0), 0.009, { face: m.plate, edge: m.edge });
    return;
  }
  // sabatons: a wide foot under an ankle cuff, each metal with its own toe
  const wd = [0, 0.14, 0.132, 0.132, 0.14, 0.148, 0.142, 0.156, 0.13][t] * (k < 1 ? 0.92 : 1);
  S.tube([[cx, K - 0.3, 0.004, 0.072 * k], [cx, K - 0.43, 0.002, 0.066 * k]], t === 4 || t === 7 || t === 8 ? 6 : OCT, m.plate, STEEL, { capA: false, capB: false });
  loft(S, [[K - 0.33, 0.082 * k, 0.086 * k, 0.004, cx], [K - 0.3, 0.076 * k, 0.08 * k, 0.004, cx]], t >= 5 && t <= 6 ? m.accent : m.edge, EDGE, t === 4 || t === 7 || t === 8 ? 6 : OCT);
  S.box(wd, 0.075, 0.19, [cx, floor + 0.05, 0.02], m.plate, STEEL, null, 0.82, 0.8);
  S.box(wd + 0.008, 0.02, 0.2, [cx, floor + 0.01, 0.022], m.deep, DEEP);
  const lid = (pts, o = {}) => bevel(S, pts.map(([u, v]) => [u * wd, v]), faceY(cx, floor + 0.038, 0), 0.028, { face: m.patch, edge: m.edge, inset: 0.3, rim: 0.012, ...o });
  if (t === 1) { lid([[-0.52, 0.09], [0.52, 0.09], [0.5, 0.195], [-0.4, 0.21]]); rivet(S, [cx, floor + 0.075, 0.15], 0.014, m.edge, [0, 1, 0]); }
  else if (t === 2) lid([[-0.52, 0.09], [0.52, 0.09], [0.55, 0.19], [0.25, 0.185], [0, 0.17], [-0.25, 0.185], [-0.55, 0.19]], { centre: [0, 0.125] });
  else if (t === 3) lid([[-0.5, 0.09], [0.5, 0.09], [0.42, 0.185], [0, 0.215], [-0.42, 0.185]]);
  else if (t === 4) lid([[-0.55, 0.09], [0.55, 0.09], [0.3, 0.19], [0, 0.265], [-0.3, 0.19]]);
  else if (t === 5) { lid([[-0.5, 0.09], [0.5, 0.09], [0.56, 0.17], [0.3, 0.215], [-0.3, 0.215], [-0.56, 0.17]]); for (const z of [0.03, 0.075]) S.box(wd * 0.92, 0.02, 0.022, [cx, floor + 0.088 - z * 0.1, z], m.edge, EDGE); }
  else if (t === 6) lid([[-0.5, 0.09], [0.5, 0.09], [0.6, 0.17], [0.28, 0.18], [0, 0.24], [-0.28, 0.18], [-0.6, 0.17]], { centre: [0, 0.14] });
  else if (t === 7) { lid([[-0.55, 0.09], [0.55, 0.09], [0.62, 0.16], [0.1, 0.23], [-0.5, 0.18]]); S.lump([cx + s * wd * 0.35, floor + 0.07, -0.01], 0.042, 0.05, 0.075, m.plate, STEEL, 0.4, 4); }
  else { lid([[-0.45, 0.09], [0.45, 0.09], [0.14, 0.2], [0, 0.27], [-0.14, 0.2]], { centre: [0, 0.12] }); bevel(S, [[-0.07, 0], [-0.015, 0.03], [-0.15, 0.13], [-0.1, -0.01]], (u, v, q) => [cx + s * 0.07 + q, floor + 0.04 + v, u], 0.012, { face: m.plate, edge: m.edge, centre: [-0.075, 0.025] }); }
}

/* ---------- shields (on the left forearm, facing -x) ---------- */
/**
 * A dished, rimmed board: `out` is its outline [[z, y]] about the grip. The front is a rim in `rim` round a
 * face that rises to the middle; the back is planked, with two straps and a grip.
 */
function board(P, m, cx, cy, out, { face, rim, back = 0x4a3320, th = 0.014, dish = 0.026, inner = 0.82, centre = [0, 0] } = {}) {
  const n = out.length, [cz, cv] = centre, at = (z, y, d) => [cx - d, cy + y, 0.03 + z];
  const inn = out.map(([z, y]) => [cz + (z - cz) * inner, cv + (y - cv) * inner]), mid = at(cz, cv, 0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [a, b] = [out[i], out[j]], [c, d] = [inn[i], inn[j]];
    P.quad(at(...a, th), at(...b, th), at(...d, th + 0.012), at(...c, th + 0.012), rim, EDGE, mid);
    P.tri(at(...c, th + 0.004), at(...d, th + 0.004), at(cz, cv, th + dish), face, STEEL, mid);
    P.quad(at(...a, th), at(...b, th), at(...b, -th), at(...a, -th), rim, EDGE, mid);
    P.tri(at(...a, -th), at(...b, -th), at(cz, cv, -th), back, WRAP, at(cz, cv, th));
  }
  // the arm side: plank seams, two buckled straps and a padded grip
  const tall = Math.max(...out.map((p) => p[1] - cv)), wide = Math.max(...out.map((p) => Math.abs(p[0] - cz)));
  for (const u of [-0.34, 0.34]) P.box(0.006, tall * 1.3, 0.009, [cx + th + 0.002, cy + cv, 0.03 + cz + u * wide], 0x17100b, WRAP);
  for (const [y, col] of [[-0.06, m.strap], [0.065, 0x6e4c2c]]) {
    P.box(0.016, 0.034, Math.min(0.19, wide * 1.5), [cx + th + 0.01, cy + y, 0.03 + cz], col, WRAP);
    for (const u of [-0.42, 0.42]) rivet(P, [cx + th + 0.018, cy + y, 0.03 + cz + u * Math.min(0.19, wide * 1.5)], 0.011, m.edge, [1, 0, 0]);
  }
}
const stud = (P, cx, cy, z, y, r, col, th = 0.032) => rivet(P, [cx - th, cy + y, 0.03 + z], r, col, [-1, 0, 0]);
/** A device raised off the face of a shield: outline [[z, y]]. */
const device = (P, cx, cy, pts, col, edge, d = 0.042, centre) => bevel(P, pts, (z, y, q) => [cx - d - q, cy + y, 0.03 + z], 0.009, { face: col, edge, inset: 0.3, centre, one: true, rim: 0.004 });
const boss = (P, cx, cy, r, col, depth = 0.035, from = 0.03) => P.tube([[cx - from, cy, 0.03, r], [cx - from - depth * 0.6, cy, 0.03, r * 0.75], [cx - from - depth, cy, 0.03, 0.004]], OCT, col, EDGE, { capA: false });
const mirror = (half) => half.concat(half.slice().reverse().filter(([z]) => z !== 0).map(([z, y]) => [-z, y]));

const KITE = [null,
  (P, m, cx, cy) => { // tin: a crooked door of planks faced with sheet
    board(P, m, cx, cy, [[-0.19, 0.25], [0.16, 0.28], [0.2, 0.02], [0.16, -0.3], [-0.14, -0.27], [-0.2, -0.04]], { face: m.plate, rim: m.patch, inner: 0.88, dish: 0.018 });
    device(P, cx, cy, [[-0.13, 0.17], [0.02, 0.21], [0.06, 0.05], [-0.11, 0.03]], m.patch, m.edge, 0.03);
    device(P, cx, cy, [[0.01, -0.08], [0.13, -0.05], [0.11, -0.22], [-0.02, -0.2]], m.deep, m.edge, 0.03);
    P.box(0.012, 0.05, 0.4, [cx - 0.045, cy - 0.03, 0.03], m.strap, WRAP, [-0.24, 0, 0]);
    for (const [z, y] of [[-0.15, 0.2], [0.13, 0.23], [0.15, -0.23], [-0.12, -0.22], [-0.11, 0.06], [0.01, 0.18]]) stud(P, cx, cy, z, y, 0.016, m.edge);
    boss(P, cx, cy, 0.05, m.edge, 0.04);
  },
  (P, m, cx, cy) => { // bronze: a great round dish, stepped rim, a three-pointed knot
    board(P, m, cx, cy, ngon(16, 0.245), { face: m.plate, rim: m.plate, inner: 0.78, dish: 0.045 });
    board(P, m, cx - 0.006, cy, ngon(16, 0.175), { face: m.patch, rim: m.edge, inner: 0.9, dish: 0.05, th: 0.014 });
    for (let i = 0; i < 3; i++) { const a = i * 2.094; device(P, cx, cy, [[0, 0.135], [0.045, 0.035], [0, 0.0], [-0.045, 0.035]].map(([z, y]) => [z * Math.cos(a) - y * Math.sin(a), z * Math.sin(a) + y * Math.cos(a)]), m.accent, m.edge, 0.066); }
    for (let i = 0; i < 8; i++) stud(P, cx, cy, Math.sin(i * 0.785) * 0.213, Math.cos(i * 0.785) * 0.213, 0.014, m.edge, 0.03);
    boss(P, cx, cy, 0.038, m.edge, 0.035, 0.07);
  },
  (P, m, cx, cy) => { // iron: a plain heater with two chevrons
    board(P, m, cx, cy, mirror([[0, 0.23], [0.18, 0.23], [0.185, 0.06], [0.125, -0.16], [0, -0.3]]), { face: m.plate, rim: m.edge, inner: 0.86 });
    for (const y of [0.06, -0.06]) device(P, cx, cy, [[-0.135, y - 0.02], [0, y + 0.075], [0.135, y - 0.02], [0.115, y - 0.065], [0, y + 0.02], [-0.115, y - 0.065]], m.cloth, m.edge, 0.046, [0, y + 0.045]);
    for (const [z, y] of [[-0.15, 0.2], [0.15, 0.2], [-0.15, 0.02], [0.15, 0.02], [0, -0.24]]) stud(P, cx, cy, z, y, 0.015, m.edge, 0.028);
  },
  (P, m, cx, cy) => { // black steel: a hexagon drawn to a long point, one great nail for a device
    board(P, m, cx, cy, mirror([[0, 0.25], [0.12, 0.3], [0.2, 0.16], [0.16, -0.14], [0, -0.38]]), { face: m.plate, rim: m.edge, inner: 0.82, dish: 0.03 });
    device(P, cx, cy, [[-0.12, 0.17], [0, 0.21], [0.12, 0.17], [0.032, 0.09], [0.022, -0.16], [0, -0.28], [-0.022, -0.16], [-0.032, 0.09]], m.cloth, m.accent, 0.048, [0, 0.07]);
    for (const [z, y] of [[-0.155, 0.17], [0.155, 0.17], [-0.125, -0.1], [0.125, -0.1], [0, -0.32], [-0.085, 0.245], [0.085, 0.245]]) stud(P, cx, cy, z, y, 0.024, m.accent, 0.028);
    boss(P, cx, cy + 0.07, 0.045, m.accent, 0.07, 0.04);
  },
  (P, m, cx, cy) => { // cobalt: a tall round-headed kite, fluted, a brass half sun
    board(P, m, cx, cy, mirror([[0, 0.3], [0.11, 0.275], [0.185, 0.18], [0.175, 0.02], [0.1, -0.2], [0, -0.36]]), { face: m.plate, rim: m.accent, inner: 0.86 });
    for (const z of [-0.09, -0.045, 0, 0.045, 0.09]) P.tube([[cx - 0.052 + Math.abs(z) * 0.1, cy + 0.005, 0.03 + z * 0.45, 0.007], [cx - 0.036, cy - 0.22 + Math.abs(z), 0.03 + z, 0.004]], 3, m.edge, EDGE);
    const sun = [[-0.12, 0.03]]; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, r = i % 2 ? 0.16 : 0.105; sun.push([Math.sin(a) * r, 0.05 + Math.cos(a) * r]); } sun.push([0.12, 0.03]);
    device(P, cx, cy, sun, m.accent, m.edge, 0.048, [0, 0.06]);
    boss(P, cx, cy + 0.05, 0.035, m.edge, 0.03, 0.055);
  },
  (P, m, cx, cy) => { // gold-plate: a tall ceremonial oval, scalloped, with a lidded eye
    const oval = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, k = i % 2 ? 0.92 : 1; return [Math.sin(a) * 0.19 * k, Math.cos(a) * 0.33 * k]; });
    board(P, m, cx, cy, oval, { face: m.patch, rim: m.plate, inner: 0.84, dish: 0.035 });
    device(P, cx, cy, [[-0.135, 0.02], [-0.06, 0.085], [0.06, 0.085], [0.135, 0.02], [0.06, -0.045], [-0.06, -0.045]], m.plate, m.edge, 0.05);
    boss(P, cx, cy + 0.02, 0.042, m.accent, 0.035, 0.058);
    for (const [z, y, a] of [[0, 0.17, 0], [-0.075, 0.15, 0.55], [0.075, 0.15, -0.55], [0, -0.15, Math.PI]]) device(P, cx, cy, [[-0.016, -0.035], [0.016, -0.035], [0, 0.07]].map(([p, q]) => [z + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]), m.accent, m.edge, 0.044);
  },
  (P, m, cx, cy) => { // gloomstone: a broken slab, one shoulder far higher than the other
    board(P, m, cx, cy, [[-0.2, 0.35], [-0.05, 0.22], [0.14, 0.19], [0.21, 0.07], [0.14, -0.13], [0.07, -0.33], [-0.09, -0.25], [-0.22, -0.02]], { face: m.plate, rim: m.edge, th: 0.022, inner: 0.84 });
    device(P, cx, cy, [[-0.155, 0.23], [-0.035, 0.1], [-0.1, -0.02], [-0.165, 0.04]], m.patch, m.edge, 0.052);
    device(P, cx, cy, [[0.0, 0.11], [0.15, 0.07], [0.09, -0.09], [-0.03, -0.03]], m.patch, m.edge, 0.048);
    device(P, cx, cy, [[-0.08, -0.08], [0.06, -0.14], [0.02, -0.25], [-0.07, -0.2]], m.accent, m.edge, 0.044);
    P.lump([cx - 0.03, cy + 0.27, 0.03 - 0.16], 0.04, 0.065, 0.05, m.patch, STEEL, 0.4, 7);
  },
  (P, m, cx, cy) => { // voidalloy: two blades of a shield, apart, with light down the cleft
    for (const s of SIDES) board(P, m, cx, cy, [[s * 0.016, 0.24], [s * 0.12, 0.33], [s * 0.2, 0.34], [s * 0.19, 0.08], [s * 0.12, -0.18], [s * 0.016, -0.37], [s * 0.042, -0.06]], { face: m.plate, rim: m.edge, inner: 0.78, centre: [s * 0.11, 0.06] });
    for (const y of [-0.1, 0.12]) P.box(0.02, 0.035, 0.1, [cx - 0.01, cy + y, 0.03], m.deep, DEEP);
    seam(P, [[cx - 0.02, cy + 0.2, 0.03], [cx - 0.024, cy + 0.04, 0.044], [cx - 0.022, cy - 0.12, 0.022], [cx - 0.015, cy - 0.29, 0.03]], m.glow, 0.008);
  },
];

const BUCKLER = [null,
  (P, m, cx, cy) => { board(P, m, cx, cy, ngon(9, 0.155, 0.145, 0.25), { face: m.plate, rim: m.patch, inner: 0.84 }); device(P, cx, cy, [[-0.09, 0.02], [-0.02, 0.1], [0.04, 0.05], [-0.04, -0.02]], m.patch, m.edge, 0.036); boss(P, cx, cy, 0.04, m.edge); for (let i = 0; i < 6; i++) stud(P, cx, cy, Math.sin(i * 1.05) * 0.127, Math.cos(i * 1.05) * 0.12, 0.014, m.edge, 0.026); },
  (P, m, cx, cy) => { board(P, m, cx, cy, ngon(14, 0.16), { face: m.plate, rim: m.edge, inner: 0.82, dish: 0.035 }); boss(P, cx, cy, 0.048, m.edge, 0.04); for (let i = 0; i < 3; i++) { const a = i * 2.094; P.lump([cx - 0.04, cy + Math.cos(a) * 0.092, 0.03 + Math.sin(a) * 0.092], 0.022, 0.028, 0.028, m.accent, EDGE, 0, 1); } },
  (P, m, cx, cy) => { board(P, m, cx, cy, ngon(12, 0.155), { face: m.plate, rim: m.edge, inner: 0.82 }); P.box(0.012, 0.035, 0.24, [cx - 0.042, cy, 0.03], m.cloth, RAG); boss(P, cx, cy, 0.058, m.edge, 0.038, 0.038); for (let i = 0; i < 4; i++) stud(P, cx, cy, Math.sin(i * 1.571 + 0.785) * 0.11, Math.cos(i * 1.571 + 0.785) * 0.11, 0.015, m.edge, 0.03); },
  (P, m, cx, cy) => { board(P, m, cx, cy, ngon(8, 0.165, 0.175, 0.39), { face: m.plate, rim: m.edge, inner: 0.76 }); for (let i = 0; i < 4; i++) stud(P, cx, cy, Math.sin(i * 1.571) * 0.1, Math.cos(i * 1.571) * 0.108, 0.026, m.accent, 0.028); boss(P, cx, cy, 0.044, m.accent, 0.11, 0.04); },
  (P, m, cx, cy) => { board(P, m, cx, cy, ngon(16, 0.165), { face: m.plate, rim: m.accent, inner: 0.85 }); for (let i = 0; i < 8; i++) { const a = i * 0.785; P.tube([[cx - 0.05, cy + Math.cos(a) * 0.04, 0.03 + Math.sin(a) * 0.04, 0.008], [cx - 0.033, cy + Math.cos(a) * 0.135, 0.03 + Math.sin(a) * 0.135, 0.005]], 3, m.edge, EDGE); } boss(P, cx, cy, 0.045, m.accent, 0.038, 0.042); },
  (P, m, cx, cy) => { board(P, m, cx, cy, Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2, r = i % 2 ? 0.148 : 0.175; return [Math.sin(a) * r, Math.cos(a) * r]; }), { face: m.patch, rim: m.plate, inner: 0.8 }); device(P, cx, cy, ngon(8, 0.085), m.plate, m.edge, 0.04); boss(P, cx, cy, 0.04, m.accent, 0.035, 0.05); },
  (P, m, cx, cy) => { board(P, m, cx, cy, [[-0.17, 0.19], [0.06, 0.15], [0.18, 0.02], [0.08, -0.17], [-0.13, -0.11]], { face: m.plate, rim: m.edge, th: 0.022, inner: 0.8 }); device(P, cx, cy, [[-0.11, 0.12], [0.02, 0.07], [-0.03, -0.04], [-0.09, 0.0]], m.patch, m.edge, 0.048); device(P, cx, cy, [[0.03, 0.02], [0.12, -0.0], [0.06, -0.11]], m.accent, m.edge, 0.044); },
  (P, m, cx, cy) => { for (const s of SIDES) board(P, m, cx, cy, [[s * 0.014, 0.1], [s * 0.09, 0.21], [s * 0.165, 0.09], [s * 0.14, -0.09], [s * 0.06, -0.19], [s * 0.014, -0.1]], { face: m.plate, rim: m.edge, inner: 0.76, centre: [s * 0.08, 0] }); P.box(0.02, 0.03, 0.08, [cx - 0.008, cy, 0.03], m.deep, DEEP); seam(P, [[cx - 0.02, cy + 0.085, 0.03], [cx - 0.024, cy, 0.038], [cx - 0.02, cy - 0.085, 0.03]], m.glow, 0.007); },
];

/** `ax` is the forearm's centre line (the left arm's x). */
export function shield(P, w, ax, x) {
  const E = x.SHOULDER_Y - x.ELBOW, cx = ax - (w.heavy ? 0.112 : 0.095), cy = E - 0.14, m = recolour(metalOf(w.tier), w.dye); // heavy boards sit clear of the cuffs
  (w.heavy ? KITE : BUCKLER)[w.tier](P, m, cx, cy);
}

/* ---------- cloaks ---------- */
/** How far each column of the hem drops below the cloak's length, per metal. */
const CUT = [null,
  [0.02, -0.08, 0.05, -0.03, 0.04, -0.1, 0.0], // tin: torn
  [0, 0, 0, 0, 0, 0, 0], // bronze: square
  [-0.03, 0.0, 0.02, 0.03, 0.02, 0.0, -0.03], // iron: rounded
  [0.1, -0.02, -0.05, -0.07, -0.05, -0.02, 0.1], // black steel: two long tails
  [-0.06, -0.02, 0.03, 0.1, 0.03, -0.02, -0.06], // cobalt: a point
  [0.03, -0.03, 0.05, -0.02, 0.05, -0.03, 0.03], // gold: scalloped
  [0.12, 0.07, 0.02, -0.02, -0.07, -0.09, -0.13], // gloomstone: slanted
  [0.11, -0.01, 0.08, -0.14, 0.08, -0.01, 0.11], // voidalloy: split
];
export function cape(P, w, x) {
  const m = metalOf(w.tier), hv = w.heavy, len = hv ? 1.04 : 0.8, cols = 6, rowsN = 5, Y = x.CAPE_Y, t = w.tier;
  const base = m.cloth, lerp = (i) => { const a = CUT[t][Math.floor(i)]; return a + (CUT[t][Math.ceil(i)] - a) * (i % 1); };
  const at = (i, j) => {
    const u = i / cols - 0.5, v = j / rowsN, width = (hv ? 0.38 : 0.3) + v * (hv ? 0.3 : 0.18);
    return [u * width, Y + 0.015 - v * (len + lerp(i)), hang(u, v, i, len)];
  };
  const split = (i, j) => j >= rowsN - 1 && t === 8 && (i === 2 || i === 3);
  const tail = t === 5 || t === 6 ? m.accent : m.deep;
  const face = (i, k) => (k === rowsN ? (t > 2 ? tone(tail, 0.72) : tone(base, 0.6)) : k === rowsN - 1 && t > 2 ? tail : (t === 5 || t === 6) && (i === 2 || i === 3) ? tone(base, 1.4) : tone(base, i % 2 ? 0.88 : 1.04));
  drape(P, at, cols, [0, 1, 2, 3, 4, 4.76, 5], { face, lining: tone(base, 0.64), edge: tone(base, 0.72), surf: RAG, skip: split });
  capeCollar(P, Y, tone(base, hv ? 1.3 : 1.12), hv ? m.plate : m.strap, RAG, hv ? STEEL : WRAP);
  P.tube([[-0.19, Y + 0.02, -0.12, 0.022], [0, Y + 0.035, -0.172, 0.028], [0.19, Y + 0.02, -0.12, 0.022]], 6, hv ? m.plate : m.strap, hv ? STEEL : WRAP);
  for (const s of SIDES) bevel(P, t === 4 || t === 7 ? ngon(4, 0.042) : t === 8 ? ngon(3, 0.05) : ngon(8, 0.04), faceZ(s * 0.178, Y + 0.035, -0.082), 0.012, { face: t >= 5 && t <= 6 ? m.accent : m.plate, edge: m.edge, dome: 0.012 });
  if (t === 8) seam(P, [at(3, 1), at(3, 2), at(3, 3), at(3, 4)].map(([a, b, c]) => [a, b, c - 0.01]), m.glow, 0.004);
}
