// What stands in the Drowned Vault's halls: each row further in is older and grander. It is all dressing, kept
// against the walls so that the lanes between doorways and the places where treasure lies stay clear. Everything
// still is merged into one mesh for each material, so a whole tomb costs a phone only a handful of draws.

/** Against the walls, clear of the doorways (middle three tiles of a side) and of the treasure spots (corners).
 *  [tile across, tile down, which wall it backs on to] */
const SLOTS = [[1, 0, 'n'], [5, 0, 'n'], [0, 1, 'w'], [6, 1, 'e'], [0, 5, 'w'], [6, 5, 'e'], [1, 6, 's'], [5, 6, 's']];
const FACE = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 }, PUSH = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

export function createVaultDressing(THREE) {
  const col = (c) => new THREE.Color(c).convertSRGBToLinear();
  const solid = (c, rough = 0.9, metal = 0, glow = 0) => new THREE.MeshStandardMaterial({ color: col(c), roughness: rough, metalness: metal, emissive: col(c), emissiveIntensity: glow });
  const M = {
    stone: solid('#4a504c'), dark: solid('#2a302f'), pale: solid('#6a6e64'), weed: solid('#27482c', 1, 0, 0.12), bone: solid('#c3b797', 0.8, 0, 0.1),
    hole: solid('#0a0c0b', 1), iron: solid('#25272a', 0.5, 0.7), clay: solid('#5a3a28'), gilt: solid('#a8842e', 0.4, 0.7, 0.18),
    cloth: solid('#3c0f14', 1, 0, 0.1), wax: solid('#cfc4a0', 0.8, 0, 0.2), flame: new THREE.MeshBasicMaterial({ color: col('#ffb45a').multiplyScalar(2.2) }),
  };

  /* a soft round of light, laid on the floor */
  const soft = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.45, '#777');
    g.addColorStop(1, '#000');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const glows = new Map();
  function glow(colour, size, strength = 0.5) {
    const key = `${colour}|${strength}`;
    if (!glows.has(key)) glows.set(key, new THREE.MeshBasicMaterial({ color: col(colour).multiplyScalar(strength), map: soft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), glows.get(key));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 4; // over the water, so that light still shows in a flooded hall
    m.raycast = () => {};
    return m;
  }

  /* ----- gathering shapes by material ----- */
  function batch() {
    const lots = new Map();
    const at = new THREE.Matrix4(), local = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    return {
      /** Everything added until the next call stands at (x, z), turned by `turn`. */
      stand(x, z, turn = 0, y = 0) {
        at.compose(v.set(x, y, z), q.setFromEuler(e.set(0, turn, 0)), one);
      },
      add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        local.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);
        const g = geo.index ? geo.toNonIndexed() : geo;
        g.applyMatrix4(local.premultiply(at));
        if (!lots.has(mat)) lots.set(mat, []);
        lots.get(mat).push(g);
      },
      build() {
        const group = new THREE.Group();
        for (const [mat, geos] of lots) {
          const size = geos.reduce((n, g) => n + g.attributes.position.count, 0);
          const pos = new Float32Array(size * 3), norm = new Float32Array(size * 3);
          let k = 0;
          for (const g of geos) pos.set(g.attributes.position.array, k), norm.set(g.attributes.normal.array, k), (k += g.attributes.position.array.length);
          const merged = new THREE.BufferGeometry();
          merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
          const mesh = new THREE.Mesh(merged, mat);
          mesh.receiveShadow = true;
          mesh.raycast = () => {}; // a press goes through to the floor
          group.add(mesh);
        }
        return group;
      },
    };
  }

  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const Ball = (r) => new THREE.SphereGeometry(r, 7, 5);
  const Rock = (r) => new THREE.DodecahedronGeometry(r);

  /* ----- the pieces; each backs on to -z ----- */
  function skull(b, x, y, z, turn = 0) {
    b.add(Ball(0.095), M.bone, x, y + 0.085, z);
    b.add(Box(0.1, 0.05, 0.08), M.bone, x + Math.sin(turn) * 0.05, y + 0.025, z + Math.cos(turn) * 0.05, 0, turn);
    for (const s of [-1, 1]) b.add(Ball(0.027), M.hole, x + Math.sin(turn) * 0.082 + Math.cos(turn) * s * 0.038, y + 0.095, z + Math.cos(turn) * 0.082 - Math.sin(turn) * s * 0.038);
  }
  function bones(b, rand) {
    for (let i = 0; i < 9; i++) b.add(Cyl(0.022, 0.022, 0.34, 5), M.bone, (rand() - 0.5) * 0.6, 0.04 + rand() * 0.1, (rand() - 0.5) * 0.35 - 0.1, Math.PI / 2, rand() * 3.1);
    for (let i = 0; i < 4; i++) skull(b, (rand() - 0.5) * 0.55, i === 3 ? 0.14 : 0.02, (rand() - 0.5) * 0.3 - 0.1, (rand() - 0.5) * 2);
  }
  function urns(b, rand) {
    for (const [x, z, s] of [[-0.22, -0.2, 1.25], [0.2, -0.12, 0.9]]) {
      b.add(Cyl(0.11 * s, 0.07 * s, 0.14 * s, 9), M.clay, x, 0.07 * s, z);
      b.add(Cyl(0.08 * s, 0.11 * s, 0.14 * s, 9), M.clay, x, 0.21 * s, z);
      b.add(Cyl(0.09 * s, 0.07 * s, 0.05, 9), M.dark, x, 0.3 * s, z);
    }
    b.add(Box(0.2, 0.03, 0.13), M.clay, 0.05 + rand() * 0.2, 0.03, 0.2, 0.2, rand() * 3);
  }
  function candles(b, rand) {
    b.add(Cyl(0.14, 0.18, 0.06, 8), M.iron, 0, 0.03, -0.15);
    b.add(Cyl(0.03, 0.03, 0.86, 6), M.iron, 0, 0.46, -0.15);
    b.add(Box(0.56, 0.035, 0.035), M.iron, 0, 0.82, -0.15);
    for (const x of [-0.26, 0, 0.26]) {
      const h = 0.14 + rand() * 0.1, top = (x ? 0.84 : 0.9) + h;
      b.add(Cyl(0.035, 0.04, h, 6), M.wax, x, top - h / 2, -0.15);
      b.add(new THREE.OctahedronGeometry(0.045).scale(1, 1.9, 1), M.flame, x, top + 0.08, -0.15);
    }
  }
  function pillar(b, rand, tall) {
    b.add(Box(0.62, 0.16, 0.62), M.stone, 0, 0.08, -0.14);
    b.add(Cyl(0.21, 0.24, tall, 9), M.pale, 0, 0.16 + tall / 2, -0.14);
    if (tall > 1.4) b.add(Box(0.56, 0.18, 0.56), M.stone, 0, 0.25 + tall, -0.14);
    else b.add(Rock(0.2), M.pale, 0.02, 0.18 + tall, -0.14, rand(), rand(), rand());
    b.add(Cyl(0.245, 0.25, 0.07, 9), M.weed, 0, 0.24, -0.14);
  }
  function drums(b, rand) {
    b.add(Cyl(0.19, 0.19, 0.5, 9), M.pale, -0.05, 0.19, -0.18, 0, 0.3, Math.PI / 2);
    b.add(Cyl(0.19, 0.19, 0.2, 9), M.stone, 0.3, 0.1, 0.12, 0.15, rand() * 3, 0);
    for (let i = 0; i < 5; i++) b.add(Rock(0.06 + rand() * 0.08), i % 2 ? M.stone : M.pale, (rand() - 0.5) * 0.8, 0.06, (rand() - 0.3) * 0.5, rand() * 3, rand() * 3);
  }
  /** A stone coffin along the wall, its lid sometimes shoved aside; a king's is gilded and wears an effigy. */
  function coffin(b, rand, royal) {
    const ajar = !royal && rand() < 0.5;
    b.add(Box(1.14, 0.1, 0.6), M.dark, 0, 0.05, -0.14);
    b.add(Box(1.02, 0.36, 0.48), royal ? M.pale : M.stone, 0, 0.28, -0.14);
    for (const x of [-0.34, 0, 0.34]) b.add(Box(0.2, 0.22, 0.02), M.dark, x, 0.28, 0.11);
    if (royal) for (const y of [0.13, 0.45]) b.add(Box(1.05, 0.04, 0.51), M.gilt, 0, y, -0.14);
    if (ajar) {
      b.add(Box(0.9, 0.04, 0.36), M.hole, 0, 0.47, -0.14);
      b.add(Box(1.08, 0.1, 0.5), M.pale, 0.12, 0.52, -0.02, 0.08, 0.28, 0.06);
      skull(b, -0.36, 0.45, -0.14, 0.4);
    } else {
      b.add(Box(1.1, 0.11, 0.54), royal ? M.stone : M.pale, 0, 0.52, -0.14);
      if (royal) {
        b.add(Box(0.56, 0.11, 0.22), M.gilt, 0.02, 0.63, -0.14);
        b.add(Ball(0.11), M.gilt, -0.37, 0.66, -0.14);
        for (const z of [-0.07, 0, 0.07]) b.add(new THREE.ConeGeometry(0.028, 0.11, 5), M.gilt, -0.47, 0.66, -0.14 + z, 0, 0, Math.PI / 2);
        b.add(Box(0.6, 0.03, 0.04), M.iron, 0.08, 0.7, -0.14);
      }
    }
  }
  /** A hooded king standing over his sword. */
  function king(b) {
    b.add(Box(0.62, 0.3, 0.5), M.dark, 0, 0.15, -0.2);
    b.add(Cyl(0.15, 0.27, 0.9, 7), M.pale, 0, 0.75, -0.2);
    b.add(Box(0.46, 0.17, 0.22), M.pale, 0, 1.18, -0.2);
    b.add(Ball(0.14), M.stone, 0, 1.4, -0.18);
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.035, 0.13, 4), M.gilt, Math.cos(i * 1.26) * 0.11, 1.57, -0.18 + Math.sin(i * 1.26) * 0.11);
    b.add(Box(0.06, 0.82, 0.04), M.iron, 0, 0.72, 0.06);
    b.add(Box(0.26, 0.05, 0.06), M.gilt, 0, 1.08, 0.06);
    b.add(Box(0.13, 0.1, 0.1), M.pale, 0, 1.14, 0.02);
  }
  function banner(b, rand) {
    b.add(Box(0.66, 0.05, 0.05), M.iron, 0, 1.56, -0.4);
    for (const [x, h] of [[-0.18, 0.9], [0, 0.66], [0.18, 0.8]]) b.add(Box(0.18, h + rand() * 0.14, 0.025), M.cloth, x, 1.54 - h / 2, -0.4);
    b.add(Box(0.07, 0.3, 0.03), M.gilt, 0, 1.3, -0.38);
    b.add(Box(0.2, 0.06, 0.03), M.gilt, 0, 1.36, -0.38);
  }

  /** What each row further in holds, going round its walls. */
  const ROWS = [
    [candles, banner, urns, candles, drums, banner, urns, candles], // the landing
    [bones, urns, candles, bones, urns, bones, bones, candles], // the bone house
    [(b, r) => pillar(b, r, 1.55), drums, (b, r) => pillar(b, r, 0.7), candles, (b, r) => pillar(b, r, 1.55), drums, bones, (b, r) => pillar(b, r, 0.9)], // the broken colonnade
    [(b, r) => coffin(b, r, false), candles, (b, r) => coffin(b, r, false), bones, (b, r) => coffin(b, r, false), urns, candles, (b, r) => coffin(b, r, false)], // the crypt
    [king, (b, r) => coffin(b, r, true), banner, candles, (b, r) => coffin(b, r, true), king, candles, banner], // the hall of kings
  ];
  const LIT = new Set([candles]);

  /** Loose things underfoot, more of them further in: flat enough to walk over. */
  function litter(b, row, rand) {
    const n = 10 + row * 3;
    for (let i = 0; i < n; i++) {
      const x = 0.4 + rand() * 6.2, z = 0.4 + rand() * 6.2, what = rand();
      b.stand(x, z, rand() * 6.3);
      if (row >= 1 && what < 0.25) b.add(Cyl(0.02, 0.02, 0.26, 5), M.bone, 0, 0.08, 0, Math.PI / 2);
      else if (row >= 3 && what < 0.3) skull(b, 0, 0.03, 0, rand() * 6);
      else if (row >= 4 && what < 0.5) b.add(Cyl(0.045, 0.045, 0.015, 8), M.gilt, 0, 0.07, 0);
      else if (what < 0.65) b.add(Rock(0.04 + rand() * 0.07), M.stone, 0, 0.07, 0, rand() * 3, rand() * 3);
      else for (let k = 0; k < 4; k++) b.add(Box(0.035, 0.008, 0.24 + rand() * 0.2), M.weed, (rand() - 0.5) * 0.2, 0.065 + k * 0.002, (rand() - 0.5) * 0.2, 0, rand() * 3.1);
    }
  }

  /** Dresses the hall whose north-west floor tile is `h`, `row` steps in. */
  function hall(h, row, seed) {
    let s = (seed * 9301 + h.x * 49297 + h.y * 233) % 233280;
    const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const b = batch(), group = new THREE.Group(), pools = [];
    const turn = Math.floor(rand() * SLOTS.length);
    SLOTS.forEach(([i, j, wall], n) => {
      const piece = ROWS[row][(n + turn) % SLOTS.length], [px, pz] = PUSH[wall];
      const x = h.x + i + 0.5 + px * 0.12, z = h.y + j + 0.5 + pz * 0.12;
      b.stand(x, z, FACE[wall]);
      piece(b, rand);
      if (LIT.has(piece)) pools.push([x - px * 0.3, z - pz * 0.3]);
    });
    // the loose things are laid relative to the hall's corner
    const loose = batch();
    litter(loose, row, rand);
    const floorThings = loose.build();
    floorThings.position.set(h.x, 0, h.y);
    group.add(b.build(), floorThings);
    for (const [x, z] of pools) {
      const g = glow('#ff9638', 3.6, 0.55);
      g.position.set(x, 0.09, z);
      group.add(g);
    }
    // weed hanging down the walls, and a carved niche between doorways
    const w = batch();
    for (const [x, z, face] of [[h.x + 3.5, h.y, 0], [h.x, h.y + 3.5, Math.PI / 2], [h.x + 7, h.y + 3.5, -Math.PI / 2]]) {
      w.stand(x, z, face);
      for (const side of [-2, 2]) {
        for (let k = 0; k < 3; k++) w.add(Box(0.05, 0.3 + rand() * 0.45, 0.025), M.weed, side + (rand() - 0.5) * 0.8, 0.8 - rand() * 0.15, 0.05, 0, 0, (rand() - 0.5) * 0.3);
      }
      for (const side of [-2.6, 2.6]) {
        if (row === 0) continue;
        w.add(Box(0.52, 0.56, 0.05), M.pale, side, 0.56, 0.025);
        w.add(Cyl(0.26, 0.26, 0.05, 12), M.pale, side, 0.84, 0.025, Math.PI / 2);
        w.add(Box(0.36, 0.5, 0.02), M.hole, side, 0.57, 0.056);
        if (row === 4) w.add(Box(0.07, 0.34, 0.02), M.gilt, side, 0.6, 0.075), w.add(Box(0.22, 0.06, 0.02), M.gilt, side, 0.66, 0.075);
        else skull(w, side, 0.4 + (row === 2 ? 0.14 : 0), 0.1);
      }
    }
    group.add(w.build());
    return group;
  }

  return { hall, glow, batch };
}
