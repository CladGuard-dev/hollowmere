// What each pack icon is a picture of. Weapons and armour are the game's own geometry (models/gear), worn by
// nobody; everything else is modelled here with the same kit, so the whole pack is lit and outlined alike.
// Nothing here draws: a model comes back as one geometry already turned to face the camera (which looks down
// -z), with its bounds. icons.js photographs it. Runs under node for the tests.
import { expansionArt } from './expansion-art.js';
import { wareArt } from './ware-art.js';
import { jewelArt } from './jewel-art.js';
import { relicGeo } from './models/gear/relic.js';
import { scytheGeo } from './models/gear/scythe.js';
import { whipStill, partStill, SEGMENTS, TOP } from './models/gear/whip.js';
import { ARMOUR } from './models/gear/index.js';
import { meleeGeo, thrownGeo, MELEE_PIECES } from './models/gear/melee.js';
import { rangedGeo, shaft, quiver, WOOD_LOOK, RANGED_PIECES } from './models/gear/ranged.js';
import { staffGeo, orbGeo } from './models/gear/staves.js';
import { weapon as fairWeapon, candy, star } from './models/gear/fair.js';
import { metalOf } from './models/gear/tiers.js';
import { hideOf } from './models/gear/hide.js';
import { fabricOf } from './models/gear/fabric.js';
import { STEEL, EDGE, DEEP, WRAP, RAG, rivet, bevel, faceZ, ngon } from './models/gear/forge.js';
import { gearContext, trunkRings, shoulderX } from './models/figure.js';
import { pack, dye, tone, GLOW, HIDE, CLOTH, FUR, HORN, WET, PLATE } from './models/kit.js';
import { builder } from './models/natkit.js';
import { ORE } from './models/rocks.js';
import { wornColours, hex } from './gear-art.js';

const RAD = Math.PI / 180, SIDES = [-1, 1];
const WOOD = 0x6a4a30, DARKWOOD = 0x3e2c1e, CORD = 0x8a7450, BONE = 0xbcae8a, IRON = 0x74787e, PARCH = 0xb7a67e, LEAF = 0x55663a, LEATHER = 0x5a3c26;

/* ---------- gathering triangles ---------- */
function soup() {
  const p = [], c = [], s = [];
  const api = {
    p, c, s,
    /** Copies a kit geometry, moved by f(x, y, z) -> [x, y, z]; `lift` multiplies its own light. */
    add(g, f, lift = 1) {
      const P = g.attributes.position.array, C = g.attributes.color.array, S = g.attributes.surf.array;
      for (let i = 0; i < P.length; i += 3) {
        p.push(...(f ? f(P[i], P[i + 1], P[i + 2], S[i + 1] > 0.15) : [P[i], P[i + 1], P[i + 2]]));
        c.push(C[i], C[i + 1], C[i + 2]);
        s.push(S[i], S[i + 1], S[i + 2] * lift);
      }
      return api;
    },
    /** A part written with the kit, then moved as one. */
    part(draw, f, light = 1) {
      const P = pack([0, 0, 0]);
      draw(P);
      if (P.empty) return api;
      const g = P.build();
      api.add(g, f);
      if (light !== 1) for (let i = api.c.length - g.attributes.color.array.length; i < api.c.length; i++) api.c[i] *= light;
      g.dispose();
      return api;
    },
  };
  return api;
}
const turnX = (a) => { const k = Math.cos(a), n = Math.sin(a); return ([x, y, z]) => [x, y * k - z * n, y * n + z * k]; };
const turnY = (a) => { const k = Math.cos(a), n = Math.sin(a); return ([x, y, z]) => [x * k + z * n, y, z * k - x * n]; };
const turnZ = (a) => { const k = Math.cos(a), n = Math.sin(a); return ([x, y, z]) => [x * k - y * n, x * n + y * k, z]; };
const shift = (dx, dy, dz) => ([x, y, z]) => [x + dx, y + dy, z + dz];
/** Steps applied in order, as a mover for soup.add. */
const chain = (...steps) => (x, y, z) => steps.reduce((v, f) => f(v), [x, y, z]);

/**
 * Turns the soup to the camera (yaw, then tip towards the viewer, then roll on screen, in degrees) and
 * measures it. `inner` dims the insides of hollow things, so an empty helm reads as empty.
 */
function frame(Q, [yaw = 0, pitch = 0, roll = 0] = [], inner = 1, fill = 1) {
  const f = chain(turnY(yaw * RAD), turnX(pitch * RAD), turnZ(roll * RAD)), p = Q.p, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3) {
    const v = f(p[i], p[i + 1], p[i + 2]);
    for (let k = 0; k < 3; k++) { p[i + k] = v[k]; if (v[k] < min[k]) min[k] = v[k]; if (v[k] > max[k]) max[k] = v[k]; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Q.c, 3));
  geo.setAttribute('surf', new THREE.Float32BufferAttribute(Q.s, 3));
  geo.computeVertexNormals();
  return { geo, min, max, inner, fill, tris: p.length / 9 };
}

/* ---------- worn gear, with nobody in it ---------- */
function armour(look, slot, tint) {
  const w = wornColours(look, slot), G = ARMOUR[look.family], x = gearContext({ [slot]: w }), Q = soup(), E = x.SHOULDER_Y - x.ELBOW;
  let view, inner = 1;
  // Light metal limbs are leather and cloth with small guards, the same in every tier but for those guards. So the
  // guards are turned to the front, drawn larger than life and given more of their metal's colour.
  const guards = look.family === 'metal' && !w.heavy && ['legs', 'hands', 'feet'].includes(slot) && !tint;
  const lit = guards && w.tier === 8; // voidalloy's seam, which its heavy pieces wear, tells it from black steel
  const seam = (P, pts) => P.tube(pts.map((v) => [...v, 0.009]), 4, metalOf(8).glow, GLOW(2.4));
  if (slot === 'head') {
    Q.part((P) => G.head(P, w, x));
    view = [-28, 12]; inner = 0.3;
  } else if (slot === 'body') {
    const u = G.under(w, 'body'), rings = trunkRings(), top = rings[rings.length - 1];
    Q.part((P) => {
      if (u.grain) P.grain = u.grain;
      P.tube(rings, 8, u.col, u.surf, { capB: false });
      P.grain = 0.09;
      P.tube([[0, top[1] - 0.002, top[2], top[3], top[4]], [0, top[1], top[2], 0.002]], 8, 0x0e0b09, CLOTH, { capA: false });
      G.body(P, w, x);
      for (const s of SIDES) G.hips(P, w, s, x);
    });
    // the sleeves, held a little away from the sides so the shoulders and arms have their own outline
    for (const s of SIDES) {
      const ax = s * shoulderX(false), U = pack(), F = pack(), Y = x.SHOULDER_Y;
      U.tube([[ax - s * 0.016, Y + 0.031, 0, 0.05, 0.058], [ax, Y - 0.008, 0, 0.066, 0.07], [ax + s * 0.004, Y - 0.11, 0, 0.059], [ax, E - 0.012, 0, 0.047]], 8, u.col, u.surf, { capB: false });
      F.tube([[ax, E + 0.025, 0, 0.046], [ax, E - 0.07, 0, 0.052], [ax, E - 0.2, 0.004, 0.036]], 8, u.col, u.surf, { capB: false });
      G.arm(U, F, w, s, ax, x, false);
      for (const P of [U, F]) if (!P.empty) Q.add(P.build(), chain(shift(-ax, -x.SHOULDER_Y, 0), turnZ(s * 9 * RAD), shift(ax + s * 0.012, x.SHOULDER_Y, 0)));
    }
    view = [-20, 8]; inner = 0.4;
  } else if (slot === 'legs') {
    const u = G.under(w, 'leg'), Y = x.HIP_Y, K = Y - x.KNEE, robe = look.family === 'fabric' && !look.heavy;
    for (const s of SIDES) Q.part((P) => {
      const cx = s * 0.095;
      if (!robe) {
        P.tube([[cx, Y + 0.02, 0, 0.082], [cx, Y - 0.2, 0.004, 0.077], [cx, K - 0.01, 0, 0.056]], 8, u.col, u.surf, { capA: false, capB: false });
        P.tube([[cx, K + 0.02, 0, 0.056], [cx, K - 0.1, -0.006, 0.064], [cx, K - 0.34, -0.002, 0.043]], 8, u.col, u.surf, { capA: false });
      }
      P.tube([[0, 0.93, 0, 0.146, 0.104], [0, 0.995, 0, 0.15, 0.11]], 10, tone(u.col, 0.7), HIDE, { capA: false, capB: false });
      G.legs(P, P, w, s, x, 1);
      if (lit) seam(P, [[cx, x.KNEE - 0.08, 0.098], [cx, x.KNEE - 0.28, 0.092]]);
    }, (a, b, c, metal) => {
      const cx = s * 0.095, knee = x.KNEE + 0.12;
      // the bare thigh is shortened so the knee and shin fill the picture
      if (guards && b > knee) b = knee + (b - knee) * 0.35;
      else if (guards && metal) { a = cx + (a - cx) * 1.45; c *= 1.3; }
      return [(a + s * 0.008) * 1.3, Y + (b - Y) * 0.74, c * 1.2];
    });
    view = [guards ? -8 : -22, 8]; inner = 0.4;
  } else if (slot === 'hands') {
    const moveHand = (s) => {
      const place = chain(shift(-s * shoulderX(false), 0, 0),
        // the hand itself is small beside its cuff, so it is drawn larger than life
        ([a, b, c]) => (b < E - 0.235 ? [a * 1.55, E - 0.235 + (b - E + 0.235) * 1.5, c * 1.55] : [a, b, c]),
        // backs of both hands to the front, side by side on the slant
        shift(0, -(E - 0.22), 0), turnY(-s * 84 * RAD), turnZ(Math.PI + 30 * RAD), shift(s * 0.07, s * 0.043, s * 0.02));
      const ax = s * shoulderX(false);
      return (a, b, c, metal) => (guards && metal ? place(ax + (a - ax) * 1.22, b, c * 1.4) : place(a, b, c));
    };
    for (const s of SIDES) Q.part((P) => {
      const ax = s * shoulderX(false), hc = G.handTone(w), hk = w.heavy ? 1.22 : 1.1;
      if (!w.heavy) { // the glove itself, as figure.js writes a hand
        P.box(0.042 * hk, 0.068 * hk, 0.062 * hk, [ax, E - 0.268, 0.008], hc, HIDE, null, 1, 0.85);
        P.box(0.04 * hk, 0.04 * hk, 0.042 * hk, [ax - s * 0.006, E - 0.315, 0.02], tone(hc, 0.86), HIDE, [-0.35, 0, 0]);
        P.box(0.022 * hk, 0.052 * hk, 0.024 * hk, [ax - s * 0.02, E - 0.272, 0.042], hc, HIDE, [0.35, 0, -s * 0.2]);
      }
      G.hands(P, w, s, ax, x);
      if (lit) seam(P, [[ax + s * 0.082, E - 0.21, 0.003], [ax + s * 0.082, E - 0.09, 0.003]]);
    }, moveHand(s));
    view = [0, 12]; inner = 0.45;
  } else if (slot === 'feet') {
    for (const s of SIDES) {
      const cx = s * 0.095, K = x.KNEE, place = chain(shift(-cx, 0, 0), turnY((w.heavy ? -46 : guards ? -20 : -34) * RAD), shift(s * 0.078, s * -0.012, s * 0.07));
      Q.part((P) => {
        G.feet(P, w, s, x, 1);
        if (lit) { seam(P, [[cx, K - 0.3, 0.084], [cx, K - 0.39, 0.078]]); seam(P, [[cx, K - 0.393, 0.075], [cx, K - 0.393, 0.2]]); }
      }, (a, b, c, metal) => (guards && metal ? place(cx + (a - cx) * 1.3, b, c * 1.18) : place(a, b, c)), 1.2);
    }
    view = [0, guards ? 32 : 22]; inner = 0.45;
  } else if (slot === 'offhand') {
    Q.part((P) => G.shield(P, w, -shoulderX(false), x));
    view = [look.family === 'fabric' && !look.heavy ? 62 : 68, 6, look.family === 'fabric' && !look.heavy ? -8 : 0];
  } else {
    if (w.quiver) {
      Q.part((P) => quiver(P, { back: w }, x, { straps: false }), (a, b, c) => [a * 1.5, b, c * 1.5]);
      view = [158, 6, -22];
    } else {
      Q.part((P) => G.cape(P, w, x), (a, b, c) => [a * 1.35, b, c * 1.35]);
      view = [150, 8];
    }
  }
  if (tint) dyeSoup(Q, tint);
  if (guards) liftMetal(Q, w.tier);
  // fabric boots and gloves are the same brown leather in every tier: they take a wash of their cloth's colour
  if (look.family === 'fabric' && (slot === 'feet' || (slot === 'hands' && !w.heavy))) wash(Q, fabricOf(w.tier).cloth, 0.55);
  // the two weights of one slot are sometimes cut alike: the light one is then also drawn smaller
  const small = !look.heavy && ['legs', 'hands', 'feet', 'offhand', 'back'].includes(slot) && !w.quiver && !guards; // guards are framed close
  return frame(Q, view, inner, small ? (slot === 'hands' ? 0.93 : 0.86) : 1);
}
const linear = (colour) => [16, 8, 0].map((k) => (((colour >> k) & 255) / 255) ** 2.2);
const luma = (c, i) => c[i] * 0.3 + c[i + 1] * 0.59 + c[i + 2] * 0.11;
// per tier, [colour, light]: enough to tell bronze from gold and black steel from gloomstone, without going bright
const LIFT = [null, [1.3, 1.3], [1.15, 0.95], [0.9, 1.35], [1, 0.75], [1.5, 1.2], [1.25, 1.3], [2.3, 1.2], [1.3, 0.95]];
/** More of the tier's colour in the metal, and less light on everything that is not metal. */
function liftMetal({ c, s }, tier) {
  const [sat, light] = LIFT[tier];
  for (let i = 0; i < c.length; i += 3) {
    if (s[i + 2] > 1) continue; // lit seams stay as they are
    const metal = s[i + 1] > 0.15, l = luma(c, i);
    for (let k = 0; k < 3; k++) c[i + k] = metal ? Math.max(0, l + (c[i + k] - l) * sat) * light : c[i + k] * 0.7;
  }
}
/** Takes each colour part of the way to `colour`, keeping how light it was. */
function wash({ c }, colour, much) {
  const to = linear(colour), at = luma(to, 0) || 1;
  for (let i = 0; i < c.length; i += 3) {
    const l = luma(c, i);
    for (let k = 0; k < 3; k++) c[i + k] += (to[k] / at * l - c[i + k]) * much;
  }
}
/** Repaints a design in one colour, keeping its light and shade: the old offline kit has no tier of its own. */
function dyeSoup(Q, colour) {
  const to = [16, 8, 0].map((k) => (((hex(colour) >> k) & 255) / 255) ** 2.2), c = Q.c;
  for (let i = 0; i < c.length; i += 3) {
    const l = Math.min(2.2, (c[i] * 0.3 + c[i + 1] * 0.55 + c[i + 2] * 0.15) / 0.09);
    for (let k = 0; k < 3; k++) c[i + k] = to[k] * l * 0.42;
  }
}

/* ---------- weapons ---------- */
// Thin things are given more width than in the hand, or a blade is a hair at pack size. The swords share their
// outlines, so their length in the frame says which is which: [width, share of the frame].
const BLADE = { dagger: [1.3, 0.74], shortsword: [1.35, 0.87], longsword: [1.15, 1], twohander: [1.75, 1] };
function melee(piece, tier, tint) {
  const Q = soup(), g = meleeGeo(piece, tier), P = g.attributes.position.array;
  if (BLADE[piece]) {
    const [k] = BLADE[piece];
    Q.add(g, (x, y, z) => [x * k, y, z * k]);
  } else { // hafted: the haft is drawn short and stout, so that the head that names it has room
    let top = 0;
    for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
    const cut = top * 0.62;
    Q.add(g, (x, y, z) => (y > cut ? [x * 1.15, cut + (y - cut) * 1.15, z * 1.15] : [x * 1.35, cut + (y - cut) * 0.6, z * 1.35]));
  }
  g.dispose();
  if (tint) dyeSoup(Q, tint);
  return frame(Q, [piece === 'battleaxe' || piece === 'mace' ? 24 : 16, 8, -45], 1, BLADE[piece]?.[1]);
}
/* three blades fanned, as a pack of them is carried */
function thrown(piece, tier) {
  const Q = soup(), g = thrownGeo(piece, tier), wide = piece.startsWith('dart') ? 2.2 : 1.5;
  [-1, 0, 1].forEach((i) => Q.add(g, (x, y, z) => {
    const a = i * -0.34, u = x * wide, v = y + 0.16;
    return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), z * wide + i * 0.012];
  }));
  g.dispose();
  return frame(Q, [16, 8, -45]);
}
function ranged(piece, tier, great) {
  const Q = soup();
  if (piece === 'crossbow') {
    Q.add(rangedGeo(piece, tier, great)); // cached by the game: not ours to dispose
    return frame(Q, [0, 68, 136]);
  }
  const stout = piece === 'shortbow';
  Q.add(rangedGeo(piece, tier, great), (x, y, z) => [x * (stout ? 3 : 2.9), y, z * (stout ? 1.75 : 1.4)]);
  return frame(Q, [64, 4, -45], 1, stout ? 0.83 : 1);
}
function staff(piece, tier) {
  const Q = soup(), g = staffGeo(piece, tier), head = g.userData.head, orb = orbGeo(piece.split('_')[1]);
  // the head is what names a staff: the shaft below it is drawn short and stout so the head has room
  const cut = head - 0.3, place = (x, y, z) => (y < cut ? [x * 1.6, cut + (y - cut) * 0.2, z * 1.6] : [x * 1.3, y, z * 1.3]);
  Q.add(g, place);
  if (orb) Q.add(orb, (x, y, z) => [x * 1.7, head + y * 1.7, z * 1.7], 1.5);
  return frame(Q, [18, 8, -45]);
}

/* ---------- ammunition and tools of the trades ---------- */
function ammo(piece, tier) {
  const Q = soup(), bolt = piece === 'bolts';
  if (piece === 'arrowheads') {
    [[-0.075, -0.03, -14], [0, 0.035, 0], [0.075, -0.03, 14], [-0.038, -0.11, -36], [0.04, -0.115, 30]].forEach(([dx, dy, a], i) => Q.part((P) => shaft(P, tier, -0.1, 0, { vanes: 0 }), chain(([x, y, z]) => [x * 1.7, z + 0.05, y * 1.7], turnZ(a * RAD), shift(dx, dy, i * 0.01))));
    return frame(Q, [0, 10, 0]);
  }
  if (bolt) { // short, thick and laid side by side, where arrows are long and fanned
    [-1.5, -0.5, 0.5, 1.5].forEach((i) => Q.part((P) => shaft(P, tier, -0.2, 0.2, { bolt, vanes: 2 }),
      chain(([x, y, z]) => [x * 2.2, z, y * 2.2], turnY(20 * RAD), shift(i * 0.084, (i % 2 ? 1 : -1) * 0.025, Math.abs(i) * 0.01))));
    return frame(Q, [0, 8, -45], 1, 0.9);
  }
  [-1, 0, 1].forEach((i) => Q.part((P) => shaft(P, tier, -0.3, 0.3 + (i ? 0 : 0.03), { vanes: 3 }),
    chain(([x, y, z]) => [x * 2.3, z, y * 2.3], turnY(25 * RAD), turnZ(i * 9 * RAD), shift(i * 0.075, 0, i * 0.02))));
  return frame(Q, [0, 8, -45]);
}
/** A tool head of the metal it is made from, on a haft. `colour` overrides for the old offline tools. */
function tool(kind, tier, colour) {
  const m = metalOf(tier), face = colour ? hex(colour) : m.plate, edge = colour ? tone(hex(colour), 1.45) : m.edge, Q = soup();
  const lift = tone(face, 1.18);
  Q.part((P) => {
    P.tube([[0, -0.36, 0, 0.033], [0.008, 0, 0, 0.028], [0, 0.3, 0, 0.03]], 6, WOOD, HIDE);
    for (let i = 0; i < 4; i++) P.tube([[0, -0.31 + i * 0.04, 0, 0.038], [0, -0.287 + i * 0.04, 0, 0.038]], 6, m.strap, WRAP);
    const plate = (pts, th, c = [0, 0]) => bevel(P, pts, faceZ(0, 0, 0), th, { face: lift, edge, inset: 0.24, centre: c });
    const eye = () => P.tube([[0, 0.2, 0, 0.048], [0, 0.31, 0, 0.048]], 6, tone(face, 0.75), STEEL);
    if (kind === 'axe') { plate([[0.02, 0.315], [0.12, 0.34], [0.23, 0.39], [0.265, 0.27], [0.24, 0.12], [0.13, 0.19], [0.02, 0.2]], 0.026, [0.13, 0.26]); plate([[-0.02, 0.31], [-0.1, 0.3], [-0.1, 0.21], [-0.02, 0.2]], 0.03, [-0.06, 0.255]); eye(); }
    else if (kind === 'pickaxe') { for (const s of SIDES) plate([[0.02 * s, 0.32], [0.16 * s, 0.31], [0.34 * s, 0.17], [0.15 * s, 0.245], [0.02 * s, 0.215]], 0.028, [0.11 * s, 0.27]); eye(); }
    else { // harpoon: a barbed iron head and a line coiled below it
      plate([[-0.025, 0.28], [-0.095, 0.3], [-0.04, 0.4], [0, 0.56], [0.04, 0.4], [0.095, 0.3], [0.025, 0.28], [0, 0.35]], 0.022, [0, 0.41]);
      P.tube([[0, 0.24, 0, 0.042], [0, 0.34, 0, 0.034]], 6, tone(face, 0.75), STEEL);
      for (let i = 0; i < 3; i++) P.tube([[0, 0.14 + i * 0.03, 0, 0.042], [0, 0.155 + i * 0.03, 0, 0.042]], 7, CORD, WRAP);
      P.tube([[0.035, 0.15, 0.02, 0.008], [0.13, 0.04, 0.02, 0.008], [0.11, -0.1, 0.02, 0.008], [0.03, -0.16, 0.02, 0.008]], 4, CORD, WRAP);
    }
  }, (x, y, z) => [x, y, z]);
  if (tier === 8 && !colour) Q.part((P) => P.tube([[0, 0.02, 0.031, 0.006], [0, 0.19, 0.033, 0.006]], 3, m.glow, GLOW(2.2)));
  return frame(Q, [12, 8, -40]);
}
const HAND_TOOL = {
  net(P) {
    const hoop = ngon(10, 0.2, 0.2).map(([u, v]) => [u, v + 0.14]);
    hoop.forEach((a, i) => { const b = hoop[(i + 1) % 10]; P.tube([[a[0], a[1], 0, 0.022], [b[0], b[1], 0, 0.022]], 5, WOOD, HIDE); });
    for (let i = -3; i <= 3; i++) { const u = i * 0.052, h = Math.sqrt(Math.max(0.002, 0.04 - u * u)); P.tube([[u, 0.14 - h, 0, 0.006], [u * 0.8, 0.14, -0.08, 0.006], [u, 0.14 + h, 0, 0.006]], 3, 0xa9996f, WRAP); P.tube([[-h, 0.14 + u, 0, 0.006], [0, 0.14 + u * 0.8, -0.08, 0.006], [h, 0.14 + u, 0, 0.006]], 3, 0xa9996f, WRAP); }
    P.tube([[0, -0.06, 0, 0.027], [0, -0.36, 0, 0.032]], 6, DARKWOOD, HIDE);
  },
  rod(P, shaftCol = 0x8a6a40, fit = IRON, grip = LEATHER, thick = 1) {
    P.tube([[0, -0.42, 0, 0.028 * thick], [0, -0.1, 0, 0.022 * thick], [0.03, 0.22, 0, 0.016 * thick], [0.11, 0.46, 0, 0.009 * thick]], 6, shaftCol, HIDE);
    P.tube([[0, -0.4, 0, 0.038 * thick], [0, -0.22, 0, 0.034 * thick]], 6, grip, WRAP);
    P.tube([[-0.035, -0.14, 0.02, 0.045], [0.035, -0.14, 0.02, 0.045]], 8, fit, STEEL);
    P.tube([[0.11, 0.46, 0, 0.006], [0.2, 0.22, 0, 0.006], [0.2, -0.02, 0, 0.006]], 3, 0xc0b8a0, CLOTH);
    P.tube([[0.2, 0.06, 0, 0.004], [0.2, 0.01, 0, 0.038], [0.2, -0.04, 0, 0.004]], 6, 0x8e3a2a, HIDE);
    P.tube([[0.2, -0.04, 0, 0.007], [0.21, -0.11, 0, 0.007], [0.17, -0.12, 0, 0.007], [0.165, -0.08, 0, 0.003]], 4, IRON, EDGE);
  },
  tinderbox(P) {
    P.box(0.42, 0.14, 0.27, [0, -0.04, 0], 0x665c48, STEEL);
    P.box(0.36, 0.02, 0.21, [0, 0.035, 0], 0x17120d, CLOTH);
    for (let i = 0; i < 7; i++) P.spike([-0.12 + i * 0.033, 0.03, -0.05 + (i % 3) * 0.04], [-0.1 + i * 0.035, 0.12 + (i % 2) * 0.03, -0.02], 0.022, 0x8a6a3a, CLOTH);
    P.box(0.42, 0.03, 0.27, [0, 0.16, -0.19], 0x756a52, STEEL, [-1.15, 0, 0]);
    P.lump([0.09, 0.07, 0.04], 0.07, 0.045, 0.05, 0x3e4248, STEEL, 0.4, 3);
    for (const [a, b] of [[0.2, 0.2], [0.14, 0.24], [0.24, 0.12]]) P.lump([a, b, 0.04], 0.018, 0.018, 0.018, 0xc8742a, GLOW(1.6), 0.3, a * 40);
  },
  hammer(P) {
    P.tube([[0, -0.36, 0, 0.034], [0, 0.22, 0, 0.028]], 6, WOOD, HIDE);
    P.box(0.3, 0.13, 0.12, [0, 0.25, 0], 0x6e7278, STEEL);
    for (const s of SIDES) P.box(0.04, 0.15, 0.14, [s * 0.16, 0.25, 0], 0x8b8f94, EDGE);
    for (let i = 0; i < 4; i++) P.tube([[0, -0.3 + i * 0.045, 0, 0.04], [0, -0.275 + i * 0.045, 0, 0.04]], 6, LEATHER, WRAP);
  },
  knife(P) {
    bevel(P, [[-0.05, 0.02], [0.055, 0.02], [0.06, 0.24], [0.035, 0.36], [-0.01, 0.43], [-0.05, 0.3]], faceZ(0, 0, 0), 0.022, { face: 0x8a9096, edge: 0xc0c4c6 });
    P.box(0.14, 0.04, 0.06, [0, 0, 0], 0x8d7136, STEEL);
    P.tube([[0, -0.02, 0, 0.04, 0.03], [0.006, -0.14, 0, 0.048, 0.034], [-0.004, -0.27, 0, 0.038, 0.03]], 6, BONE, HORN);
    for (const y of [-0.08, -0.18]) rivet(P, [0, y, 0.038], 0.016, 0x8d7136);
  },
  needle(P) {
    P.tube([[0, -0.42, 0, 0.003], [0, -0.2, 0, 0.022], [0, 0.3, 0, 0.033]], 7, 0xc2b492, HORN);
    for (const s of SIDES) P.tube([[0, 0.29, 0, 0.026], [s * 0.042, 0.36, 0, 0.022], [0, 0.44, 0, 0.022]], 6, 0xc2b492, HORN);
    P.tube([[0, 0.36, 0.01, 0.014], [0.13, 0.36, 0.02, 0.014], [0.17, 0.18, 0.04, 0.014], [0.04, 0.06, 0.05, 0.014], [-0.1, -0.04, 0.03, 0.014], [-0.06, -0.2, 0, 0.014], [0.1, -0.26, 0, 0.012]], 5, 0x8a2e34, CLOTH);
  },
  chisel(P) {
    P.tube([[0, -0.34, 0, 0.05], [0, -0.26, 0, 0.06], [0, -0.04, 0, 0.042]], 8, WOOD, HIDE);
    for (const y of [-0.31, -0.045]) P.tube([[0, y - 0.015, 0, 0.064], [0, y + 0.015, 0, 0.06]], 8, 0x8d7136, STEEL);
    P.tube([[0, -0.02, 0, 0.03], [0, 0.24, 0, 0.028]], 6, 0x767b82, STEEL);
    bevel(P, [[-0.03, 0.22], [0.03, 0.22], [0.065, 0.36], [-0.065, 0.36]], faceZ(0, 0, 0), 0.02, { face: 0x8a9096, edge: 0xc4c8ca });
  },
};
Object.assign(HAND_TOOL, {
  tongs(P) {
    // two long iron reins crossing at a rivet, with hooked jaws
    for (const s of SIDES) {
      P.tube([[s * 0.11, -0.42, 0, 0.026], [s * 0.075, -0.16, 0, 0.024], [0, 0.1, s * 0.022, 0.03], [-s * 0.075, 0.24, s * 0.01, 0.028], [-s * 0.09, 0.35, 0, 0.024], [-s * 0.012, 0.45, 0, 0.018]], 6, 0x5c6066, STEEL);
      P.tube([[s * 0.11, -0.43, 0, 0.034], [s * 0.096, -0.33, 0, 0.033]], 6, LEATHER, WRAP);
    }
    P.tube([[0, 0.1, -0.055, 0.032], [0, 0.1, 0.055, 0.032]], 8, 0x8d7136, STEEL);
  },
  sickle(P) {
    P.tube([[0, -0.44, 0, 0.042], [0, -0.14, 0, 0.034]], 7, WOOD, HIDE);
    for (const y of [-0.4, -0.18]) P.tube([[0, y - 0.015, 0, 0.048], [0, y + 0.015, 0, 0.046]], 8, 0x8d7136, STEEL);
    // a broad hooked blade, sweeping up and round to a point
    const outer = [], inner = [], cx = 0.13, cy = 0.14;
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.05 - i / 8 * 1.12), w = 0.085 * (1 - i / 8.6); outer.push([cx + Math.cos(a) * 0.27, cy + Math.sin(a) * 0.27]); inner.push([cx + Math.cos(a) * (0.27 - w), cy + Math.sin(a) * (0.27 - w)]); }
    for (let i = 0; i < 8; i++) bevel(P, [outer[i], outer[i + 1], inner[i + 1], inner[i]], faceZ(0, 0, 0), 0.02, { face: 0x8a9096, edge: 0xc4c8ca });
    P.tube([[0, -0.16, 0, 0.03], [-0.13, 0.11, 0, 0.022]], 6, 0x767b82, STEEL);
  },
  awl(P) {
    // a fat wooden grip and a short square spike, over a scrap of hide
    P.lump([0.02, -0.25, 0], 0.085, 0.13, 0.085, WOOD, HIDE, 0.1, 5);
    P.tube([[0.02, -0.14, 0, 0.048], [0.02, -0.07, 0, 0.042]], 8, 0x8d7136, STEEL);
    P.tube([[0.02, -0.08, 0, 0.03], [0.02, 0.3, 0, 0.02], [0.02, 0.45, 0, 0.002]], 5, 0xa4aab0, EDGE);
  },
  shears(P) {
    for (const s of SIDES) {
      bevel(P, [[-s * 0.005, -0.02], [s * 0.075, 0.02], [-s * 0.11, 0.44], [-s * 0.075, 0.17]], faceZ(0, 0, s * 0.018), 0.018, { face: 0x8a9096, edge: 0xc4c8ca });
      P.tube([[0, 0, s * 0.012, 0.024], [s * 0.09, -0.17, s * 0.012, 0.022]], 6, 0x5c6066, STEEL);
      const loop = ngon(8, 0.085, 0.1).map(([u, v]) => [s * 0.13 + u, -0.27 + v]);
      loop.forEach((a, i) => { const b = loop[(i + 1) % 8]; P.tube([[a[0], a[1], s * 0.012, 0.022], [b[0], b[1], s * 0.012, 0.022]], 5, 0x5c6066, STEEL); });
    }
    P.tube([[0, 0, -0.04, 0.03], [0, 0, 0.04, 0.03]], 8, 0x8d7136, STEEL);
  },
});
const handTool = (kind) => frame(soup().part(HAND_TOOL[kind]), kind === 'tinderbox' ? [-28, 24] : [10, 8, kind === 'rod' ? -22 : kind === 'net' ? -40 : -45]);

/* The eight woods as the bank shows them: brighter than in the world, so that a rod is told apart at thumb size. */
const ROD_WOOD = [null, 0xc4ab7a, 0x8a5a28, 0xa0401e, 0x55443a, 0xb6c0c4, 0x86c4d4, 0x2c3c80, 0x6a2c20];
const ROD_GRIP = [null, 0x6a4a30, 0x9a6a34, 0x3e5a3a, 0x2a2a30, 0x2c5a9a, 0xb08a2a, 0x6a4a9a, 0x1fa8a8];
/** A fletched rod: the belt's picture, stouter, in its own wood with a coloured grip and a reel of the matching metal. */
const tierRod = (tier) => frame(soup().part((P) => HAND_TOOL.rod(P, ROD_WOOD[tier], tier > 1 ? metalOf(tier).edge : IRON, ROD_GRIP[tier], 1.6)), [10, 8, -22]);

/* ---------- raw materials ---------- */
const BARK = [null, 'plain', 'ridged', 'heart', 'banded', 'flecked', 'ghost', 'starry', 'seamed'];
function log(P, tier, from, to, r, seed) {
  const w = WOOD_LOOK[tier], bark = tier === 1 ? 0x8a7a5a : tier === 5 ? 0x6e7371 : tier === 6 ? 0x516c74 : w.wood, end = [null, 0xb8a272, 0x9a7040, 0xa8582e, 0x74543a, 0x877a5e, 0x728e93, 0x3e4a78, 0x6a3e2a][tier];
  const along = (f, out = 0) => from.map((v, i) => v + (to[i] - v) * f + (i === 1 ? out : 0));
  const sides = tier === 4 ? 5 : tier === 2 ? 9 : 8;
  P.tube([[...along(0), r], [...along(1), r * 0.92]], sides, bark, HIDE, { capA: false, capB: false });
  // sawn ends: bark rim, pale face, a ring and the heart
  for (const [f, d] of [[0, -1], [1, 1]]) {
    const at = (k) => along(f + d * k), k = f ? 0.92 : 1;
    [[1, end], [0.62, tone(end, 0.72)], [0.46, tone(end, 1.08)], [0.18, tone(end, 0.6)]].forEach(([q, col], n) => P.tube([[...at(n * 0.004), r * q * k], [...at(n * 0.004 + 0.004), 0.001]], sides, col, CLOTH, { capA: true, capB: false }));
  }
  const style = BARK[tier], top = (f, a) => { const p = along(f); return [p[0], p[1] + Math.cos(a) * r * 0.98, p[2] + Math.sin(a) * r * 0.98]; };
  if (style === 'plain') for (const a of [0.3, 1.4]) P.tube([[...top(0.08, a), 0.008], [...top(0.92, a + 0.15), 0.008]], 3, tone(bark, 0.7), HIDE);
  if (style === 'ridged') for (const a of [-0.4, 0.35, 1.1, 1.85]) P.tube([[...top(0.02, a), 0.022], [...top(0.5, a + 0.2), 0.02], [...top(0.98, a), 0.022]], 4, tone(bark, 0.66), HIDE);
  if (style === 'heart') for (const [f, a] of [[0.25, 0.5], [0.66, 1.2], [0.5, -0.1]]) P.lump(top(f, a), 0.07, 0.02, 0.03, 0xb08a62, HIDE, 0.35, seed + f * 9);
  if (style === 'banded') for (const f of [0.2, 0.5, 0.8]) P.tube([[...along(f - 0.035), r * 1.07], [...along(f + 0.035), r * 1.07]], sides, 0x80848a, STEEL, { capA: false, capB: false });
  if (style === 'flecked') for (let i = 0; i < 9; i++) P.box(0.05, 0.014, 0.02, top(0.08 + i * 0.105, ((i * 2.3 + seed) % 2.4) - 0.4), 0x2b2e2c, HIDE);
  if (style === 'ghost') { for (const [f, a] of [[0.28, 0.6], [0.72, 1.1]]) P.lump(top(f, a), 0.05, 0.028, 0.035, 0x7cc4dc, GLOW(0.9), 0.2, seed); P.tube([[...top(0.05, 1.7), 0.01], [...top(0.95, 0.2), 0.01]], 3, 0x9cc8d2, GLOW(0.35)); }
  if (style === 'starry') for (let i = 0; i < 8; i++) P.lump(top(0.08 + i * 0.12, ((i * 1.7 + seed) % 2.6) - 0.5), 0.022, 0.022, 0.022, 0xd8c47a, GLOW(0.7), 0.1, i);
  if (style === 'seamed') for (const a of [0.1, 1.3]) P.tube([[...top(0.04, a), 0.011], [...top(0.34, a + 0.5), 0.011], [...top(0.62, a - 0.1), 0.011], [...top(0.96, a + 0.3), 0.011]], 3, 0x5d8cc4, GLOW(1.5));
}
function material(piece, look) {
  const t = Math.max(1, Math.min(8, look.tier || 1)), Q = soup();
  if (piece === 'logs') {
    Q.part((P) => {
      log(P, t, [-0.34, 0, 0.11], [0.34, 0, 0.11], 0.13, 1);
      log(P, t, [-0.32, 0.02, -0.16], [0.32, 0.02, -0.16], 0.125, 2);
      log(P, t, [-0.31, 0.215, -0.02], [0.33, 0.215, -0.04], 0.118, 3);
    });
    return frame(Q, [42, 24, 4]);
  }
  if (piece === 'shafts') {
    const w = WOOD_LOOK[t], col = [null, 0xa8926a, 0x8a6236, 0x96482e, 0x66503e, 0x9aa09c, 0x86a8b2, 0x3a4470, 0x6a4030][t];
    Q.part((P) => {
      [[-0.09, 0], [-0.045, 0.05], [0, -0.01], [0.045, 0.045], [0.09, 0]].forEach(([x, z], i) => {
        const dy = (i % 2) * 0.05 - 0.025;
        P.tube([[x, -0.4 + dy, z, 0.024], [x, 0.4 + dy, z, 0.022]], 6, i % 2 ? tone(col, 0.82) : col, HIDE, { capA: false, capB: false });
        for (const s of SIDES) P.tube([[x, s * 0.4 + dy, z, 0.022], [x, s * 0.405 + dy, z, 0.001]], 6, tone(col, 1.35), CLOTH);
      });
      for (const y of [-0.17, 0.17]) for (let i = 0; i < 2; i++) P.tube([[0, y + i * 0.035 - 0.012, 0.02, 0.13, 0.065], [0, y + i * 0.035 + 0.012, 0.02, 0.13, 0.065]], 9, t >= 7 ? w.glow : w.wrap === 0x342418 ? CORD : w.tip, t >= 7 ? GLOW(0.4) : WRAP, { capA: false, capB: false });
    });
    return frame(Q, [14, 8, -45]);
  }
  if (piece === 'bar') {
    const m = metalOf(t), face = tone(m.plate, 1.18), edge = m.edge;
    Q.part((P) => {
      const ring = (y, a, b, x = 0) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [x + u, y, v]);
      const ingot = (x, y, z, rough) => {
        const lo = ring(y, 0.33, 0.16, x).map((p, i) => [p[0], p[1], p[2] + z + (rough && i % 2 ? 0.025 : 0)]), hi = ring(y + 0.15, 0.27, 0.11, x).map((p, i) => [p[0], p[1] + (rough && i === 1 ? -0.028 : 0), p[2] + z]);
        P.skin([lo, hi], (i, k) => (k % 2 ? face : tone(face, 0.86)), STEEL, { capA: true, capB: false });
        P.quad(hi[0], hi[1], hi[2], hi[3], tone(face, 1.1), STEEL, [x, y, z]);
        for (let k = 0; k < 4; k++) P.tube([[...hi[k], 0.012], [...hi[(k + 1) % 4], 0.012]], 4, edge, EDGE);
      };
      ingot(0, 0, 0.11, t === 1 || t === 7);
      ingot(-0.03, 0.155, -0.04, t === 1 || t === 7);
      // each metal is struck with its own mark
      const top = (u, v) => [-0.03 + u, 0.312, -0.04 + v], line = (a, b, col = m.deep, s = DEEP, r = 0.016) => P.tube([[...top(...a), r], [...top(...b), r]], 4, col, s);
      if (t === 1) { rivet(P, top(-0.11, 0), 0.04, m.patch, [0, 1, 0]); rivet(P, top(0.13, 0.03), 0.028, m.patch, [0, 1, 0]); }
      if (t === 2) { line([-0.1, -0.06], [-0.1, 0.06], 0xa88a50, EDGE); line([0, -0.06], [0, 0.06], 0xa88a50, EDGE); }
      if (t === 3) line([-0.15, 0], [0.15, 0]);
      if (t === 4) for (const u of [-0.13, 0, 0.13]) rivet(P, top(u, 0), 0.034, m.accent, [0, 1, 0]);
      if (t === 5) { line([-0.17, -0.05], [0.17, -0.05], 0xa8894a, EDGE); line([-0.17, 0.05], [0.17, 0.05], 0xa8894a, EDGE); }
      if (t === 6) { const d = [[-0.11, 0], [0, -0.07], [0.11, 0], [0, 0.07]]; d.forEach((a, i) => line(a, d[(i + 1) % 4], 0xc8a44a, EDGE)); }
      if (t === 7) for (const [u, v] of [[-0.14, 0], [0.02, -0.03], [0.14, 0.03]]) P.lump(top(u, v), 0.055, 0.04, 0.045, 0x77619e, STEEL, 0.5, u * 30);
      if (t === 8) { line([-0.2, -0.02], [-0.02, 0.03], m.glow, GLOW(2.4), 0.014); line([-0.02, 0.03], [0.2, -0.01], m.glow, GLOW(2.4), 0.014); }
    });
    return frame(Q, [34, 30, 6]);
  }
  if (piece === 'material' && look.family === 'hide') {
    const h = hideOf(t), face = tone(h.hide, 1.25);
    Q.part((P) => {
      const out = [[-0.11, 0.4], [0.11, 0.4], [0.14, 0.27], [0.36, 0.33], [0.4, 0.2], [0.23, 0.11], [0.22, -0.13], [0.38, -0.27], [0.3, -0.38], [0.12, -0.28], [0, -0.33], [-0.12, -0.28], [-0.3, -0.38], [-0.38, -0.27], [-0.22, -0.13], [-0.23, 0.11], [-0.4, 0.2], [-0.36, 0.33], [-0.14, 0.27]];
      bevel(P, out, faceZ(0, 0, 0), 0.035, { face, edge: h.trim, inset: 0.09, surf: HIDE, edgeSurf: HIDE, centre: [0, 0] });
      const z = 0.037;
      if (t === 1) for (const s of SIDES) P.tube([[s * 0.04, 0.3, z, 0.008], [s * 0.015, 0, z + 0.004, 0.012], [s * 0.05, -0.24, z, 0.006]], 3, h.deep, HIDE);
      if (t === 2) for (let r = 0; r < 4; r++) for (const u of [-0.12, 0, 0.12]) rivet(P, [u, 0.22 - r * 0.14, z], 0.028, 0x9298a0);
      if (t === 3 || t === 6) for (let i = 0; i < 22; i++) { const u = ((i * 37) % 11) / 11 * 0.36 - 0.18, v = 0.3 - (i / 22) * 0.56; P.spike([u, v, z - 0.01], [u * 1.15, v - 0.11, z + 0.045], 0.036, i % 3 ? h.fur2 || h.alt : h.fur || h.edge, FUR); }
      if (t === 4 || t === 5 || t === 7) { const sz = t === 7 ? 0.085 : t === 4 ? 0.055 : 0.07; for (let r = 0, v = 0.26; v > -0.24; r++, v -= sz * 1.35) for (let u = -0.14 + (r % 2) * sz * 0.6; u <= 0.15; u += sz * 1.45) bevel(P, t === 5 ? [[-sz * 0.8, sz * 0.6], [sz * 0.8, sz * 0.6], [0, -sz]] : ngon(t === 7 ? 6 : 8, sz * 0.72), faceZ(u, v, z + 0.005), 0.012, { face: (r + Math.round(u * 20)) % 2 ? tone(face, 1.2) : h.edge, edge: h.trim, surf: HORN, edgeSurf: HORN, one: true, dome: 0.012 }); }
      if (t === 6) for (const s of SIDES) P.tube([[s * 0.14, 0.28, z, 0.012], [s * 0.1, -0.22, z, 0.012]], 3, 0x6d6d80, HIDE);
      if (t === 8) { for (const s of SIDES) P.tube([[s * 0.05, 0.34, z, 0.012], [s * 0.16, 0.05, z, 0.012], [s * 0.07, -0.08, z, 0.012], [s * 0.14, -0.27, z, 0.008]], 4, h.glow, GLOW(1.7)); }
    });
    return frame(Q, [-14, 6, -8]);
  }
  const f = fabricOf(t);
  if (piece === 'material') {
    Q.part((P) => {
      const cloth = tone(f.cloth, 1.25);
      // a bolt on the slant, its end loosed and falling in folds
      P.tube([[-0.34, 0.1, 0, 0.14], [0.34, 0.1, 0, 0.14]], 11, cloth, CLOTH, { capA: false, capB: false });
      for (const s of SIDES) [[0.14, tone(cloth, 1.2)], [0.105, tone(cloth, 0.55)], [0.07, tone(cloth, 1.15)], [0.035, DARKWOOD]].forEach(([r, col], n) => P.tube([[s * (0.34 + n * 0.004), 0.1, 0, r], [s * (0.344 + n * 0.004), 0.1, 0, 0.001]], 11, col, CLOTH, { capB: false }));
      const at = (i, j) => [-0.29 + i * 0.092 + j * 0.025, [0.06, -0.14, -0.3][j] - (j === 2 && i % 2 ? 0.05 : 0), 0.14 + j * 0.02 + (i % 2 ? 0.045 : -0.02) * (j ? 1 : 0.2)];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) P.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), tone(cloth, i % 2 ? 0.8 : 1.1), CLOTH);
      for (let i = 0; i < 6; i++) P.tube([[...at(i, 2), 0.016], [...at(i + 1, 2), 0.016]], 4, f.trim, CLOTH);
      for (const x of [-0.22, 0.18]) P.tube([[x, 0.1, 0, 0.147], [x + 0.05, 0.1, 0, 0.147]], 11, f.trim, CLOTH, { capA: false, capB: false });
      if (t >= 3) bevel(P, ngon(t === 4 || t === 7 ? 4 : t === 5 ? 8 : t === 8 ? 3 : 6, 0.075), faceZ(-0.02, -0.12, 0.215), 0.012, { face: f.glow || f.edge, edge: f.trim, one: true });
    });
    return frame(Q, [-24, 14, 24]);
  }
  Q.part((P) => { // thread on a spool
    const th = tone(f.cloth, 1.4);
    for (const s of SIDES) P.tube([[0, s * 0.27, 0, 0.21], [0, s * 0.34, 0, 0.21]], 10, t >= 7 ? 0x33282a : 0x8a6440, HIDE);
    P.tube([[0, -0.27, 0, 0.12], [0, -0.14, 0, 0.165], [0, 0.14, 0, 0.165], [0, 0.27, 0, 0.12]], 10, th, CLOTH, { capA: false, capB: false });
    for (let i = -4; i <= 4; i++) P.tube([[0, i * 0.052 - 0.008, 0, 0.17], [0, i * 0.052 + 0.008, 0, 0.17]], 10, i % 2 ? tone(th, 0.66) : f.trim, CLOTH, { capA: false, capB: false });
    P.tube([[0.1, 0.1, 0.14, 0.014], [0.27, 0.02, 0.12, 0.014], [0.25, -0.2, 0.1, 0.014], [0.33, -0.36, 0.05, 0.012]], 4, f.glow || th, f.glow ? GLOW(1.4) : CLOTH);
    P.tube([[0, 0.34, 0, 0.05], [0, 0.345, 0, 0.001]], 8, 0x17100c, CLOTH);
  });
  return frame(Q, [0, 24, -18]);
}

/** Ore is the rock it is mined from, as it stands in the world, with less of the spoil round it. */
function ore(name) {
  const b = builder();
  ORE[name](b);
  const Q = soup();
  for (let i = 0; i < b.pos.length; i += 3) { Q.p.push(b.pos[i], b.pos[i + 1], b.pos[i + 2]); Q.c.push(b.col[i] * 0.78, b.col[i + 1] * 0.78, b.col[i + 2] * 0.78); Q.s.push(0.8, 0.05, name === 'void' || name === 'cobalt' ? 0.14 : 0.06); }
  return frame(Q, [28, 24]);
}
function orb(el) {
  const Q = soup();
  if (orbGeo(el)) Q.add(orbGeo(el), null, 1.8);
  else Q.part((P) => { // an orb not yet filled: clear, cold glass
    P.lump([0, 0, 0], 0.1, 0.1, 0.1, 0x8fa4ac, [0.3, 0.2, 0.12], 0.02, 1, 1);
    P.lump([-0.035, 0.04, 0.085], 0.026, 0.032, 0.012, 0xd6e2e6, GLOW(0.5), 0, 2);
  });
  // each orb sits in the same claw of old brass, so it reads as an orb and not a flame or a pebble
  Q.part((P) => {
    P.tube([[0, -0.15, 0, 0.066], [0, -0.115, 0, 0.038], [0, -0.09, 0, 0.055]], 8, 0x6e5c38, STEEL);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; P.tube([[Math.sin(a) * 0.045, -0.095, Math.cos(a) * 0.045, 0.014], [Math.sin(a) * 0.105, -0.05, Math.cos(a) * 0.105, 0.01], [Math.sin(a) * 0.102, -0.005, Math.cos(a) * 0.102, 0.002]], 4, 0x8d7136, EDGE); }
  });
  return frame(Q, [20, 12]);
}

/* ---------- food and the garden ---------- */
/** A fish lying nose to the left along x; `bend` puts a curve in its spine. */
function fishBody(P, { len, deep, thick, back, belly, fin, bend = 0, tail = 1, spots, bars, at = [0, 0, 0], eye = true }) {
  const [ox, oy, oz] = at, n = 9, profile = [0.12, 0.55, 0.85, 1, 0.95, 0.8, 0.56, 0.34, 0.22];
  const spine = (f) => [ox - len / 2 + f * len, oy + Math.sin(f * Math.PI * 1.9) * bend, oz];
  const rings = profile.map((k, i) => { const [x, y, z] = spine(i / (n - 1)); return Array.from({ length: 8 }, (_, j) => { const a = (j + 0.5) / 8 * Math.PI * 2; return [x, y + Math.cos(a) * deep * k, z + Math.sin(a) * thick * k]; }); });
  P.skin(rings, (i, k) => (k < 1 || k > 6 ? back : k === 1 || k === 6 ? tone(back, 1.2) : belly), WET);
  const [tx, ty] = spine(1), flat = (pts, col) => bevel(P, pts, faceZ(0, 0, oz), 0.01, { face: col, edge: tone(col, 1.3), surf: WET, edgeSurf: WET });
  flat([[tx - len * 0.04, ty], [tx + len * 0.17 * tail, ty + deep * 1.05 * tail], [tx + len * 0.09 * tail, ty], [tx + len * 0.17 * tail, ty - deep * 1.05 * tail]], fin);
  const [mx, my] = spine(0.55);
  flat([[mx - len * 0.12, my + deep * 0.8], [mx + len * 0.06, my + deep * 1.55], [mx + len * 0.14, my + deep * 0.7]], fin);
  flat([[mx, my - deep * 0.75], [mx + len * 0.1, my - deep * 1.4], [mx + len * 0.18, my - deep * 0.6]], fin);
  if (spots) for (let i = 0; i < 9; i++) { const f = 0.25 + i * 0.065, [x, y, z] = spine(f); P.lump([x, y + (i % 3 - 0.6) * deep * 0.35, z + thick * profile[Math.round(f * 8)] * 0.9], 0.022, 0.015, 0.012, spots, spots === 0x58c8c0 ? GLOW(1.5) : WET, 0.2, i); }
  if (bars) for (const f of [0.3, 0.45, 0.6, 0.74]) { const [x, y, z] = spine(f), k = profile[Math.round(f * 8)]; P.tube([[x - 0.035, y + deep * k * 0.75, z + thick * k * 0.86, 0.013], [x + 0.035, y - deep * k * 0.55, z + thick * k * 1.0, 0.013]], 3, bars, CLOTH); }
  if (eye) { const [x, y, z] = spine(0.13); P.lump([x, y + deep * 0.18, z + thick * 0.62], 0.027, 0.027, 0.015, 0xc4b884, WET, 0, 1); P.lump([x - 0.004, y + deep * 0.18, z + thick * 0.62 + 0.014], 0.012, 0.012, 0.008, 0x0c0a08, WET, 0, 2); }
  P.tube([[...spine(0.015), 0.006], [spine(0.11)[0], spine(0.11)[1] - deep * 0.3, oz + thick * 0.5, 0.008]], 3, tone(back, 0.5), CLOTH);
}
const FISH = {
  raw_minnow: { n: 2, len: 0.62, deep: 0.085, thick: 0.055, back: 0x4e6468, belly: 0xa6b0ac, fin: 0x6e7a74 },
  minnow: { n: 2, len: 0.62, deep: 0.085, thick: 0.055, back: 0x7a4a22, belly: 0xb88a48, fin: 0x6a3c1c, bars: 0x3a2010 },
  raw_pike: { len: 0.82, deep: 0.11, thick: 0.07, back: 0x47573a, belly: 0x9ca080, fin: 0x7a6a3a, spots: 0xbab87e },
  pike: { len: 0.82, deep: 0.11, thick: 0.07, back: 0x6e3c1c, belly: 0xb0793c, fin: 0x5a3018, bars: 0x2e180c },
  raw_tunny: { len: 0.7, deep: 0.19, thick: 0.095, back: 0x2e4458, belly: 0x93a2a8, fin: 0x8a7a40, tail: 1.15 },
  tunny: { len: 0.7, deep: 0.19, thick: 0.095, back: 0x5e2e22, belly: 0xa45e46, fin: 0x4a2a1a, bars: 0x2a140e, tail: 1.15 },
  raw_gravecarp: { len: 0.68, deep: 0.17, thick: 0.1, back: 0x3c3a2a, belly: 0x8c8466, fin: 0x55482c, spots: 0x1e1c14 },
  gravecarp: { len: 0.68, deep: 0.17, thick: 0.1, back: 0x5a3418, belly: 0x9a6a34, fin: 0x3e2410, bars: 0x241206 },
  raw_sturgeon: { len: 0.92, deep: 0.12, thick: 0.085, back: 0x3a424c, belly: 0xa8a89a, fin: 0x2a3038, spots: 0xc8c4ae, tail: 1.2 },
  sturgeon: { len: 0.92, deep: 0.12, thick: 0.085, back: 0x4a2a22, belly: 0xa0684a, fin: 0x341c14, spots: 0xc8a878, tail: 1.2 },
  raw_void_eel: { len: 0.9, deep: 0.095, thick: 0.07, back: 0x222c40, belly: 0x46586a, fin: 0x2a6a6a, bend: 0.14, tail: 0.6, spots: 0x58c8c0 },
  void_eel: { len: 0.9, deep: 0.095, thick: 0.07, back: 0x3a2430, belly: 0x8a5a4a, fin: 0x2a4a4a, bend: 0.14, tail: 0.6, bars: 0x1a0e10 },
  burnt_fish: { len: 0.74, deep: 0.12, thick: 0.07, back: 0x1e1a18, belly: 0x39332e, fin: 0x26201c, bars: 0x6e665c, eye: false },
};
function fish(key) {
  const k = FISH[key], Q = soup();
  Q.part((P) => {
    if (k.n === 2) { fishBody(P, { ...k, at: [-0.04, 0.085, -0.03] }); fishBody(P, { ...k, at: [0.06, -0.09, 0.04] }); } else fishBody(P, k);
    if (key === 'burnt_fish') for (const [x, y] of [[-0.06, 0.02], [0.12, -0.03]]) P.lump([x, y, 0.07], 0.022, 0.012, 0.01, 0xb0481c, GLOW(1.3), 0.4, x * 50);
  });
  return frame(Q, [8, 10, 34]);
}
const PRODUCE = {
  potato(P) {
    for (const [x, y, z, a, b, s] of [[-0.09, 0, 0.02, 0.19, 0.14, 4], [0.14, -0.05, 0.06, 0.14, 0.11, 9], [0.08, 0.13, -0.08, 0.13, 0.1, 2]]) {
      P.lump([x, y, z], a, b, b, 0x8e6c42, HIDE, 0.14, s, 1);
      for (let i = 0; i < 4; i++) P.lump([x + (i - 1.5) * a * 0.4, y + ((i * 7) % 3 - 1) * b * 0.4, z + b * 0.9], 0.014, 0.01, 0.01, 0x4a3420, HIDE, 0.2, i);
    }
  },
  cabbage(P) {
    P.lump([0, 0.02, 0], 0.22, 0.21, 0.21, 0x66804a, CLOTH, 0.1, 5, 1);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; P.lump([Math.sin(a) * 0.17, -0.1 + (i % 2) * 0.05, Math.cos(a) * 0.17], 0.15, 0.13, 0.09, i % 2 ? 0x47602e : 0x546c36, CLOTH, 0.3, i + 3); }
    for (const s of SIDES) P.tube([[s * 0.02, 0.22, 0.04, 0.009], [s * 0.11, 0.14, 0.17, 0.009], [s * 0.1, 0, 0.225, 0.005]], 3, 0x9aa878, CLOTH);
  },
  sweetcorn(P) {
    P.tube([[0, -0.28, 0, 0.07], [0, -0.14, 0, 0.115], [0, 0.14, 0, 0.105], [0, 0.34, 0, 0.03]], 9, 0x9a781e, HIDE);
    for (let r = 0; r < 9; r++) for (let i = -2; i <= 2; i++) { const a = i * 0.45 + (r % 2) * 0.2, q = 0.112 - Math.max(0, r - 6) * 0.022; P.lump([Math.sin(a) * q, -0.16 + r * 0.052, Math.cos(a) * q], 0.028, 0.027, 0.022, (r + i) % 3 ? 0xc49a2c : 0xb0831e, HIDE, 0.05, r * 7 + i); }
    for (const [a, h] of [[-1.5, 0.2], [1.5, 0.12], [-0.5, -0.06], [0.7, -0.1], [3.1, 0.24]]) P.tube([[0, -0.3, 0, 0.05, 0.02], [Math.sin(a) * 0.15, -0.14, Math.cos(a) * 0.15, 0.085, 0.022], [Math.sin(a) * 0.19, h, Math.cos(a) * 0.14, 0.004]], 5, a < 0 ? 0x6a7436 : 0x7c7c42, CLOTH);
  },
  pumpkin(P) {
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = Math.sin(a) * 0.13, z = Math.cos(a) * 0.13; P.tube([[x * 0.45, -0.17, z * 0.45, 0.04], [x * 1.25, -0.08, z * 1.25, 0.1], [x * 1.3, 0.07, z * 1.3, 0.1], [x * 0.5, 0.17, z * 0.5, 0.045]], 7, i % 2 ? 0x8a481a : 0x99561f, HIDE); }
    P.tube([[0, 0.14, 0, 0.05], [0.02, 0.24, 0, 0.032], [0.09, 0.29, 0, 0.026]], 5, 0x5a5a30, HIDE);
  },
  moonberry(P) {
    for (const [x, y, z, r] of [[-0.11, -0.02, 0.02, 0.1], [0.09, -0.05, 0.05, 0.11], [0, 0.11, 0, 0.095], [-0.01, -0.17, 0.04, 0.09], [0.14, 0.11, -0.04, 0.075], [-0.14, 0.14, -0.05, 0.07]]) {
      P.lump([x, y, z], r, r, r, 0x41366a, [0.35, 0.1, 0.18], 0.03, x * 30 + 5, 1);
      P.lump([x - r * 0.3, y + r * 0.4, z + r * 0.82], r * 0.2, r * 0.18, r * 0.1, 0xc8c4e0, GLOW(0.3), 0, 1);
    }
    P.tube([[0, 0.14, 0, 0.016], [0.02, 0.3, 0, 0.012]], 4, 0x4a3a26, HIDE);
    for (const s of SIDES) bevel(P, [[0, 0], [s * 0.1, 0.07], [s * 0.22, 0.04], [s * 0.12, -0.02]], faceZ(0.015, 0.23, 0), 0.012, { face: LEAF, edge: 0x7a8a50, surf: CLOTH, edgeSurf: CLOTH });
  },
};
const SEED = { potato: [0x7a5030, 0.058], cabbage: [0x6a8a46, 0.036], sweetcorn: [0xc49a2c, 0.046], pumpkin: [0xd2c8a0, 0.06], moonberry: [0x6a58b0, 0.038] };
function produce(piece, name) {
  const Q = soup();
  if (piece === 'produce') { Q.part(PRODUCE[name]); return frame(Q, [-18, 18]); }
  const [col, r] = SEED[name];
  Q.part((P) => { // an open seed sack, with a few spilt and a sprig of the crop's colour on the tie
    P.tube([[0, -0.25, 0, 0.2, 0.17], [0, -0.13, 0, 0.245, 0.2], [0, 0.06, 0, 0.19, 0.155], [0, 0.15, 0, 0.14, 0.115]], 9, 0x8c7450, CLOTH, { capB: false });
    P.tube([[0, 0.135, 0, 0.152, 0.126], [0, 0.205, 0, 0.19, 0.16]], 9, 0x9c845c, CLOTH, { capA: false, capB: false });
    P.tube([[0, 0.16, 0, 0.14, 0.115], [0, 0.161, 0, 0.001]], 9, 0x3a2e1e, CLOTH);
    P.tube([[0, 0.09, 0, 0.182, 0.15], [0, 0.125, 0, 0.17, 0.14]], 9, col, CLOTH, { capA: false, capB: false });
    const grain = (x, y, z, i) => {
      if (name === 'pumpkin') { P.lump([x, y, z], r * 0.75, r * 1.3, r * 0.45, i % 3 ? col : tone(col, 0.8), [0.6, 0, 0.14], 0.06, i, 1); return; }
      P.lump([x, y, z], r, r * 0.8, r * 0.85, i % 3 ? col : tone(col, 0.78), [0.6, 0, 0.14], 0.12, i);
      if (name === 'potato') P.spike([x, y + r * 0.6, z], [x + (i % 2 ? 0.025 : -0.02), y + r + 0.07, z + 0.01], 0.014, 0x788a48, CLOTH); // chitted
    };
    for (let i = 0; i < 11; i++) grain(((i * 5) % 7 - 3) * 0.033, 0.18 + (i % 3) * 0.022, ((i * 3) % 5 - 2) * 0.035, i);
    for (let i = 0; i < 4; i++) grain(0.17 + (i % 2) * 0.1, -0.24 + (i > 1 ? 0.012 : 0), 0.14 + (i % 3) * 0.045, i + 20);
  });
  return frame(Q, [-18, 26]);
}

/* ---------- the Solstice Fair's goods ---------- */
function fairIcon(key) {
  const Q = soup();
  if (key === 'candy_wrap') { // drawn shorter and stouter than it is carried, so the stripes and star read at pack size
    Q.part((P) => { candy(P, -0.42, 0.16, 0.062, 0.2); star(P, 0.45, 0.2, 0.235); }, chain(turnZ(-38 * RAD)));
    return frame(Q, [12, 8]);
  }
  if (key === 'holly_tube') {
    const g = fairWeapon('tube');
    Q.add(g, chain(turnZ(-42 * RAD)));
    return frame(Q, [20, 14]);
  }
  Q.part((P) => FAIR[key]?.(P));
  return frame(Q, [-18, 24]);
}
const ball = (P, p, r, col, surf = CLOTH) => P.lump(p, r, r, r, col, surf, 0.08, 5, 1);
const sack = (P, col, top) => {
  P.tube([[0, -0.24, 0, 0.17, 0.15], [0, -0.1, 0, 0.24, 0.2], [0, 0.08, 0, 0.17, 0.14]], 9, col, CLOTH, { capB: false });
  top(P);
};
const FAIR = {
  snowball_sack: (P) => sack(P, 0x7a6040, (Q) => { for (const [x, y, z] of [[-0.09, 0.11, 0.02], [0.08, 0.11, 0.04], [0, 0.19, -0.02], [0.02, 0.1, 0.11]]) ball(Q, [x, y, z], 0.08, 0xc6d4de); ball(Q, [0.27, -0.2, 0.1], 0.075, 0xc6d4de); }),
  festive_flour: (P) => sack(P, 0x9a8c6c, (Q) => { ball(Q, [0, 0.07, 0], 0.13, 0xd2cab2); Q.box(0.14, 0.08, 0.02, [0, -0.08, 0.2], 0x5a1a18, CLOTH); }),
  dried_currants: (P) => sack(P, 0x6a4a34, (Q) => { for (let i = 0; i < 16; i++) ball(Q, [((i * 7) % 9 - 4) * 0.028, 0.08 + (i % 3) * 0.025, ((i * 5) % 7 - 3) * 0.025], 0.036, i % 3 ? 0x3a1c2a : 0x572030); }),
  winter_apple(P) { ball(P, [0, -0.02, 0], 0.22, 0x7a2418, WET); P.tube([[0, 0.17, 0, 0.018], [0.03, 0.29, 0, 0.012]], 5, DARKWOOD, HIDE); P.lump([0.1, 0.25, 0], 0.09, 0.015, 0.05, LEAF, CLOTH, 0.2, 2, 0); },
  mince_pie(P) { pie(P, true); },
  half_mince_pie(P) { pie(P, false); },
  millers_loaf(P) {
    P.lump([0, -0.05, 0], 0.29, 0.17, 0.2, 0x8a5422, HIDE, 0.05, 3, 1);
    for (const x of [-0.12, 0, 0.12]) P.box(0.035, 0.03, 0.26, [x, 0.11 - Math.abs(x) * 0.25, 0], 0xc8964a, HIDE, [0, 0.5, 0]);
  },
  sourdough(P) {
    P.lump([0, -0.08, 0], 0.3, 0.12, 0.24, 0x6e4420, HIDE, 0.04, 5, 1);
    // floured crust, split by three slashes
    for (const x of [-0.11, 0, 0.11]) P.box(0.04, 0.025, 0.24 - Math.abs(x) * 0.5, [x, 0.045 - Math.abs(x) * 0.2, 0], 0xcdbb96, CLOTH, [0, 0.55, 0]);
  },
  mulled_ale(P) {
    P.tube([[0, -0.24, 0, 0.15], [0, 0.14, 0, 0.165]], 10, 0x6e4a2a, HIDE);
    P.tube([[0, 0.14, 0, 0.15], [0, 0.19, 0, 0.13]], 10, 0xc0b490, CLOTH);
    for (const y of [-0.16, 0.07]) P.tube([[0, y, 0, 0.168], [0, y + 0.035, 0, 0.168]], 10, IRON, STEEL, { capA: false, capB: false });
    P.tube([[0.16, 0.07, 0, 0.022], [0.28, 0.03, 0, 0.022], [0.28, -0.11, 0, 0.022], [0.15, -0.16, 0, 0.022]], 6, IRON, STEEL);
  },
  soul_wick(P) {
    P.tube([[0, -0.26, 0, 0.15], [0, -0.23, 0, 0.1], [0, 0.08, 0, 0.09]], 9, 0x8aa8b8, WET);
    for (const [x, h] of [[-0.085, 0.13], [0.06, 0.18], [0.02, 0.09]]) P.tube([[x, 0.07, 0.06, 0.026], [x, 0.07 - h, 0.08, 0.02]], 5, 0x8aa8b8, WET);
    P.tube([[0, 0.1, 0, 0.03], [0, 0.18, 0, 0.05], [0, 0.31, 0, 0.004]], 7, 0x9adcf0, GLOW(1.8));
  },
  cider_vial(P) {
    P.tube([[0, -0.25, 0, 0.12], [0, -0.16, 0, 0.19], [0, 0.02, 0, 0.14], [0, 0.1, 0, 0.055], [0, 0.22, 0, 0.055]], 10, 0xa85a18, [0.25, 0.1, 0.35]);
    P.tube([[0, 0.21, 0, 0.066], [0, 0.29, 0, 0.056]], 8, 0x7a5634, HIDE);
    for (const s of [-1, 1]) P.tube([[s * 0.05, -0.18, 0.17, 0.018], [s * 0.1, 0.02, 0.12, 0.018]], 5, 0x5a2a12, HIDE);
  },
  yule_cracker(P) {
    MISC.revel_cracker(P);
    for (const s of [-1, 1]) P.lump([s * 0.035, 0.035, 0.14], 0.045, 0.02, 0.012, 0x2c5234, CLOTH, 0.3, 4, 0);
  },
};
function pie(P, whole) {
  P.tube([[0, -0.14, 0, 0.19], [0, -0.04, 0, 0.26]], 12, 0x8a5a24, HIDE);
  P.tube([[0, -0.04, 0, 0.265], [0, 0.0, 0, 0.23], [0, 0.04, 0, 0.1]], 12, 0xb07c34, HIDE);
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; P.box(0.04, 0.02, 0.11, [Math.sin(a) * 0.055, 0.045, Math.cos(a) * 0.055], 0xd0a050, HIDE, [0, a, 0]); }
  if (!whole) { P.box(0.3, 0.07, 0.26, [0.15, -0.01, 0.13], 0x3a1620, WET, [0, 0.78, 0]); }
}

/* ---------- odds and ends ---------- */
function writRoll(P, band) {
  P.tube([[-0.34, 0, 0, 0.12], [0.34, 0, 0, 0.12]], 10, PARCH, CLOTH);
  for (const s of SIDES) P.tube([[s * 0.34, 0, 0, 0.075], [s * 0.39, 0, 0, 0.07]], 8, 0x8a744c, CLOTH);
  P.tube([[-0.055, 0, 0, 0.128], [0.055, 0, 0, 0.128]], 10, band, [0.45, 0.4, 0.2]);
  P.lump([0, -0.02, 0.135], 0.085, 0.085, 0.035, 0x8a2a22, WET, 0.25, 3, 1);
  for (const s of SIDES) P.box(0.04, 0.2, 0.015, [s * 0.04, -0.17, 0.11], 0x7a1f18, CLOTH, [0, 0, s * 0.3]);
}
const MISC = {
  /* a Revel Cracker: red foil pinched at both ends with gilt ties and a green paper badge */
  revel_cracker(P) {
    const at = (x) => [x * 0.94, x * 0.34], tube = (stops, col, surf = [0.42, 0.5, 0]) => P.tube(stops.map(([x, r]) => [...at(x), 0, r]), 9, col, surf, { capA: false, capB: false });
    tube([[-0.19, 0.115], [0.19, 0.115]], 0x8a1f1a);
    for (const s of [-1, 1]) {
      tube([[s * 0.19, 0.115], [s * 0.25, 0.042]], 0x8a1f1a);
      tube([[s * 0.245, 0.05], [s * 0.285, 0.05]], 0xc09a3c);
      tube([[s * 0.28, 0.042], [s * 0.4, 0.105]], 0x6e1815);
      tube([[s * 0.145, 0.121], [s * 0.175, 0.121]], 0xc09a3c);
    }
    tube([[-0.07, 0.122], [0.07, 0.122]], 0x1f4a2c);
    P.lump([0, 0, 0.125], 0.035, 0.035, 0.018, 0xd0aa44, [0.45, 0.4, 0.2], 0.1, 2, 0);
  },
  coins(P) {
    const coin = (x, y, z, i) => { const col = i % 3 ? 0xa8842e : 0x93702a; P.tube([[x, y, z, 0.13], [x, y + 0.04, z, 0.13]], 11, col, [0.45, 0.4, 0.2]); P.tube([[x, y + 0.041, z, 0.092], [x, y + 0.046, z, 0.088]], 11, 0xc4a04a, [0.45, 0.4, 0.2]); P.box(0.04, 0.012, 0.075, [x, y + 0.05, z], 0x6e5320, STEEL, [0, i, 0]); };
    for (let i = 0; i < 6; i++) coin(-0.12 + (i % 2) * 0.018, i * 0.05 - 0.15, -0.08, i);
    for (let i = 0; i < 3; i++) coin(0.15 - (i % 2) * 0.02, i * 0.05 - 0.15, 0.01, i + 1);
    coin(-0.03, -0.155, 0.2, 2);
    coin(0.22, -0.155, 0.22, 4);
  },
  gem(P) {
    P.lump([0, -0.14, 0], 0.22, 0.09, 0.18, 0x4a4640, HIDE, 0.4, 7);
    for (const [x, z, lx, h, r, col] of [[0, 0, 0.02, 0.3, 0.1, 0x2a6e62], [-0.13, 0.04, -0.12, 0.14, 0.07, 0x367e70], [0.13, 0.03, 0.11, 0.18, 0.065, 0x1f5850]])
      P.tube([[x, -0.14, z, r * 0.7], [x + lx * 0.6, h * 0.55, z, r], [x + lx, h, z, 0.004]], 5, col, [0.25, 0.25, 0.28]);
  },
  /* Royal Writs: rolled vellum under red wax. Thirty days carries a gilt band where fourteen has plain cord. */
  royal_writ_14d(P) { writRoll(P, 0x5a3a22); },
  royal_writ_30d(P) { writRoll(P, 0xc09a3c); },
  writ_shard(P) {
    P.lump([-0.05, 0, 0], 0.2, 0.22, 0.07, 0x7a1f18, WET, 0.5, 11, 1);
    P.lump([0.17, -0.12, 0.03], 0.08, 0.07, 0.05, 0x8a2a22, WET, 0.5, 4, 1);
    P.tube([[-0.14, 0.02, 0.075, 0.016], [-0.05, 0.11, 0.08, 0.016], [0.04, 0.01, 0.075, 0.016]], 4, 0xc09a3c, [0.45, 0.4, 0.2]);
  },
  letter(P) {
    P.box(0.62, 0.4, 0.04, [0, 0, 0], PARCH, CLOTH);
    for (const s of SIDES) P.tube([[s * 0.31, 0.2, 0.024, 0.009], [0, -0.03, 0.026, 0.009]], 3, 0x7a6a48, CLOTH);
    P.lump([0, -0.02, 0.035], 0.07, 0.07, 0.025, 0x8a2a22, WET, 0.25, 3, 1);
  },
  hearthstone(P) {
    P.lump([0, 0, 0], 0.26, 0.31, 0.17, 0x625a52, HIDE, 0.16, 8, 1);
    P.tube([[0, 0.15, 0.175, 0.022], [-0.1, -0.02, 0.19, 0.022], [0, -0.14, 0.18, 0.022], [0.1, -0.02, 0.19, 0.022], [0, 0.15, 0.175, 0.022]], 4, 0xd8782a, GLOW(1.8));
    P.lump([0, -0.02, 0.185], 0.036, 0.036, 0.02, 0xe89a40, GLOW(2), 0.2, 2);
  },
  ember(P) {
    P.lump([0, -0.08, 0], 0.24, 0.16, 0.2, 0x241612, HIDE, 0.35, 5, 1);
    for (const [x, y, z, r] of [[-0.09, 0.02, 0.12, 0.08], [0.11, -0.03, 0.14, 0.065], [0.03, 0.08, 0.06, 0.09]]) P.lump([x, y, z], r, r, r, 0xc8541a, GLOW(1.5), 0.3, x * 40);
    for (const [x, h] of [[-0.05, 0.3], [0.07, 0.22], [-0.15, 0.16]]) P.spike([x, 0.04, 0], [x * 0.5, h, 0], 0.065, 0xd8862a, GLOW(1.6));
  },
};
const misc = (name) => frame(soup().part(MISC[name]), name === 'coins' ? [10, 30] : name === 'letter' ? [-14, 12, 12] : [-16, 14]);

/* ---------- which picture an item gets ---------- */
const ORE_OF = { tin_ore: 'tin', copper_ore: 'copper', iron_ore: 'iron', coal: 'coal', cobalt_ore: 'cobalt', gold_ore: 'gold', gloomstone_ore: 'gloomstone', void_shard: 'void' };
const ALIAS = { rough_gem: 'gem', small_net: 'net', fishing_rod: 'rod', burnt: 'burnt_fish', fletching_knife: 'knife' };
// A whip is shown as it would hang on a peg: coiled, the handle at the lower right.
const COIL = 0.41, SPAN = 0.148;
function whip(kind) {
  const nodes = new Float64Array((SEGMENTS + 1) * 3), scale = 1.3, dir = [-0.93, 0.37];
  let x = 0, y = -COIL, turn = 0;
  for (let i = 0; i <= SEGMENTS; i++) {
    nodes.set([x, y, 0], i * 3);
    const r = COIL * (1 - 0.74 * (i / SEGMENTS));
    turn += (i ? 1 : 0.5) * (SPAN / r);
    x = -Math.sin(turn) * r;
    y = -Math.cos(turn) * r - (COIL - r) * 0.12;
  }
  const g = whipStill(kind, nodes, [-dir[0] * TOP * scale, -COIL - dir[1] * TOP * scale], dir, scale), Q = soup().add(g);
  g.dispose();
  return frame(Q, [-10, 12]);
}
// The component a whip is made from: pieces of that whip (models/gear/whip.js).
function whipPart(kind) {
  const g = partStill(kind), Q = soup().add(g);
  g.dispose();
  return frame(Q, [-10, 12]);
}
/* ---------- magic: aether, shards, sigils, wicks and vials ---------- */
const MAGIC_COL = { tide: 0x3a8ac8, stone: 0x5a8a38, ember: 0xd85a1c, gale: 0xb8ccd8, astral: 0xa070e8, water: 0x3a8ac8, earth: 0x5a8a38, fire: 0xd85a1c, air: 0xb8ccd8 };
const crystal = (P, x, y, lean, h, r, col) => {
  P.tube([[x, y, 0, r * 0.7], [x + lean * h * 0.3, y + h * 0.35, 0, r], [x + lean * h * 0.7, y + h * 0.75, 0, r * 0.7], [x + lean * h, y + h, 0, 0.004]], 5, col, GLOW(0.55));
};
/* A sigil is an iron fitting that screws into a staff's socket. All share the tang; each has its own shape. */
function socketSigil(P, kind, col) {
  const iron = kind === 'blank' ? 0x6e665c : 0x3e3936, dark = 0x26221f, lit = GLOW(1.3);
  const rod = (pts, c = iron, s = STEEL, n = 6) => P.tube(pts, n, c, s);
  rod([[0, -0.34, 0, 0.045], [0, -0.21, 0, 0.055]], dark);
  for (const y of [-0.31, -0.26]) rod([[0, y, 0, 0.067], [0, y + 0.018, 0, 0.067]]);
  rod([[0, -0.21, 0, 0.1], [0, -0.16, 0, 0.085]], iron, STEEL, 8);
  if (kind === 'ember') { // Splash: a burst of thorns round a coal
    for (const [a, r] of [[90, 0.29], [38, 0.25], [142, 0.25], [-8, 0.28], [188, 0.28]]) {
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
      rod([[c * 0.08, 0.04 + s * 0.08, 0, 0.055], [c * 0.17, 0.04 + s * 0.17, 0, 0.032], [c * r + 0.02, 0.04 + s * r, 0, 0.003]], iron, STEEL, 5);
    }
    P.lump([0, 0.04, 0.03], 0.11, 0.11, 0.09, col, lit, 0.25, 7);
  } else if (kind === 'stone') { // Armour Pierce: a barbed spike
    rod([[0, -0.17, 0, 0.075], [0, 0.02, 0, 0.06], [0, 0.36, 0, 0.002]], iron, STEEL, 4);
    for (const s of [-1, 1]) rod([[s * 0.04, 0.1, 0, 0.03], [s * 0.15, 0.04, 0, 0.022], [s * 0.19, -0.09, 0, 0.002]], iron, STEEL, 4);
    rod([[0, -0.11, 0.07, 0.016], [0, 0.04, 0.062, 0.026], [0, 0.21, 0.03, 0.004]], col, lit, 4);
  } else if (kind === 'tide') { // Life Leech: three claws round a drop
    P.tube([[0, -0.1, 0.02, 0.03], [0, -0.04, 0.02, 0.12], [0, 0.05, 0.02, 0.12], [0, 0.17, 0.02, 0.06], [0, 0.31, 0.02, 0.002]], 8, col, lit);
    for (const s of [-1, 1]) rod([[s * 0.04, -0.16, 0, 0.042], [s * 0.19, -0.05, 0.03, 0.036], [s * 0.2, 0.1, 0.06, 0.024], [s * 0.09, 0.17, 0.1, 0.003]], iron, STEEL, 5);
    rod([[0, -0.16, 0.06, 0.038], [0, -0.07, 0.16, 0.028], [0, 0.03, 0.14, 0.003]], iron, STEEL, 5);
  } else if (kind === 'gale') { // Swift Cast: three swept blades
    for (let i = 0; i < 3; i++) {
      const at = (deg, r, w) => { const a = (deg + i * 120) * Math.PI / 180; return [Math.cos(a) * r, 0.07 + Math.sin(a) * r, 0, w]; };
      P.tube([at(80, 0.05, 0.035), at(105, 0.17, 0.052), at(150, 0.26, 0.03), at(195, 0.3, 0.002)], 4, col, GLOW(0.8));
    }
    rod([[0, -0.17, -0.02, 0.035], [0, 0.04, -0.02, 0.03]]);
    rod([[0, 0.07, -0.03, 0.08], [0, 0.07, 0.04, 0.07]], dark, STEEL, 8);
  } else if (kind === 'astral') { // Shard Save: a shard held fast in a cage
    for (const [x, z] of [[-0.18, 0.02], [0.18, 0.02], [0, 0.17]]) rod([[0, -0.16, 0, 0.028], [x, -0.04, z, 0.028], [x, 0.14, z, 0.028], [0, 0.25, 0, 0.028]], iron, STEEL, 5);
    P.tube([[0, -0.09, 0, 0.002], [0, 0.04, 0, 0.1], [0, 0.19, 0, 0.002]], 4, col, lit);
    rod([[0, 0.24, 0, 0.05], [0, 0.29, 0, 0.04]]);
    const loop = [[-0.05, 0.3], [-0.06, 0.36], [0, 0.39], [0.06, 0.36], [0.05, 0.3]];
    rod(loop.map(([x, y]) => [x, y, 0, 0.018]));
  } else { // blank: the fitting, its claws still empty
    for (const s of [-1, 1]) rod([[s * 0.04, -0.16, 0, 0.048], [s * 0.17, -0.04, 0, 0.04], [s * 0.18, 0.12, 0, 0.028], [s * 0.12, 0.21, 0, 0.006]], iron, STEEL, 5);
  }
}
function magicIcon(piece, material) {
  const col = MAGIC_COL[material] ?? 0x8a8a8a;
  return frame(soup().part((P) => {
    if (piece === 'aether') {
      P.lump([0, -0.2, 0], 0.3, 0.12, 0.2, 0x2a2632, HIDE, 0.3, 3, 1);
      crystal(P, -0.02, -0.18, 0.05, 0.5, 0.09, col); crystal(P, -0.14, -0.18, -0.45, 0.32, 0.065, col); crystal(P, 0.13, -0.18, 0.5, 0.34, 0.065, col);
    } else if (piece === 'shard') {
      crystal(P, 0, -0.26, 0.12, 0.56, 0.1, col); crystal(P, -0.17, -0.22, -0.3, 0.34, 0.07, col); crystal(P, 0.18, -0.22, 0.45, 0.3, 0.065, col);
    } else if (piece === 'blank' || piece === 'sigil') {
      socketSigil(P, piece === 'blank' ? 'blank' : material, col);
    } else if (piece === 'tallow') {
      P.tube([[0, -0.2, 0, 0.2], [0, -0.04, 0, 0.22], [0, 0.08, 0, 0.13]], 8, 0xc8bc98, CLOTH);
    } else if (piece === 'wick') {
      P.tube([[0, -0.26, 0, 0.1], [0, 0.1, 0, 0.085]], 8, material === 'ember' ? 0xb89a68 : col, WET);
      P.tube([[0, 0.1, 0, 0.018], [0.02, 0.17, 0, 0.012]], 4, DARKWOOD, HIDE);
      P.tube([[0.02, 0.17, 0, 0.03], [0.02, 0.23, 0, 0.055], [0.01, 0.34, 0, 0.004]], 7, col, GLOW(1.7));
    } else if (piece === 'vial') {
      P.tube([[0, -0.25, 0, 0.11], [0, -0.16, 0, 0.17], [0, 0.04, 0, 0.14], [0, 0.11, 0, 0.055], [0, 0.22, 0, 0.055]], 10, col, [0.25, 0.1, 0.35]);
      P.tube([[0, 0.21, 0, 0.066], [0, 0.29, 0, 0.056]], 8, 0x7a5634, HIDE);
    }
  }), [-16, 22]);
}
const OLD_TIER = { rust: 2, grey: 3, dusk: 5 }, OLD_PIECE = { sword: 'longsword', dagger: 'dagger', mace: 'mace', axe: 'battleaxe' };

/** Herbs, vials and what Wardenry's creatures leave behind. */
function brewery(piece, material) {
  const col = { marshwort: 0x8a7a4a, yarrow: 0xd8d2b4, nettle: 0x6a3a6a, bloodroot: 0x9a2a20, nightcap: 0x4a3a8a, wightsbane: 0x8fd0c0, glass: 0x9ab4b8, corpse_balm: 0x8a2838, gravewrought_tonic: 0x6a7a5a, ember_philtre: 0xd8681c, lily_of_the_grave: 0xc8c0e0 }[material] ?? 0x7a8ae0;
  return frame(soup().part((P) => {
    if (piece === 'pestle') {
      P.tube([[0, -0.3, 0, 0.13], [0, -0.24, 0, 0.17], [0, -0.06, 0, 0.26], [0, 0.04, 0, 0.27]], 9, 0x6a655d, HIDE);
      P.tube([[0, 0.04, 0, 0.22], [0, 0.02, 0, 0.001]], 9, 0x2a2622, CLOTH);
      P.tube([[-0.04, -0.02, 0.06, 0.075], [0.14, 0.2, 0.08, 0.05], [0.24, 0.34, 0.08, 0.055]], 7, 0x8d877c, HIDE);
    } else if (piece === 'herb') {
      for (const [x, h, z] of [[-0.14, 0.24, 0], [0, 0.36, 0.03], [0.15, 0.2, -0.02]]) {
        P.tube([[0, -0.3, 0, 0.018], [x * 0.5, (h - 0.3) / 2, z, 0.014], [x, h, z, 0.008]], 5, 0x3f5a34, CLOTH);
        P.lump([x, h + 0.02, z], 0.07, 0.055, 0.06, col, material === 'wightsbane' || material === 'nightcap' ? GLOW(0.7) : CLOTH, 0.35, x * 40 + 5);
        P.lump([x * 0.7, h * 0.35 - 0.05, z + 0.02], 0.09, 0.025, 0.05, 0x55703a, CLOTH, 0.3, h * 30);
      }
      P.tube([[0, -0.24, 0, 0.038], [0, -0.19, 0, 0.038]], 6, 0x6a4a2c, HIDE);
    } else if (piece === 'vial' || piece === 'potion') {
      const full = piece === 'potion';
      P.tube([[0, -0.32, 0, 0.09], [0, -0.26, 0, 0.19], [0, -0.1, 0, 0.21], [0, 0.04, 0, 0.14], [0, 0.1, 0, 0.065]], 8, full ? col : 0x9ab4b8, full ? GLOW(0.45) : WET);
      P.tube([[0, 0.1, 0, 0.065], [0, 0.26, 0, 0.065]], 8, 0xb8ccd0, WET);
      P.tube([[0, 0.25, 0, 0.085], [0, 0.28, 0, 0.085]], 8, 0x9ab4b8, WET);
      P.tube([[0, 0.28, 0, 0.055], [0, 0.37, 0, 0.065]], 7, 0x7a5228, HIDE);
    } else if (piece === 'tallow') {
      P.box(0.42, 0.2, 0.26, [-0.03, -0.14, 0], 0xcdb87e, WET, [0, 0.3, 0], 0.85, 0.85);
      P.box(0.3, 0.16, 0.22, [0.05, 0.05, 0], 0xd8c690, WET, [0, -0.25, 0], 0.82, 0.82);
      P.tube([[0.05, 0.13, 0, 0.008], [0.09, 0.3, 0.02, 0.006]], 4, 0x2a2018, CLOTH);
    } else if (piece === 'trophy') {
      P.lump([0, 0.02, 0], 0.17, 0.17, 0.14, 0xc4b794, HORN, 0.12, 3);
      for (const s of [-1, 1]) { P.tube([[s * 0.12, 0.12, 0, 0.05], [s * 0.28, 0.2, 0, 0.032], [s * 0.3, 0.36, 0.04, 0.004]], 6, 0x8a7a5a, HORN); P.lump([s * 0.065, 0.02, 0.13], 0.035, 0.04, 0.02, 0x0e0b09, CLOTH, 0, 1); }
      P.box(0.14, 0.1, 0.1, [0, -0.17, 0.02], 0xb8ad90, HORN);
    } else for (const [x, y, h, r] of [[0, -0.3, 0.66, 0.11], [-0.16, -0.3, 0.38, 0.075], [0.16, -0.3, 0.44, 0.08]]) P.tube([[x, y, 0, r * 0.7], [x * 1.25, y + h * 0.7, 0, r], [x * 1.4, y + h, 0, 0.004]], 5, col, GLOW(1.1));
  }), [0, 8, 0]);
}

const CRATE_MARK = {
  pack_mule: [0x8a5a2a, 0x5a4632], ashen_fox: [0xd87a20, 0x8a3a1c], glow_moth: [0xb8e8a0, 0x3a4a2a], thornwolf_pup: [0xffd030, 0x252a18], fernwick_stag: [0xc8b060, 0x3c4a28], bog_strider: [0xb8d040, 0x1d3a2e],
  cinder_hound: [0xff5a14, 0x6a1c10], gloomdrake_whelp: [0x50e0c0, 0x241a3a], relic_solari: [0xffe070, 0xc89a2a], relic_umbral: [0xb06aff, 0x6a3ab0], relic_tempest: [0x7ad8ff, 0x8ab8d8],
};
/** Taming's kit: tethers, bait, saddles and the crates that hold a caught beast. */
function beastIcon(piece, material, tier) {
  const rope = { snare_net: 0x8a7a54, leather_tether: 0x6a4628, iron_bridle: 0x4a3020, gloom_bridle: 0x241c2a }[material] ?? 0x8a7a54;
  return frame(soup().part((P) => {
    if (piece === 'tether') {
      const ring = (cy, r, t, col, surf) => { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2; P.tube([[Math.cos(a) * r, cy + Math.sin(a) * r * 0.62, Math.sin(a) * 0.05, t], [Math.cos(b) * r, cy + Math.sin(b) * r * 0.62, Math.sin(b) * 0.05, t]], 5, col, surf); } };
      if (material === 'snare_net') for (let i = -2; i <= 2; i++) { P.tube([[i * 0.13, -0.3, 0, 0.016], [i * 0.13 + 0.06, 0.2, 0.02, 0.016]], 4, rope, CLOTH); P.tube([[-0.3, i * 0.11 - 0.04, 0.02, 0.016], [0.32, i * 0.11 - 0.04, 0, 0.016]], 4, rope, CLOTH); }
      ring(-0.06, 0.32, 0.04, rope, HIDE); ring(-0.02, 0.24, 0.035, tone(rope, 1.3), HIDE);
      const metal = material === 'gloom_bridle' ? 0x3a4470 : material === 'iron_bridle' ? 0x3a3e48 : 0x9a7a34;
      P.tube([[0.2, 0.08, 0.08, 0.02], [0.26, 0.24, 0.08, 0.02]], 5, rope, HIDE);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2; P.tube([[0.28 + Math.cos(a) * 0.09, 0.32 + Math.sin(a) * 0.09, 0.08, 0.022], [0.28 + Math.cos(b) * 0.09, 0.32 + Math.sin(b) * 0.09, 0.08, 0.022]], 5, metal, PLATE); }
    } else if (piece === 'saddle') {
      const m = metalOf(tier).plate, leather = 0x3a2416, dark = 0x22150d;
      P.tube([[-0.34, 0.02, 0, 0.08, 0.14], [-0.12, -0.06, 0, 0.08, 0.2], [0.14, -0.05, 0, 0.09, 0.21], [0.32, 0.05, 0, 0.07, 0.13]], 9, leather, HIDE);
      P.tube([[-0.32, 0.04, 0, 0.055], [-0.37, 0.2, 0, 0.04], [-0.36, 0.25, 0, 0.06]], 7, dark, HIDE);
      P.tube([[0.3, 0.06, 0, 0.07], [0.37, 0.2, 0, 0.05]], 7, dark, HIDE);
      P.box(0.3, 0.24, 0.04, [0.02, -0.2, 0.2], leather, HIDE, [0.15, 0, 0], 0.8, 1);
      P.box(0.035, 0.2, 0.03, [0.02, -0.37, 0.23], dark, HIDE);
      P.tube([[-0.05, -0.45, 0.23, 0.02], [0.02, -0.53, 0.23, 0.02], [0.09, -0.45, 0.23, 0.02], [-0.05, -0.45, 0.23, 0.02]], 5, m, PLATE);
      for (let i = 0; i < 4; i++) P.lump([-0.1 + i * 0.08, -0.11, 0.23], 0.025, 0.025, 0.02, m, PLATE);
      P.lump([-0.36, 0.27, 0], 0.045, 0.03, 0.045, m, PLATE); P.lump([0.37, 0.23, 0], 0.04, 0.03, 0.06, m, PLATE);
    } else if (piece === 'crate') {
      // each beast's crate is branded its own way: the eyes in the dark and the rag tied to the lid
      const [eye, rag] = CRATE_MARK[material] ?? [0xffa628, 0x4a1c18];
      const wood = 0x5a4028, band = 0x8a6a2c;
      P.box(0.2, 0.03, 0.14, [0.12, 0.27, 0.06], rag, CLOTH, [0, 0.4, 0]);
      P.box(0.62, 0.48, 0.46, [0, -0.04, 0], wood, HIDE);
      for (const x of [-0.27, 0.27]) P.box(0.08, 0.52, 0.5, [x, -0.04, 0], band, PLATE);
      P.box(0.66, 0.07, 0.5, [0, 0.22, 0], tone(wood, 0.75), HIDE);
      P.box(0.24, 0.17, 0.02, [0, 0.0, 0.235], 0x0e0b09, CLOTH);
      for (const x of [-0.055, 0.055]) P.lump([x, 0.0, 0.25], 0.025, 0.022, 0.012, eye, GLOW(1.6));
      for (const x of [-0.07, 0, 0.07]) P.box(0.016, 0.18, 0.016, [x, 0.0, 0.265], 0x3a3e46, PLATE);
    } else if (material === 'grain') {
      P.tube([[0, -0.3, 0, 0.2], [0, -0.18, 0, 0.28], [0, 0.04, 0, 0.2], [0, 0.14, 0, 0.09], [0, 0.26, 0, 0.14]], 9, 0x8a744a, CLOTH);
      P.tube([[0, 0.12, 0, 0.1], [0, 0.16, 0, 0.1]], 9, 0x4a3420, HIDE);
      for (let i = 0; i < 9; i++) P.lump([(i % 3 - 1) * 0.07, 0.27 + (i % 2) * 0.03, (i % 4 - 1.5) * 0.04], 0.04, 0.032, 0.035, i % 2 ? 0xc8a24a : 0x6a8a3a, CLOTH, 0.3, i);
    } else if (material === 'pie') {
      P.tube([[0, -0.14, 0, 0.24], [0, 0.02, 0, 0.34], [0, 0.05, 0, 0.35]], 12, 0x8a5a2a, HIDE);
      P.tube([[0, 0.05, 0, 0.3], [0, 0.16, 0, 0.18], [0, 0.19, 0, 0.02]], 12, 0xb07a34, HIDE);
      for (let i = 0; i < 3; i++) P.tube([[-0.1 + i * 0.1, 0.19, -0.02, 0.018], [-0.06 + i * 0.1, 0.17, 0.08, 0.018]], 5, 0x3a1c0e, WET);
    } else { // the elemental lures: a feathered hook round a shard
      const col = { tide: 0x4aa8c8, ember: 0xff6a1a, gale: 0xb8d8c8 }[material] ?? 0xb8d8c8;
      P.lump([0, 0.02, 0], 0.14, 0.2, 0.12, col, GLOW(0.9), 0.3, 6);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.spike([Math.cos(a) * 0.07, -0.12, Math.sin(a) * 0.07], [Math.cos(a) * 0.24, -0.38, Math.sin(a) * 0.24], 0.04, i % 2 ? 0x6a3a22 : 0x2a2622, CLOTH); }
      P.tube([[0, 0.2, 0, 0.018], [0, 0.34, 0, 0.018], [0.09, 0.38, 0, 0.018], [0.13, 0.29, 0, 0.006]], 5, 0x8a8f94, PLATE);
    }
  }), piece === 'crate' ? [28, 22] : piece === 'saddle' ? [-24, 14] : [0, 10]);
}

/**
 * The model for item `key` (`def` is the client's definition of it), as {geo, min, max, inner, tris},
 * or null if there is no picture for it, in which case the flat icon stands.
 */
export function iconModel(key, def) {
  const look = def?.look, kind = def?.gd?.tool?.kind, jewel = jewelArt(key);
  if (jewel) return frame(soup().part(jewel.draw), jewel.view);
  if (look) {
    const { family, piece, tier } = look;
    const extra = wareArt(key) ?? expansionArt(key, look);
    if (extra) return frame(soup().part(extra.draw), extra.view);
    if (['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'].includes(piece) && ARMOUR[family]) return armour(look, piece);
    if (family === 'reaper') return frame(soup().add(scytheGeo()), [-12, 10, -40]);
    if (family === 'relic') { const g = relicGeo(piece, look.material), Q = soup().add(g); return frame(Q, piece === 'core' ? [20, 15] : [-12, 10, -45]); }
    if (family === 'fair') return piece === 'tube' ? fairIcon('holly_tube') : fairIcon(key);
    if (family === 'magic') return magicIcon(piece, look.material);
    if (family === 'whip') return piece === 'component' ? whipPart(look.material) : whip(look.material);
    if (family === 'metal' && MELEE_PIECES.includes(piece)) return melee(piece, tier);
    if (family === 'wood' && RANGED_PIECES.includes(piece)) return ranged(piece, tier, look.great);
    if (family === 'wood' && piece === 'rod') return tierRod(tier);
    if (family === 'wood' && piece.startsWith('staff')) return staff(piece, tier);
    if (piece === 'arrows' || piece === 'bolts' || piece === 'arrowheads') return ammo(piece, tier);
    if (/^(knife|dart)(_fine)?$/.test(piece)) return thrown(piece, tier);
    if (piece === 'axe' || piece === 'pickaxe' || piece === 'harpoon') return tool(piece, tier);
    if (['logs', 'shafts', 'bar', 'material', 'thread'].includes(piece)) return material(piece, look);
    if (piece === 'ore') return ORE_OF[look.material] ? ore(ORE_OF[look.material]) : null;
    if (piece === 'orb') return orb(look.material);
    if (piece === 'tether' || piece === 'bait' || piece === 'saddle' || piece === 'crate') return beastIcon(piece, look.material, tier);
    if (piece === 'herb' || piece === 'vial' || piece === 'potion' || piece === 'aether' || piece === 'trophy' || piece === 'tallow' || piece === 'pestle') return brewery(piece, look.material);
    if (piece === 'produce' || piece === 'seed') return PRODUCE[look.material] ? produce(piece, look.material) : null;
    return null;
  }
  const name = ALIAS[key] ?? kind ?? ALIAS[def?.toolKind] ?? key;
  if (FISH[name]) return fish(name);
  if (HAND_TOOL[name]) return handTool(name);
  if (MISC[name]) return misc(name);
  // the offline game's older kit
  const [old, what] = String(key).split('_');
  if (key === 'pine' || key === 'ash') return material('logs', { family: 'wood', tier: key === 'pine' ? 2 : 1 });
  if (key === 'pelt') return material('material', { family: 'hide', tier: 3 });
  if (what === 'ore' && ORE[old]) return ore(old);
  if (what === 'bar' && OLD_TIER[old]) return material('bar', { family: 'metal', tier: OLD_TIER[old] });
  if (def?.tool) return tool(def.pk ? 'pickaxe' : 'axe', 1, def.c);
  if (key === 'ember_blade') return melee('longsword', 4, def.c);
  if (key === 'ember_shield') return armour({ family: 'metal', piece: 'offhand', tier: 4, heavy: true }, 'offhand', def.c);
  if (OLD_TIER[old]) {
    if (what === 'blade') return melee('longsword', OLD_TIER[old], def.c);
    if (OLD_PIECE[what]) return melee(OLD_PIECE[what], OLD_TIER[old], def.c);
    const slot = { helm: 'head', plate: 'body', shield: 'offhand' }[what];
    if (slot) return armour({ family: 'metal', piece: slot, tier: OLD_TIER[old], heavy: slot !== 'offhand' }, slot, def.c);
    if (what === 'spear') return frame(soup().part((P) => {
      P.tube([[0, -0.6, 0, 0.026], [0, 0.34, 0, 0.022]], 6, WOOD, HIDE);
      bevel(P, [[0, 0.3], [0.085, 0.4], [0, 0.64], [-0.085, 0.4]], faceZ(0, 0, 0), 0.024, { face: hex(def.c), edge: tone(hex(def.c), 1.4) });
      P.tube([[0, 0.27, 0, 0.036], [0, 0.33, 0, 0.032]], 6, IRON, STEEL);
    }), [14, 8, -45]);
  }
  return null;
}
