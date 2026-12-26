// What stands on Palehythe: the boats and jetty posts, blank name boards, wrecks, the great candles,
// lime vats, and the Scraping House's frames and desks.
const WOOD = 0x32261c, PALE_WOOD = 0x5a5044, IRON = 0x2a2624, TALLOW = 0xbdae84, HIDE = 0xa8987a, LIME = 0x8a9a86;

export function palehytheModels({ THREE, std, glow, addM, lin }) {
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
      g.rotation.y = o.face || 0;
      const lean = new THREE.Group();
      lean.rotation.x = 0.45;
      lean.scale.setScalar(1.35);
      g.add(lean);
      hull(lean, true);
      for (let n = 0; n < 6; n++) for (const s of [-1, 1]) addM(lean, box(0.06, 0.62 - (n % 3) * 0.14, 0.06), wood, -0.75 + n * 0.3, 0.34, s * 0.42).rotation.x = s * 0.45;
      addM(g, cyl(0.04, 0.07, 1.7, 6), wood, 0.2, 0.7, 0).rotation.z = -0.55;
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
