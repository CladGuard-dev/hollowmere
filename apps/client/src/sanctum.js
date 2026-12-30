import { unworn } from '@hollowmere/game-data';
// The Shattered Sanctum as the player sees it: stone, molten rock and drop, the things standing in it,
// its own air and light, the marked ground of a guardian's wind-up, and the special attack button of the Relicblades and whips.
// Everything that happens is the server's (engine/sanctum.ts); this only shows it.
import { sanctumZone, CROSSFIRE } from '@hollowmere/world';
import { pack, modelMat, lin, tone, PLATE, CLOTH, HIDE, HORN, GLOW } from './models/kit.js';
import { makeMarkerLayer, outlined } from './markers.js';

/* Each ground's own stone and light. */
export const ZONES = {
  hall: { floor: [0x2e2a28, 0x35302c, 0x282422], wall: 0x3c3632, cap: 0x4a423c, seam: 0xff5a1e, flame: [0xd8380a, 0xff7a1a, 0xffc860], fog: 0x0c0807, sky: 0x9a7a68, soil: 0x2a1c14, sun: 0xffc498 },
  sun: { floor: [0x3c2a1c, 0x453020, 0x33241a], wall: 0x553a26, cap: 0x6e4e30, seam: 0xff7a12, flame: [0xe0480a, 0xff9a1a, 0xffd868], fog: 0x160904, sky: 0xc88a5a, soil: 0x40200c, sun: 0xffb060 },
  shadow: { floor: [0x39353e, 0x423d48, 0x302d35], wall: 0x302c38, cap: 0x433d50, seam: 0x8a3cf0, flame: [0x4a14a0, 0x8a3cf0, 0xc89aff], fog: 0x07060b, sky: 0x8a849a, soil: 0x2a2038, sun: 0xd0c4ec, lift: 1.45 },
  storm: { floor: [0x3a4048, 0x424a52, 0x333940], wall: 0x555e68, cap: 0x727c86, seam: 0x3aa8ff, flame: [0x1a5ab0, 0x3aa8ff, 0xc0ecff], fog: 0x0b121c, sky: 0xa8c0dc, soil: 0x222a36, sun: 0xcadcff },
};

/** The colour of a face of dungeon ground, for the painted ground (models/ground.js). */
export function sanctumPaint(t, x, z, grain) {
  const zone = ZONES[sanctumZone(Math.floor(x), Math.floor(z)) ?? 'hall'];
  if (t === 14) return [0x0b0908, 0.9 + grain * 0.2];
  if (t === 15) return [0x050307, 1];
  if (t === 16) return [0x3a1204, 0.8 + grain * 0.4];
  // great flags, two tiles square, with a dark joint between them
  const joint = (x % 2 + 2) % 2 < 0.12 || (z % 2 + 2) % 2 < 0.12;
  const flag = Math.abs((Math.floor(x / 2) * 7 + Math.floor(z / 2) * 13) % 3);
  return [zone.floor[flag], (joint ? 0.62 : 0.94) + grain * 0.12];
}

const P0 = () => pack([0, 0, 0], 0.14);

export function makeSanctumArt({ THREE, scene, tl, hash, height, stoneMat }) {
  const flameMats = new Map();
  const flameMat = (c, k) => {
    const key = c * 16 + k;
    let m = flameMats.get(key);
    if (!m) flameMats.set(key, (m = new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
    return m;
  };
  const geos = new Map();
  const built = (key, make) => {
    let g = geos.get(key);
    if (!g) { const P = P0(); make(P); geos.set(key, (g = P.build())); }
    return g;
  };
  const model = (group, key, make) => {
    const m = new THREE.Mesh(built(key, make), modelMat());
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  /** Three nested tongues of flame; the game's own loop makes them lick. */
  const flames = (group, zone, x, y, z, s = 1) => ZONES[zone].flame.map((c, i) => {
    const r = [0.24, 0.16, 0.085][i] * s, h = [0.66, 0.5, 0.34][i] * s;
    const key = `cone${r}:${h}`;
    if (!geos.has(key)) geos.set(key, new THREE.ConeGeometry(r, h, 8));
    const m = new THREE.Mesh(geos.get(key), flameMat(c, 4 + i));
    m.position.set(x, y + h / 2, z);
    group.add(m);
    return m;
  });

  const arch = (P, c, cap, glow) => {
    for (const s of [-1, 1]) {
      P.box(0.36, 1.9, 0.46, [s * 0.72, 0.95, 0], c, HIDE, null, 0.82);
      P.box(0.48, 0.18, 0.58, [s * 0.72, 1.98, 0], cap, HIDE);
    }
    for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.5) / 7; P.box(0.34, 0.26, 0.44, [Math.cos(a) * 0.72, 2.02 + Math.sin(a) * 0.55, 0], i % 2 ? c : cap, HIDE, [0, 0, a - Math.PI / 2]); }
    P.box(0.16, 0.16, 0.05, [0, 2.57, 0.24], glow, GLOW(2.6), [0, 0, Math.PI / 4]);
  };

  /** Builds the thing on a tile into `group`; returns what the game should animate. */
  function thing(o, x, y, group) {
    const god = o.home ?? sanctumZone(x, y) ?? 'hall', Z = ZONES[god], k = o.k, u = {};
    const h = hash(x, y, 71);
    if (k === 'breach') {
      model(group, `breach:${god}`, (P) => {
        const stone = god === 'sun' ? 0x4a3a30 : god === 'shadow' ? 0x3a4038 : 0x565a62;
        arch(P, stone, god === 'shadow' ? 0x3c4a2a : 0x6a625a, Z.seam);
        // stairs going down into the dark
        for (let i = 0; i < 4; i++) P.box(1.06 - i * 0.06, 0.1, 0.2, [0, 0.2 - i * 0.05, 0.34 - i * 0.2], tone(stone, 1 - i * 0.22), HIDE);
        P.box(1.08, 1.7, 0.06, [0, 0.95, -0.2], 0x040306, CLOTH);
        P.box(1.0, 0.05, 0.08, [0, 0.08, -0.14], Z.seam, GLOW(2.2));
        for (const s of [-1, 1]) { P.tube([[s * 1.12, 0, 0.3, 0.07], [s * 1.12, 1.0, 0.3, 0.05]], 5, 0x26221e, HIDE); P.lump([s * 1.12, 1.08, 0.3], 0.13, 0.08, 0.13, 0x2a2624, PLATE, 0.05, 2, 0); }
        for (let i = 0; i < 8; i++) P.lump([(hash(x, i, 3) - 0.5) * 2.6, 0.08, (hash(y, i, 4) - 0.7) * 1.2], 0.18, 0.13, 0.16, stone, HIDE, 0.3, i, 0);
      });
      u.fl = [...flames(group, god, -1.12, 1.1, 0.3, 0.7), ...flames(group, god, 1.12, 1.1, 0.3, 0.7)];
      u.anim = 1; u.fire = 1;
    } else if (k === 'ascend') {
      model(group, `ascend:${god}`, (P) => {
        arch(P, Z.wall, Z.cap, Z.seam);
        for (let i = 0; i < 5; i++) P.box(1.0, 0.16, 0.22, [0, 0.08 + i * 0.16, 0.3 - i * 0.2], tone(Z.cap, 0.8 + i * 0.1), HIDE);
        // the stair carries on up into the dark, each tread fainter and narrower, with a little daylight far above
        P.box(0.86, 1.3, 0.04, [0, 1.45, -0.56], 0x050407, CLOTH);
        for (let i = 0; i < 4; i++) P.box(0.7 - i * 0.12, 0.05, 0.03, [0, 0.98 + i * 0.2, -0.53], tone(0x8a7a68, 0.62 - i * 0.11), HIDE);
        P.box(0.2, 0.14, 0.02, [0, 1.86, -0.53], 0x5a6a86, GLOW(0.9));
      });
    } else if (k === 'ward') {
      model(group, `ward:${god}`, (P) => {
        P.box(0.78, 0.16, 0.78, [0, 0.08, 0], Z.wall, HIDE, null, 0.85);
        P.tube([[0, 0.16, 0, 0.2], [0, 0.95, 0, 0.13]], 6, Z.cap, HIDE);
        P.tube([[0, 0.95, 0, 0.18], [0, 1.16, 0, 0.3]], 8, 0x26221e, PLATE);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; P.box(0.05, 0.3, 0.02, [Math.cos(a) * 0.17, 0.52, Math.sin(a) * 0.17], Z.seam, GLOW(1.1), [0, -a + Math.PI / 2, 0]); }
      });
      // its fire shows only once you have lit it
      u.ward = flames(group, god, 0, 1.14, 0, 1);
      for (const f of u.ward) f.visible = false;
      u.fl = u.ward; u.anim = 1;
    } else if (k === 'door') {
      // the doorway runs across the passage: turn it to stand in its wall
      const along = tl(x - 1, y) === 14 && tl(x + 1, y) === 14;
      model(group, `door:${god}`, (P) => {
        for (const s of [-1, 1]) P.box(0.2, 2.5, 0.62, [s * 0.52, 1.25, 0], Z.cap, HIDE, null, 0.88);
        P.box(1.34, 0.34, 0.66, [0, 2.6, 0], Z.wall, HIDE);
        P.box(0.84, 2.3, 0.24, [0, 1.15, 0], 0x1c1712, PLATE);
        for (const yy of [0.45, 1.15, 1.85]) P.box(0.9, 0.1, 0.3, [0, yy, 0], 0x4a4038, PLATE);
        for (const s of [-1, 1]) { P.tube([[0, 1.38, s * 0.13, 0.24, 0.24], [0, 1.38, s * 0.17, 0.2, 0.2]], 8, 0x2a241e, PLATE); P.lump([0, 1.38, s * 0.18], 0.11, 0.11, 0.04, Z.seam, GLOW(2.4), 0.05, 3, 1); }
      });
      group.rotation.y = along ? 0 : Math.PI / 2;
    } else if (k === 'forge') {
      model(group, `forge:${god}`, (P) => {
        P.tube([[0, 0, 0, 0.82], [0, 0.14, 0, 0.78]], 8, Z.wall, HIDE);
        P.tube([[0, 0.14, 0, 0.6], [0, 0.28, 0, 0.56]], 8, Z.cap, HIDE);
        P.box(0.62, 0.42, 0.4, [0, 0.5, 0], Z.wall, HIDE, null, 0.8);
        P.box(0.9, 0.14, 0.46, [0, 0.78, 0], 0x2a2624, PLATE, null, 1.06);
        P.spike([0.42, 0.8, 0], [0.78, 0.82, 0], 0.12, 0x2a2624, PLATE);
        P.box(0.7, 0.03, 0.12, [-0.02, 0.87, 0], Z.seam, GLOW(2.6));
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.spike([Math.cos(a) * 0.68, 0.14, Math.sin(a) * 0.68], [Math.cos(a) * 0.76, 0.95, Math.sin(a) * 0.76], 0.09, i % 2 ? Z.seam : Z.cap, i % 2 ? GLOW(1.2) : HIDE); }
      });
      u.glowFl = 1;
    } else if (k === 'obelisk') {
      model(group, 'obelisk', (P) => {
        P.box(0.8, 0.3, 0.8, [0, 0.15, 0], 0x35302c, HIDE, null, 0.85);
        P.box(0.46, 2.6, 0.46, [0, 1.6, 0], 0x403a36, HIDE, null, 0.62);
        P.spike([0, 2.9, 0], [0, 3.35, 0], 0.2, 0x403a36, HIDE);
        for (const s of [-1, 1]) for (const yy of [1.0, 1.55, 2.1]) { P.box(0.11, 0.16, 0.02, [0, yy, s * (0.232 - (yy - 0.3) * 0.033)], 0xff5a1e, GLOW(1.8), [0, 0, Math.PI / 4]); }
      });
    } else if (k === 'torch' || k === 'brazier') {
      const tall = k === 'torch';
      model(group, k, (P) => {
        if (tall) P.tube([[0, 0, 0, 0.11], [0, 1.25, 0, 0.06]], 6, 0x2a2420, HIDE);
        else for (let i = 0; i < 3; i++) { const a = i * 2.1; P.tube([[Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28, 0.05], [Math.cos(a) * 0.14, 0.7, Math.sin(a) * 0.14, 0.04]], 5, 0x2a2624, PLATE); }
        P.tube([[0, tall ? 1.2 : 0.62, 0, tall ? 0.1 : 0.18], [0, tall ? 1.4 : 0.86, 0, tall ? 0.2 : 0.36]], 8, 0x34302a, PLATE);
      });
      u.fl = flames(group, god, 0, tall ? 1.38 : 0.82, 0, tall ? 0.8 : 1.15);
      u.anim = 1; u.fire = h < 0.5 ? 1 : 0;
    } else if (k === 'anvil') {
      model(group, 'forgeanvil', (P) => {
        P.box(0.7, 0.5, 0.56, [0, 0.25, 0], 0x3a281c, HIDE, null, 0.82);
        P.box(0.44, 0.28, 0.34, [0, 0.64, 0], 0x26221e, PLATE, null, 0.7);
        P.box(1.1, 0.24, 0.46, [0, 0.9, 0], 0x302a26, PLATE);
        P.spike([0.52, 0.92, 0], [0.98, 0.96, 0], 0.15, 0x302a26, PLATE);
        P.box(0.5, 0.02, 0.14, [-0.1, 1.03, 0], 0xff7a12, GLOW(2.4));
        P.tube([[-0.3, 1.05, -0.12, 0.028], [-0.62, 1.12, 0.1, 0.028]], 5, 0x4a2e18, HORN);
      });
      group.rotation.y = h * 1.2 - 0.6;
    } else if (k === 'tomb') {
      model(group, 'tomb', (P) => {
        P.box(0.72, 0.5, 1.3, [0, 0.25, 0], 0x2c2838, HIDE, null, 0.92);
        P.box(0.82, 0.14, 1.42, [0.06, 0.56, 0.02], 0x3c3650, HIDE, [0, 0.12, 0], 0.88);
        P.lump([0.06, 0.66, -0.42], 0.14, 0.1, 0.16, 0x6a6478, HIDE, 0.15, 3, 1);
        P.box(0.1, 0.04, 0.62, [0.06, 0.65, 0.12], 0x6a6478, HIDE);
        P.box(0.34, 0.04, 0.09, [0.06, 0.66, 0.02], 0x6a6478, HIDE);
        P.box(0.6, 0.04, 0.02, [0, 0.45, 0.66], 0x8a3cf0, GLOW(1.4));
      });
    } else if (k === 'tower') {
      model(group, 'tower', (P) => {
        P.tube([[0, 0, 0, 0.58], [0, 2.3, 0, 0.5]], 9, 0x555e68, HIDE);
        P.tube([[0, 2.3, 0, 0.68], [0, 2.55, 0, 0.68]], 9, 0x727c86, HIDE);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.box(0.24, 0.32, 0.22, [Math.cos(a) * 0.55, 2.7, Math.sin(a) * 0.55], 0x666f79, HIDE, [0, -a, 0]); }
        for (const a of [0.5, 2.6, 4.7]) P.box(0.1, 0.34, 0.04, [Math.cos(a) * 0.54, 1.4, Math.sin(a) * 0.54], 0x3aa8ff, GLOW(1.3), [0, -a + Math.PI / 2, 0]);
      });
    } else if (k === 'rod') {
      model(group, 'rod', (P) => {
        P.tube([[0, 0, 0, 0.3], [0, 0.36, 0, 0.24]], 8, 0x4a525c, HIDE);
        P.tube([[0, 0.36, 0, 0.07], [0, 2.7, 0, 0.03]], 6, 0x8a929c, PLATE);
        for (const yy of [1.5, 1.9, 2.25]) P.tube([[0, yy, 0, 0.16], [0, yy + 0.05, 0, 0.16]], 8, 0xb89038, PLATE);
        P.lump([0, 2.78, 0], 0.11, 0.11, 0.11, 0x8adcff, GLOW(3), 0.3, 5, 0);
        const zig = [[0, 2.78], [0.18, 2.6], [0.1, 2.5], [0.34, 2.28], [0.26, 2.16], [0.42, 1.92]];
        for (let i = 0; i < zig.length - 1; i++) P.spike([zig[i][0], zig[i][1], 0], [zig[i + 1][0], zig[i + 1][1], 0], 0.018, 0xc0ecff, GLOW(3));
      });
      group.rotation.y = h * 6;
    }
    return u;
  }

  /* ----- walls ----- */
  const open = (x, y) => { const t = tl(x, y); return t === 13 || t === 15 || t === 16; };
  /** The stonework of one rock tile that borders open ground, pushed onto the chunk's list of stones. */
  function wall(list, Bx, x, y) {
    if (!(open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1) || open(x - 1, y - 1) || open(x + 1, y - 1) || open(x - 1, y + 1) || open(x + 1, y + 1))) return;
    const zone = sanctumZone(x, y) ?? 'hall', Z = ZONES[zone], h = hash(x, y, 81);
    const low = zone === 'storm', tall = low ? 0.55 : 0.95 + h * 0.2;
    const put = (w, hh, d, c, px, py, pz) => list.push([Bx(w, hh, d), c, px, py, pz, 1, 1, 1, 0, 0, 0, 0.12]);
    put(1, tall, 1, Z.wall, x + 0.5, tall / 2, y + 0.5);
    if (low) { if ((x + y) % 2 === 0) put(0.56, 0.36, 0.56, Z.cap, x + 0.5, tall + 0.18, y + 0.5); }
    else put(1.04, 0.14, 1.04, Z.cap, x + 0.5, tall + 0.05, y + 0.5);
    // now and then a buttress stands proud of the run
    if (h < 0.09) { put(0.7, low ? 1.6 : 2.2, 0.7, Z.wall, x + 0.5, low ? 0.8 : 1.1, y + 0.5); put(0.86, 0.16, 0.86, Z.cap, x + 0.5, low ? 1.66 : 2.26, y + 0.5); }
  }

  /* ----- molten rock and the faultline ----- */
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const crackMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  /** Glowing seams and pools for the tiles of one chunk, measured from its corner; null if it has none. */
  function glows(x0, y0, size) {
    const solid = { pos: [], col: [] }, add = { pos: [], col: [] };
    const tri = (to, pts, c) => { for (const p of pts) { to.pos.push(...p); to.col.push(c.r, c.g, c.b); } };
    const patch = (to, x, z, w, d, yy, c) => { tri(to, [[x, yy, z], [x, yy, z + d], [x + w, yy, z + d]], c); tri(to, [[x, yy, z], [x + w, yy, z + d], [x + w, yy, z]], c); };
    /** A ragged blot of crust or fire, `r` across, round (x, z). */
    const blot = (x, z, r, yy, c, seed) => {
      const at = (k) => { const a = -k / 6 * Math.PI * 2, q = r * (0.55 + hash(seed, k % 6, 90) * 0.75); return [x + Math.cos(a) * q, yy, z + Math.sin(a) * q]; };
      for (let k = 0; k < 6; k++) tri(solid, [[x, yy, z], at(k), at(k + 1)], c);
    };
    function crack(x, y, px, pz) {
      const dx = x - CROSSFIRE.x, dy = y - CROSSFIRE.y;
      for (const flat of [true, false]) {
        const along = flat ? dx : dy, across = flat ? dy : dx;
        if (across !== 0 || Math.abs(along) > 6) continue;
        const bend = (k) => 0.5 + (hash(x * 3 + k, y * 3 + (flat ? 1 : 2), 70) - 0.5) * 0.5;
        for (let k = 0; k < 4; k++) {
          const a = k / 4, b = (k + 1) / 4, u = k ? bend(k) : 0.5, v = k < 3 ? bend(k + 1) : 0.5;
          for (const [w, yy, col] of [[0.13, 0.135, lin(0x140905)], [0.045, 0.14, lin(0xff6a14).multiplyScalar(2)]]) {
            const at = (t, o) => flat ? [px + t, yy, pz + o] : [px + o, yy, pz + t];
            const quad = flat ? [at(a, u - w), at(b, v + w), at(b, v - w), at(a, u - w), at(a, u + w), at(b, v + w)]
              : [at(a, u - w), at(b, v - w), at(b, v + w), at(a, u - w), at(b, v + w), at(a, u + w)];
            tri(solid, quad, col);
          }
        }
      }
    }
    for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) {
      const t = tl(x, y);
      // the crossfire's crack runs on over the floor and the bridges, so the four arms read as one faultline
      if (t === 13) { crack(x, y, x - x0, y - y0); continue; }
      if (t !== 15 && t !== 16) continue;
      const zone = sanctumZone(x, y) ?? 'hall', Z = ZONES[zone], px = x - x0, pz = y - y0;
      if (t === 16) {
        patch(solid, px, pz, 1, 1, 0.13, lin(0xc83c04).multiplyScalar(1.5));
        for (let i = 0; i < 3; i++) blot(px + 0.15 + hash(x, y, i) * 0.7, pz + 0.15 + hash(x, y, i + 9) * 0.7, 0.1 + hash(x, y, i + 3) * 0.14, 0.135 + i * 0.002, i === 1 ? lin(0xffa018).multiplyScalar(2) : lin(0x3c1204), x * 7 + y * 13 + i);
      } else {
        const fault = zone === 'hall';
        // the drop: black, with light far down; the faultline instead burns close to the top under a broken crust
        patch(solid, px, pz, 1, 1, 0.12, fault ? lin(0xa82c04).multiplyScalar(1.3) : lin(0x050307));
        if (fault) {
          for (let i = 0; i < 3; i++) blot(px + 0.2 + hash(x, y, i + 10) * 0.6, pz + 0.2 + hash(x, y, i + 20) * 0.6, 0.16 + hash(x, y, i + 30) * 0.2, 0.13 + i * 0.002, lin(i === 2 ? 0x2a0e06 : 0x120604), x * 11 + y * 5 + i);
          if (hash(x, y, 50) < 0.45) blot(px + 0.2 + hash(x, y, 51) * 0.6, pz + 0.2 + hash(x, y, 52) * 0.6, 0.1, 0.14, lin(0xffa020).multiplyScalar(2.2), x + y * 17);
        } else if (hash(x, y, 2) < 0.6) blot(px + 0.25 + hash(x, y, 3) * 0.5, pz + 0.25 + hash(x, y, 4) * 0.5, 0.18 + hash(x, y, 5) * 0.2, 0.125, zone === 'storm' ? lin(0x0e2038) : lin(Z.seam).multiplyScalar(0.07), x * 5 + y);
        // a lip where the stone breaks off, ragged along the faultline
        const lip = lin(Z.seam).multiplyScalar(zone === 'storm' ? 0.25 : 0.4), stone = lin(0x1a0e0a);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          if (tl(x + dx, y + dy) === 15) continue;
          for (let k = 0; k < 4; k++) {
            const jut = 0.04 + hash(x * 4 + k, y * 4 + dx * 2 + dy, 60) * (fault ? 0.2 : 0.16);
            const wx = dx ? (dx < 0 ? 0 : 1 - jut) : k / 4, wz = dy ? (dy < 0 ? 0 : 1 - jut) : k / 4;
            patch(solid, px + wx, pz + wz, dx ? jut : 0.25, dy ? jut : 0.25, 0.142, fault ? stone : lip);
          }
        }
      }
    }
    return [[solid, glowMat], [add, crackMat]].filter(([s]) => s.pos.length).map(([s, mat]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
      return new THREE.Mesh(g, mat);
    });
  }

  return { thing, wall, glows };
}

/* ---------- the air underground ---------- */
/**
 * Called after the day's sky has been set, every frame: below ground there is no sun, sea or sky,
 * only the wing's own light.
 */
export function makeSanctumAir({ scene, hemi, sun, renderer, outdoors }) {
  let was = null;
  return function air(x, y, composer) {
    const zone = sanctumZone(x, y);
    if (!!zone !== !!was) for (const o of outdoors) o.visible = !zone;
    was = zone;
    if (!zone) return false;
    const Z = ZONES[zone];
    scene.fog.color.copy(lin(Z.fog));
    hemi.color.copy(lin(Z.sky));
    hemi.groundColor.copy(lin(Z.soil));
    sun.color.copy(lin(Z.sun));
    hemi.intensity = (composer ? 0.85 : 1.25) * (Z.lift || 1);
    sun.intensity = 1.15 * (Z.lift || 1);
    renderer.toneMappingExposure = 1.05;
    return true;
  };
}

/* ---------- a guardian's wind-up ---------- */
export function makeWarnings({ THREE, scene, height }) {
  const layer = makeMarkerLayer(THREE, scene, height);
  const live = new Map();
  const draw = () => layer.set([...live.values()].flatMap((w) => outlined('boss', w.tiles)));
  return {
    add(npc, tiles, ms) { live.set(npc, { tiles, until: performance.now() + ms }); draw(); },
    /** Marks vanish as the blow lands. */
    frame() {
      let gone = false;
      for (const [k, w] of live) if (performance.now() >= w.until) live.delete(k), (gone = true);
      if (gone) draw();
    },
    clear() { if (live.size) live.clear(), draw(); },
    count: () => live.size,
  };
}

/* ---------- the special attack button ---------- */
const SPECIALS = {
  sun: ['Solar Flare', 'A heavier blow that burns and lowers Defence.'],
  shadow: ['Shadow Eclipse', 'A piercing blow that heals you.'],
  storm: ['Thunderstrike', 'Stuns your foe and shocks two beside it.'],
  bonespine: ['Marrow Rake', 'A heavier lash that leaves a bleed. Bleeds stack.'],
  blightthorn: ['Sap Thirst', 'A heavier lash that heals you for part of it.'],
  riftfang: ['Rift Flurry', 'Two extra lashes at half strength.'],
  stormrune: ['Tempest Sweep', 'Stuns your foe and up to three beside it, and hurts them.'],
  pinning: ['Pinning Volley', 'Two arrows at once, and a lesser foe is pinned where it stands.'],
  sunder: ['Sunder Bolt', 'Splits armour and knocks a quarter off the stagger bar.'],
  lance: ['Tempest Lance', 'Drives through everything in a line and breaks what it was drawing up.'],
};
const BOW_NAMES = { gale_string_longbow: 'pinning', cinder_coil_crossbow: 'sunder', aether_vane_arbalest: 'lance' };
/** The name of the special a weapon carries, by the weapon's key, for the combat tab's list. */
export const specialName = (key) => { const item = key && unworn(key); return SPECIALS[BOW_NAMES[item] ?? /^(\w+)_(relicblade|whip)$/.exec(item || '')?.[1]]?.[0]; };
/** The button is made once and lives in the combat tab, which puts `el` back each time it draws. */
export function makeSpecialButton({ onTap }) {
  const el = document.createElement('button');
  el.type = 'button';
  el.id = 'specbtn';
  el.hidden = true;
  el.innerHTML = '<span class="specfill"></span><span class="specname"></span><span class="specpct"></span><span class="specdesc"></span>';
  el.addEventListener('click', onTap);
  const [fill, name, pct, desc] = el.children;
  return {
    el,
    set({ blade, energy, armed }) {
      el.hidden = !blade;
      if (!blade) return;
      el.dataset.god = blade;
      el.classList.toggle('armed', armed);
      const cost = blade === 'lance' ? 55 : 50;
      el.classList.toggle('spent', energy < cost);
      fill.style.width = `${energy}%`;
      name.textContent = armed ? `${SPECIALS[blade][0]} ready` : SPECIALS[blade][0];
      pct.textContent = `${energy}% energy, uses ${cost}%`;
      desc.textContent = SPECIALS[blade][1];
      el.setAttribute('aria-pressed', String(armed));
    },
  };
}
