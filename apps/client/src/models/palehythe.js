// What stands on Palehythe: the boats and jetty posts, blank name boards, wrecks, the great candles,
// lime vats, and the Scraping House's frames and desks.
const WOOD = 0x32261c, PALE_WOOD = 0x5a5044, IRON = 0x2a2624, TALLOW = 0xbdae84, HIDE = 0xa8987a, LIME = 0x8a9a86;

export function palehytheModels({ THREE, std, glow, addM, lin, mk, woodMat, stoneMat }) {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
  const wood = std(WOOD, 0.95), pale = std(PALE_WOOD, 0.95), iron = std(IRON, 0.5, 0.6), wax = std(TALLOW, 0.6), hide = std(HIDE, 0.85, 0, { side: THREE.DoubleSide }), lime = std(LIME, 0.3, 0.1), stone = std(0x55524e, 0.95);

  const flame = (g, u, x, y, z, k) => {
    u.fl = [[0xff5a10, 0.09, 0.26, 5], [0xffc050, 0.05, 0.16, 6]].map(([c, r, h, i]) => addM(g, new THREE.ConeGeometry(r * k, h * k, 7), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(1.8) }), x, y + (h * k) / 2, z));
    u.anim = 1;
    u.fire = 1;
  };

  /** A clinker-built rowing boat, bow along +x. `ribs` leaves it a wreck. */
  function hull(g, wreck) {
    for (const s of [-1, 1]) for (let n = 0; n < (wreck ? 1 : 2); n++) {
      const side = addM(g, box(1.7, 0.17, 0.07), n ? pale : wood, 0, 0.12 + n * 0.17, s * (0.34 + n * 0.08));
      side.rotation.x = s * 0.35;
      const bow = addM(g, box(0.6, 0.17, 0.07), n ? pale : wood, 1.05, 0.14 + n * 0.17, s * (0.18 + n * 0.04));
      bow.rotation.y = s * 0.55;
    }
    addM(g, box(1.7, 0.07, 0.6), wood, 0, 0.04, 0);
    addM(g, box(0.07, 0.4, 0.74), wood, -0.86, 0.22, 0);
    for (const x of [-0.45, 0.25]) addM(g, box(0.16, 0.05, 0.82), pale, x, 0.3, 0);
  }

  /**
   * A house with its walls still up: a dark doorway, black windows, and on some half a roof. Its middle is the
   * object's tile and the walls stand on the wall tiles round it (7 wide, 6 deep), all in two merged meshes.
   */
  function shell(o, x, y, g) {
    const stones = [], timber = [], H = o.low ? 1.35 : 2.5, door = o.d === 's' ? 2 : -3;
    const S = (w, h, d, px, py, pz, col = 0x57534d, ry = 0, rz = 0) => stones.push([box(w, h, d), col, px, py, pz, 1, 1, 1, ry, 0, rz, 0.08]);
    const T = (w, h, d, px, py, pz, col = 0x2a1f17, ry = 0, rz = 0, rx = 0) => timber.push([box(w, h, d), col, px, py, pz, 1, 1, 1, ry, rx, rz, 0.06]);
    /** One wall along `len` tiles, broken at the gaps: each tile is a pier, its top ragged. */
    const wall = (ax, az, dx, dz, len, gaps = {}) => {
      for (let i = 0; i < len; i++) {
        const px = ax + dx * i, pz = az + dz * i, gap = gaps[i], n = Math.abs((px * 7 + pz * 13 + x * 3 + y) % 5);
        const top = H - (n === 0 ? 0.45 : n === 1 ? 0.18 : 0), w = dx ? 1.02 : 0.72, d = dz ? 1.02 : 0.72;
        if (gap === 'door') { if (H > 2) { S(w, top - 1.75, d, px, 1.75 + (top - 1.75) / 2, pz); T(dx ? 1.2 : 0.8, 0.16, dz ? 1.2 : 0.8, px, 1.72, pz); } continue; }
        if (gap === 'hole') continue;
        const window = (i === 1 || i === len - 2) && H > 2;
        if (window) {
          S(w, 0.85, d, px, 0.425, pz);
          S(w, top - 1.65, d, px, 1.65 + (top - 1.65) / 2, pz);
          T(dx ? 0.62 : 0.16, 0.8, dz ? 0.62 : 0.16, px, 1.25, pz, 0x0b0908);
          T(dx ? 1.04 : 0.8, 0.09, dz ? 1.04 : 0.8, px, 0.87, pz);
          for (const s of [-0.4, 0.4]) S(dx ? 0.24 : 0.72, 0.8, dz ? 0.24 : 0.72, px + (dx ? s : 0), 1.25, pz + (dz ? s : 0));
        } else S(w, top, d, px, top / 2, pz, n === 3 ? 0x4a4641 : 0x57534d);
      }
    };
    wall(-3, -3, 1, 0, 7, o.d === 'n' ? { 3: 'door' } : {});
    wall(-3, 2, 1, 0, 7, o.d === 's' ? { 3: 'door' } : {});
    for (const side of [-1, 1]) wall(side * 3, -2, 0, 1, 4, side === o.s ? { 1: 'hole' } : {});
    // the dark inside the doorway, and a door hanging by one hinge
    const out = o.d === 's' ? 0.3 : -0.3;
    T(0.9, 0.03, 0.9, 0, 0.02, door, 0x0b0908);
    T(0.82, 1.55, 0.07, -0.72, 0.8, door + out * 1.6, 0x32241a, out > 0 ? -0.55 : 0.55, 0.05);
    if (H > 2) {
      // stepped gables at both ends, and rafters where the roof was
      for (const side of [-3, 3]) for (const [d, h] of [[3.6, 0], [2.3, 0.42], [1.0, 0.84]]) if (!(h > 0.6 && side === o.s * 3)) S(0.72, 0.44, d, side, H + 0.2 + h, -0.5);
      T(6.4, 0.12, 0.12, 0, H + 1.15, -0.5);
      for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) T(0.09, 0.09, 2.85, i * 1.25, H + 0.56, -0.5 + s * 1.27, 0x2a1f17, 0, 0, s * 0.43);
      // one slope of slates still on, over one end
      if (o.roof) {
        const rx = -o.s * (o.roof === 2 ? 1.4 : 1.9), rw = o.roof === 2 ? 3.6 : 2.6, back = o.d === 's' ? -1 : 1;
        for (let n = 0; n < 4; n++) T(rw - n * 0.16, 0.07, 0.8, rx, H + 1.12 - n * 0.3, -0.5 + back * (0.34 + n * 0.66), n % 2 ? 0x23222a : 0x2c2b33, 0, 0, back * 0.43);
      }
    }
    g.add(new THREE.Mesh(mk(stones), stoneMat), new THREE.Mesh(mk(timber), woodMat));
  }

  function thing(o, x, y, g, u) {
    const k = o.k;
    if (k === 'out' || k === 'back') {
      hull(g, false);
      g.position.y = 0.02;
      // the stern post and its lamp, so the boat is found from the shore
      addM(g, cyl(0.04, 0.05, 1.5, 6), wood, -0.8, 0.75, 0.25);
      addM(g, box(0.16, 0.2, 0.16), glow(0xffa030, 1.9), -0.8, 1.55, 0.25);
      addM(g, box(0.22, 0.05, 0.22), iron, -0.8, 1.68, 0.25);
      g.rotation.y = k === 'out' ? Math.PI : 0;
      u.boat = 1;
    } else if (k === 'board') {
      for (const s of [-1, 1]) addM(g, cyl(0.045, 0.06, 1.75, 6), wood, s * 0.42, 0.87, 0);
      addM(g, box(1.16, 0.56, 0.07), wood, 0, 1.62, 0);
      addM(g, box(1.0, 0.42, 0.02), std(0xb4a888, 0.95), 0, 1.62, 0.046);
    } else if (k === 'shell') {
      shell(o, x, y, g);
    } else if (k === 'gable') {
      g.rotation.y = o.face || 0;
      // a broken end wall: two empty windows and the stepped stumps of the roof line
      for (const s of [-1, 0, 1]) addM(g, box(0.26, 1.9, 0.34), stone, s * 0.95, 0.95, 0);
      for (const s of [-1, 1]) {
        addM(g, box(0.7, 0.75, 0.3), stone, s * 0.48, 0.38, 0);
        addM(g, box(0.7, 0.3, 0.3), stone, s * 0.48, 1.75, 0);
        addM(g, box(0.72, 0.09, 0.36), wood, s * 0.48, 1.56, 0);
      }
      addM(g, box(1.35, 0.42, 0.3), stone, -0.12, 2.1, 0);
      addM(g, box(0.68, 0.36, 0.3), stone, -0.24, 2.48, 0);
      addM(g, box(0.3, 0.26, 0.3), stone, -0.3, 2.78, 0);
      addM(g, box(1.7, 0.1, 0.1), wood, 0.35, 2.15, 0.1).rotation.z = -0.42;
    } else if (k === 'rack') {
      g.rotation.y = o.face || 0;
      for (const s of [-1, 1]) { addM(g, cyl(0.04, 0.06, 1.7, 6), wood, s * 0.75, 0.85, -0.14).rotation.x = 0.18; addM(g, cyl(0.04, 0.06, 1.7, 6), wood, s * 0.75, 0.85, 0.14).rotation.x = -0.18; }
      for (const h of [1.0, 1.62]) addM(g, box(1.7, 0.06, 0.06), wood, 0, h, 0);
      // dipped wicks hanging to set, and one hide
      for (let n = 0; n < 9; n++) { const len = 0.34 + (n % 3) * 0.1; addM(g, cyl(0.022, 0.035, len, 5), wax, -0.64 + n * 0.16, 1.6 - len / 2, 0); }
      addM(g, box(0.62, 0.62, 0.015), hide, -0.2, 0.68, 0);
    } else if (k === 'table') {
      g.rotation.y = o.face || 0;
      for (const sx of [-0.6, 0.6]) for (const sz of [-0.26, 0.26]) addM(g, box(0.1, 0.72, 0.1), wood, sx, 0.36, sz);
      addM(g, box(1.45, 0.09, 0.72), pale, 0, 0.77, 0);
      addM(g, box(0.9, 0.012, 0.6), hide, -0.15, 0.825, 0);
      addM(g, box(0.5, 0.012, 0.5), hide, 0.72, 0.6, 0).rotation.z = -1.25;
      addM(g, box(0.34, 0.035, 0.05), iron, 0.4, 0.84, 0.14).rotation.y = 0.5;
      addM(g, box(0.16, 0.09, 0.12), stone, 0.45, 0.86, -0.18);
      addM(g, cyl(0.05, 0.06, 0.2, 6), wax, -0.58, 0.92, -0.22);
      flame(g, u, -0.58, 1.02, -0.22, 0.5);
    } else if (k === 'hulk') {
      // a wreck thrown up on the shingle: keel, bare ribs, what is left of the planking, and a snapped mast
      g.rotation.y = o.face || 0;
      const lean = new THREE.Group();
      lean.rotation.x = 0.32;
      g.add(lean);
      addM(lean, box(3.6, 0.2, 0.22), wood, 0, 0.1, 0);
      addM(lean, box(0.2, 1.5, 0.22), wood, 1.86, 0.66, 0).rotation.z = -0.42;
      addM(lean, box(0.14, 1.15, 1.3), wood, -1.78, 0.6, 0);
      for (let n = 0; n < 7; n++) for (const s of [-1, 1]) {
        const x0 = -1.35 + n * 0.45, h = s < 0 ? 1.15 - (n % 3) * 0.12 : 0.75 - (n % 4) * 0.14;
        addM(lean, box(0.1, 0.62, 0.1), pale, x0, 0.34, s * 0.5).rotation.x = s * 0.9;
        addM(lean, box(0.09, h, 0.09), pale, x0, 0.52 + h / 2, s * 0.76).rotation.x = s * 0.08;
      }
      for (let n = 0; n < 4; n++) addM(lean, box(3.3 - n * 0.5, 0.2, 0.07), n % 2 ? wood : pale, -0.15 - n * 0.22, 0.28 + n * 0.23, -0.52 - n * 0.1).rotation.x = -(0.7 - n * 0.2);
      addM(lean, box(1.3, 0.2, 0.07), wood, -1.0, 0.3, 0.55).rotation.x = 0.7;
      addM(g, cyl(0.07, 0.12, 2.4, 6), wood, 0.25, 1.05, -0.1).rotation.z = -0.3;
      addM(g, box(0.06, 0.06, 1.5), wood, 0.5, 1.85, -0.1).rotation.x = 0.2;
      addM(g, box(0.02, 0.75, 0.9), hide, 0.46, 1.45, 0.12).rotation.x = 0.2;
    } else if (k === 'candle') {
      addM(g, cyl(0.3, 0.42, 0.12, 9), wax, 0, 0.06, 0);
      for (const [dx, dz, h, r] of [[0, 0, 0.72, 0.13], [0.2, 0.1, 0.42, 0.09], [-0.17, 0.14, 0.3, 0.08]]) {
        addM(g, cyl(r * 0.85, r, h, 8), wax, dx, h / 2, dz);
        for (let n = 0; n < 4; n++) addM(g, box(0.035, h * 0.4, 0.035), wax, dx + Math.cos(n * 1.7) * r, h * 0.7 - (n % 2) * 0.1, dz + Math.sin(n * 1.7) * r);
      }
      flame(g, u, 0, 0.74, 0, 1);
    } else if (k === 'vat') {
      addM(g, cyl(0.46, 0.38, 0.62, 10), wood, 0, 0.31, 0);
      for (const h of [0.14, 0.52]) addM(g, cyl(0.47, 0.45, 0.06, 10), iron, 0, h, 0);
      addM(g, cyl(0.42, 0.42, 0.03, 10), lime, 0, 0.62, 0);
      addM(g, box(0.05, 0.9, 0.05), pale, 0.16, 0.8, 0.05).rotation.z = -0.4;
    } else if (k === 'frame') {
      for (const s of [-1, 1]) addM(g, box(0.09, 1.75, 0.09), wood, s * 0.5, 0.87, 0);
      for (const h of [0.35, 1.68]) addM(g, box(1.14, 0.09, 0.09), wood, 0, h, 0);
      addM(g, box(0.7, 1.0, 0.015), hide, 0, 1.02, 0);
      for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) addM(g, box(0.2, 0.012, 0.012), iron, sx * 0.4, 1.02 + sy * 0.52, 0).rotation.z = sx * sy * 0.55;
    } else if (k === 'desk') {
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.2, 0.2]) addM(g, box(0.07, 0.72, 0.07), wood, sx, 0.36, sz);
      const top = addM(g, box(0.8, 0.06, 0.56), pale, 0, 0.8, 0);
      top.rotation.x = 0.28;
      addM(top, box(0.5, 0.02, 0.36), hide, -0.04, 0.045, 0);
      addM(top, box(0.26, 0.03, 0.035), iron, 0.24, 0.06, 0.08).rotation.y = 0.7;
      for (let n = 0; n < 7; n++) addM(g, box(0.12, 0.008, 0.05), hide, Math.cos(n * 2.4) * 0.45, 0.01, Math.sin(n * 2.4) * 0.4).rotation.y = n;
      addM(g, cyl(0.035, 0.045, 0.16, 6), wax, -0.3, 0.98, -0.18);
      flame(g, u, -0.3, 1.06, -0.18, 0.45);
    }
  }
  return { thing };
}
