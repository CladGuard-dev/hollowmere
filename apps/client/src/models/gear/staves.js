// Staves, one per wood (the order of WOODS), and the four elemental orbs that socket into them.
// A staff stands along +y with the grip at the hand (y = 0); each wood has its own shaft and head, so the
// outline alone names it. The orb is a second small mesh in the head, because it moves on its own.
import { pack, GLOW, tone } from '../kit.js';
import { ngon } from './forge.js';

const WOOD = [0.86, 0, 0.11, 2], IRON = [0.6, 0.3, 0.12, 2], WRAP = [0.92, 0, 0.07, 2];
/** How far below the grip the foot of the staff reaches: the height of the hand at rest. */
export const FOOT = 0.8;

/** A faceted limb through [x, y, z, r] points. */
const limb = (P, pts, col, surf = WOOD, sides = 6) => P.tube(pts.map(([x, y, z, r]) => [x, y, z, r]), sides, col, surf);
const ring = (P, y, r, h, col, surf = IRON, sides = 8) => P.tube([[0, y - h / 2, 0, r], [0, y + h / 2, 0, r]], sides, col, surf);
const wraps = (P, col, y0, n, step, r) => { for (let i = 0; i < n; i++) ring(P, y0 + i * step, r, step * 0.55, col, WRAP, 6); };
/** A ferrule and point at the foot, wherever the staff's scale puts it. */
const shoe = (P, foot, col, r = 0.027) => { P.tube([[0, foot, 0, r * 0.35], [0, foot + 0.05, 0, r], [0, foot + 0.12, 0, r * 0.95]], 6, col, IRON); };

/* each returns where its orb sits */
const STAFF = [null,
  (P, foot) => { // ash: a plain forked stick, twine-bound, a rag tied under the fork
    const c = 0x8c7c5e;
    limb(P, [[0.004, foot, 0, 0.019], [-0.012, -0.3, 0.004, 0.023], [0.008, 0.2, -0.004, 0.022], [-0.006, 0.55, 0, 0.025], [0, 0.8, 0, 0.031]], c);
    limb(P, [[0, 0.78, 0, 0.03], [-0.075, 0.9, 0, 0.022], [-0.11, 1.02, 0, 0.016], [-0.1, 1.16, 0, 0.007]], c);
    limb(P, [[0, 0.78, 0, 0.028], [0.068, 0.89, 0, 0.021], [0.1, 0.99, 0, 0.015], [0.125, 1.07, 0, 0.006]], c);
    wraps(P, 0x4c3a26, -0.07, 5, 0.03, 0.028);
    wraps(P, 0x4c3a26, 0.74, 3, 0.028, 0.035);
    P.tube([[0.02, 0.76, 0.02, 0.016, 0.006], [0.05, 0.63, 0.035, 0.02, 0.005], [0.045, 0.52, 0.04, 0.005]], 4, 0x6a4a36, WRAP);
    return 0.93;
  },
  (P, foot) => { // oak: a heavy knotted stave ending in a great burl, iron shod
    const c = 0x6e4b2a;
    limb(P, [[0, foot + 0.1, 0, 0.025], [0.016, -0.35, 0, 0.03], [-0.008, 0.15, 0.006, 0.029], [0.018, 0.5, -0.008, 0.035], [-0.012, 0.75, 0, 0.038], [0, 0.86, 0, 0.056]], c, WOOD, 7);
    shoe(P, foot, 0x54565a, 0.033);
    for (const [x, y, z, r] of [[0.03, 0.45, 0.01, 0.028], [-0.028, 0.16, 0.016, 0.022], [0.024, -0.3, 0.012, 0.022]]) P.lump([x, y, z], r, r * 1.3, r, tone(c, 0.72), WOOD, 0.4, y * 9);
    // the burl grows up round the socket in three thick fingers
    for (const [a, h, out] of [[0, 1.13, 0.105], [2.2, 1.19, 0.11], [4.2, 1.08, 0.12]]) limb(P, [[0, 0.83, 0, 0.042], [Math.cos(a) * out, 0.93, Math.sin(a) * out, 0.04], [Math.cos(a) * out * 0.92, h, Math.sin(a) * out * 0.92, 0.02]], c);
    P.lump([0.045, 0.86, 0.02], 0.06, 0.055, 0.055, tone(c, 0.85), WOOD, 0.45, 4);
    P.lump([-0.05, 0.82, -0.01], 0.048, 0.05, 0.048, tone(c, 1.12), WOOD, 0.45, 8);
    ring(P, 0.73, 0.047, 0.032, 0x54565a);
    wraps(P, 0x2e2016, -0.06, 4, 0.034, 0.034);
    return 0.99;
  },
  (P, foot) => { // yew: a red crook curling over into a hook, pale sapwood down one side
    const c = 0x7c3a24, sap = 0xa68660;
    limb(P, [[0, foot, 0, 0.017], [0.01, -0.3, 0, 0.022], [-0.012, 0.25, 0, 0.024], [-0.04, 0.65, 0, 0.026], [-0.07, 0.95, 0, 0.03], [-0.045, 1.16, 0, 0.031], [0.04, 1.23, 0, 0.028], [0.12, 1.17, 0, 0.022], [0.14, 1.06, 0, 0.017], [0.095, 0.99, 0, 0.012], [0.055, 1.02, 0, 0.004]], c);
    P.tube([[0.006, foot + 0.1, 0.019, 0.008], [-0.006, 0.25, 0.022, 0.009], [-0.035, 0.65, 0.023, 0.009], [-0.068, 0.95, 0.027, 0.009], [-0.042, 1.16, 0.029, 0.008], [0.04, 1.23, 0.026, 0.004]], 4, sap, WOOD);
    limb(P, [[-0.055, 0.82, 0, 0.018], [-0.13, 0.9, 0, 0.012], [-0.145, 0.99, 0, 0.003]], c);
    wraps(P, 0x2c1c14, -0.07, 6, 0.027, 0.029);
    ring(P, foot + 0.04, 0.022, 0.07, 0x8a7444);
    P.tube([[0.11, 1.0, 0, 0.004], [0.12, 0.88, 0, 0.004]], 3, 0x3a2a1c, WRAP);
    P.spike([0.12, 0.89, 0], [0.122, 0.79, 0], 0.022, 0x9a8c6c, WOOD);
    return 0.985;
  },
  (P, foot) => { // ironwood: a square black shaft banded in iron, caging the orb in four bars
    const c = 0x4a3c32, iron = 0x74777c;
    limb(P, [[0, foot + 0.08, 0, 0.026], [0, 0.82, 0, 0.03]], c, WOOD, 4);
    shoe(P, foot, iron, 0.033);
    for (const y of [-0.52, -0.2, 0.3, 0.62]) ring(P, y, 0.034, 0.04, iron, IRON, 4);
    wraps(P, 0x2a1e18, -0.08, 5, 0.032, 0.031);
    ring(P, 0.83, 0.062, 0.04, iron, IRON, 4);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) P.tube([[x * 0.045, 0.84, z * 0.045, 0.016], [x * 0.125, 0.93, z * 0.125, 0.015], [x * 0.125, 1.09, z * 0.125, 0.015], [x * 0.035, 1.19, z * 0.035, 0.014]], 4, iron, IRON);
    ring(P, 1.2, 0.05, 0.045, iron, IRON, 4);
    P.spike([0, 1.21, 0], [0, 1.34, 0], 0.035, iron, IRON);
    return 1.01;
  },
  (P, foot) => { // silverbark: two pale stems twisted together, opening into a crescent
    const c = 0x6c706c, dark = 0x363a38;
    for (const [ph, col] of [[0, c], [Math.PI, dark]]) {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const y = foot + i / 14 * (0.82 - foot), a = ph + i * 0.95; pts.push([Math.cos(a) * 0.016, y, Math.sin(a) * 0.016, i ? 0.017 : 0.01]); }
      limb(P, pts, col, WOOD, 5);
    }
    ring(P, 0.82, 0.042, 0.05, 0x80888e);
    for (const s of [-1, 1]) {
      limb(P, [[0, 0.83, 0, 0.03], [s * 0.11, 0.89, 0, 0.036], [s * 0.16, 1.02, 0, 0.028], [s * 0.145, 1.16, 0, 0.018], [s * 0.075, 1.27, 0, 0.003]], s < 0 ? c : tone(c, 0.85));
      P.spike([s * 0.15, 0.98, 0], [s * 0.225, 0.95, 0], 0.018, dark, WOOD);
    }
    for (const y of [-0.4, 0.38, 0.6]) P.box(0.02, 0.008, 0.02, [0.03, y, 0.012], 0x2e322e, WOOD, [0, 0.7, 0.2]);
    wraps(P, 0x3a3a36, -0.07, 5, 0.03, 0.037);
    ring(P, foot + 0.04, 0.025, 0.07, 0x80888e);
    return 1.02;
  },
  (P, foot) => { // ghostwood: a bleached gnarled stave crowned with two branching antlers
    const c = 0x98a290, deep = 0x50604e;
    limb(P, [[0, foot, 0, 0.012], [0.026, -0.45, 0, 0.022], [-0.02, -0.1, 0.01, 0.022], [0.022, 0.28, -0.012, 0.028], [-0.028, 0.56, 0.008, 0.025], [0, 0.82, 0, 0.034]], c);
    for (const s of [-1, 1]) {
      limb(P, [[0, 0.8, 0, 0.032], [s * 0.1, 0.9, 0, 0.024], [s * 0.17, 1.04, 0, 0.018], [s * 0.19, 1.22, 0, 0.012], [s * 0.16, 1.36, 0, 0.002]], c, WOOD, 5);
      limb(P, [[s * 0.13, 0.97, 0, 0.016], [s * 0.25, 1.05, 0.01, 0.01], [s * 0.3, 1.17, 0.01, 0.002]], deep, WOOD, 4);
      limb(P, [[s * 0.185, 1.15, 0, 0.012], [s * 0.1, 1.24, -0.01, 0.007], [s * 0.075, 1.32, -0.01, 0.002]], c, WOOD, 4);
    }
    for (const [y, x] of [[0.3, 0.03], [-0.42, 0.038], [0.62, -0.034]]) P.lump([x, y, 0], 0.026, 0.036, 0.026, deep, WOOD, 0.45, y * 7);
    wraps(P, deep, -0.07, 5, 0.03, 0.03);
    for (let i = 0; i < 3; i++) P.tube([[0.02, 0.77 - i * 0.02, 0.028, 0.009, 0.004], [0.05 + i * 0.025, 0.56 - i * 0.08, 0.05, 0.003]], 3, 0x767c84, WRAP);
    return 1.0;
  },
  (P, foot) => { // starwood: a straight midnight shaft carrying an open hexagon with long brass points
    const c = 0x2e3862, brass = 0x9a884c;
    limb(P, [[0, foot + 0.1, 0, 0.024], [0, 0.78, 0, 0.026]], c, WOOD, 6);
    shoe(P, foot, brass, 0.03);
    for (const y of [-0.45, 0.4, 0.66]) ring(P, y, 0.032, 0.024, brass, IRON, 6);
    wraps(P, 0x171a2a, -0.08, 5, 0.032, 0.029);
    const hex = ngon(6, 0.14, 0.15, Math.PI).map(([u, v]) => [u, 0.99 + v]);
    for (let i = 0; i < 6; i++) { const a = hex[i], b = hex[(i + 1) % 6]; P.tube([[a[0], a[1], 0, 0.024], [b[0], b[1], 0, 0.024]], 4, c, WOOD); }
    for (let i = 1; i < 6; i++) { const [x, y] = hex[i], top = i === 3; P.spike([x, y, 0], [x * (top ? 1 : 1.75), 0.99 + (y - 0.99) * (top ? 2.1 : 1.65), 0], 0.028, brass, IRON); }
    for (const [x, y] of hex) P.lump([x, y, 0], 0.024, 0.024, 0.028, brass, IRON, 0.1, 1);
    limb(P, [[0, 0.76, 0, 0.038], [0, 0.85, 0, 0.022]], brass, IRON);
    return 0.99;
  },
  (P, foot) => { // celestial bough: three boughs braided into one, splaying to a tall open crown inlaid with light
    const c = 0x54342c, pale = 0x7a5648, lit = 0x31527a;
    for (let k = 0; k < 3; k++) {
      const a0 = k * 2.094, pts = [];
      for (let i = 0; i <= 12; i++) { const y = foot + i / 12 * (0.76 - foot), a = a0 + i * 0.62; pts.push([Math.cos(a) * 0.019, y, Math.sin(a) * 0.019, i ? 0.015 : 0.008]); }
      limb(P, pts, k ? c : pale, WOOD, 5);
      const a = a0 + 1.2, ux = Math.cos(a), uz = Math.sin(a);
      limb(P, [[ux * 0.02, 0.76, uz * 0.02, 0.022], [ux * 0.12, 0.9, uz * 0.12, 0.022], [ux * 0.15, 1.08, uz * 0.15, 0.018], [ux * 0.09, 1.24, uz * 0.09, 0.014], [ux * 0.11, 1.38, uz * 0.11, 0.002]], k ? c : pale, WOOD, 5);
      limb(P, [[ux * 0.145, 1.0, uz * 0.145, 0.012], [ux * 0.23, 1.08, uz * 0.23, 0.002]], pale, WOOD, 4);
      P.tube([[ux * 0.135, 0.98, uz * 0.135, 0.001], [ux * 0.135, 1.07, uz * 0.135, 0.0035], [ux * 0.11, 1.15, uz * 0.11, 0.001]], 3, lit, GLOW(0.6));
    }
    ring(P, 0.76, 0.045, 0.05, 0x8a7a52);
    wraps(P, 0x241612, -0.08, 5, 0.032, 0.039);
    ring(P, foot + 0.05, 0.028, 0.08, 0x8a7a52);
    return 1.03;
  },
];

/* ---------- orbs ---------- */
const facet = (P, pts, sides, col, k, opt) => P.tube(pts, sides, col, GLOW(k), opt);
const ORB = {
  fire(P) { // a cracked live coal with tongues climbing off it
    P.lump([0, -0.005, 0], 0.056, 0.05, 0.056, 0x2a0e08, GLOW(0.3), 0.4, 3);
    for (const [x, z, h, r] of [[0, 0, 0.14, 0.038], [0.038, 0.02, 0.085, 0.022], [-0.035, -0.015, 0.1, 0.024], [-0.008, 0.038, 0.07, 0.02]]) facet(P, [[x, 0.012, z, r], [x * 1.3, 0.012 + h * 0.55, z * 1.3, r * 0.55], [x * 0.5, 0.012 + h, z * 0.5, 0.002]], 4, 0x8e2c0a, 0.7);
    for (const [x, y, z] of [[0.052, -0.01, 0.022], [-0.04, 0.02, 0.04], [-0.02, -0.035, -0.045], [0.035, 0.025, -0.04]]) P.lump([x, y, z], 0.017, 0.017, 0.017, 0xa8480e, GLOW(0.8), 0.3, x * 90);
  },
  water(P) { // one heavy drop, full below and drawn to a point
    facet(P, [[0, -0.078, 0, 0.022], [0, -0.055, 0, 0.066], [0, -0.012, 0, 0.078], [0, 0.04, 0, 0.052], [0, 0.085, 0, 0.022], [0, 0.135, 0, 0.002]], 8, 0x123a42, 0.4);
    facet(P, [[0.03, -0.045, 0.056, 0.006], [0.044, -0.005, 0.064, 0.017], [0.025, 0.035, 0.046, 0.005]], 4, 0x2c5a60, 0.5);
    P.lump([-0.085, -0.05, 0.02], 0.017, 0.022, 0.017, 0x17444c, GLOW(0.4), 0, 1);
    P.lump([0.078, 0.055, -0.02], 0.012, 0.016, 0.012, 0x17444c, GLOW(0.4), 0, 2);
  },
  air(P) { // a pale wisp inside two tilted rings: more gap than matter
    for (const [r, tilt, col] of [[0.096, 0.5, 0x5c615f], [0.07, -0.9, 0x74787a]]) {
      const pts = ngon(12, r).map(([u, v]) => [u, v * Math.sin(tilt), v * Math.cos(tilt)]);
      for (let i = 0; i < 12; i++) if (i % 6 !== 5) facet(P, [[...pts[i], 0.008], [...pts[(i + 1) % 12], i % 6 === 4 ? 0.002 : 0.008]], 4, col, 0.35);
    }
    facet(P, [[-0.035, -0.06, 0.01, 0.002], [0.02, -0.025, 0, 0.016], [-0.012, 0.015, -0.01, 0.026], [0.015, 0.048, 0, 0.012], [-0.005, 0.085, 0.01, 0.002]], 5, 0x8a8e8a, 0.42);
  },
  earth(P) { // a knot of rough crystal grown out of dark rock
    P.lump([0, -0.03, 0], 0.062, 0.042, 0.062, 0x3a2c1c, GLOW(0.08), 0.45, 6);
    for (const [x, y, z, r] of [[0, 0.12, 0, 0.036], [0.085, 0.055, 0.015, 0.026], [-0.07, 0.07, -0.02, 0.028], [0.015, 0.04, 0.082, 0.02], [-0.03, 0.01, -0.085, 0.022], [-0.075, -0.055, 0.03, 0.016]]) {
      facet(P, [[x * 0.2, y * 0.15 - 0.02, z * 0.2, r], [x * 0.75, y * 0.72, z * 0.75, r * 1.05], [x, y, z, 0.002]], 5, y > 0.06 ? 0x34461f : 0x26341a, 0.2);
    }
  },
};
const orbGeos = {};
/** The geometry of an element's orb, centred on its socket; shared and never freed. */
export function orbGeo(el) {
  if (!ORB[el]) return null;
  if (!orbGeos[el]) { const P = pack([0, 0, 0], 0.12); ORB[el](P); orbGeos[el] = P.build(); }
  return orbGeos[el];
}
/* how each element stirs: fire flickers, water sags and fills, air spins, earth turns slowly */
export function stirOrb(o, t) {
  switch (o.userData.el) {
    case 'fire': o.rotation.y = t * 1.7; o.scale.set(1 + Math.sin(t * 13) * 0.05, 1 + Math.sin(t * 9.1) * 0.14 + Math.sin(t * 17) * 0.07, 1 + Math.cos(t * 11) * 0.05); break;
    case 'water': { const k = Math.sin(t * 2.6) * 0.09; o.scale.set(1 + k, 1 - k * 1.3, 1 + k); o.rotation.y = t * 0.5; break; }
    case 'air': o.rotation.set(Math.sin(t * 1.3) * 0.4, t * 4.2, Math.cos(t * 1.7) * 0.3); break;
    default: o.rotation.y = t * 0.7;
  }
}
function animate() { stirOrb(this, performance.now() / 1000); }

/** Handled, rained-on wood: every colour is dimmed and pulled toward grey, once, as the staff is built. */
function weather(g) {
  const c = g.attributes.color.array;
  for (let i = 0; i < c.length; i += 3) {
    if (g.attributes.surf && g.attributes.surf.array[i] >= 1) continue; // inlaid light keeps its colour
    const l = c[i] * 0.3 + c[i + 1] * 0.55 + c[i + 2] * 0.15;
    for (let k = 0; k < 3; k++) c[i + k] = (c[i + k] + (l - c[i + k]) * 0.18) * 0.74;
  }
}
export const staffScale = (tier) => 1 + (tier - 1) * 0.018;
const staffGeos = new Map();
/** The geometry of a staff (piece `staff` or `staff_<element>`), or null if the piece is not one. */
export function staffGeo(piece, tier) {
  if (!piece || !piece.startsWith('staff')) return null;
  const t = Math.max(1, Math.min(8, tier || 1));
  let g = staffGeos.get(t);
  if (!g) {
    const P = pack([0, 0, 0], 0.09);
    const head = STAFF[t](P, -FOOT / staffScale(t)); // the game scales higher tiers up: the foot stays on the floor
    staffGeos.set(t, g = P.build());
    g.userData = { head };
    weather(g);
  }
  return g;
}
/** Sockets the element's orb into a held staff and marks the mesh as one (for the carry and cast poses). */
export function fitStaff(mesh, look, material) {
  if (look?.family === 'fair' && look.piece === 'staff_candy') { mesh.userData.staff = true; return mesh; }
  if (!look?.piece?.startsWith('staff') || look.family !== 'wood') return mesh;
  mesh.userData.staff = true;
  const el = look.piece.split('_')[1], geo = orbGeo(el);
  if (geo) {
    const o = new THREE.Mesh(geo, material);
    o.position.y = mesh.geometry.userData.head;
    // culled and hidden with the staff, not as the small thing it is
    o.userData = { el, rad: 1, cast: false };
    o.onBeforeRender = animate;
    mesh.add(o);
  }
  return mesh;
}
