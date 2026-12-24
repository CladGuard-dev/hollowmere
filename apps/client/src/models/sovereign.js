// What stands in the Sovereign Hall: a flagged floor, the door, black stone pillars, iron braziers, the
// lectern, hanging banners, and the pages that rise when the Chronicle is finished.
const STONE = 0x55504c, DARK = 0x2c2927, IRON = 0x2a2624, OXBLOOD = 0x4a1014, GOLD = 0xa8842e, VELLUM = 0xc8b48a;

export function sovereignModels({ THREE, std, glow, addM, lin }) {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
  const stone = std(STONE, 0.95, 0, { flatShading: true }), dark = std(DARK, 0.9, 0, { flatShading: true }), iron = std(IRON, 0.5, 0.6), gold = std(GOLD, 0.4, 0.7), cloth = std(OXBLOOD, 0.95, 0, { side: THREE.DoubleSide }), vellum = std(VELLUM, 0.9);

  function piece(g, k, u) {
    if (k === 'door') {
      for (const s of [-1, 1]) { addM(g, box(0.22, 2.5, 0.5), dark, s * 0.6, 1.25, 0); addM(g, box(0.44, 1.9, 0.16), std(0x2a1a10, 0.85), s * 0.23, 0.95, 0); for (const y of [0.45, 1.35]) addM(g, box(0.4, 0.07, 0.2), iron, s * 0.23, y, 0); }
      addM(g, box(1.6, 0.3, 0.62), stone, 0, 2.55, 0); addM(g, box(0.36, 0.36, 0.66), gold, 0, 2.55, 0).rotation.z = Math.PI / 4;
    } else if (k === 'pillar') {
      addM(g, box(0.8, 0.3, 0.8), stone, 0, 0.15, 0); addM(g, cyl(0.27, 0.32, 2.7), dark, 0, 1.65, 0); addM(g, box(0.72, 0.2, 0.72), stone, 0, 3.1, 0);
      addM(g, box(0.58, 1.7, 0.04), cloth, 0, 1.85, 0.36); addM(g, box(0.62, 0.05, 0.08), gold, 0, 2.72, 0.36); addM(g, box(0.14, 0.14, 0.02), gold, 0, 2.1, 0.39).rotation.z = Math.PI / 4;
    } else if (k === 'brazier') {
      for (let n = 0; n < 3; n++) { const a = n * 2.1; addM(g, box(0.06, 0.8, 0.06), iron, Math.cos(a) * 0.17, 0.4, Math.sin(a) * 0.17); }
      addM(g, cyl(0.34, 0.2, 0.24, 10), iron, 0, 0.9, 0);
      u.fl = [[0xff3a0a, 0.24, 0.62, 5], [0xff8a1a, 0.16, 0.48, 6], [0xffd060, 0.09, 0.32, 8]].map(([c, r, h, i]) => addM(g, new THREE.ConeGeometry(r, h, 7), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(i), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 1.0 + h / 2, 0));
      u.anim = 1; u.fire = 1;
    } else if (k === 'lectern') {
      addM(g, box(0.6, 0.12, 0.5), stone, 0, 0.06, 0); addM(g, box(0.16, 0.95, 0.16), dark, 0, 0.58, 0);
      const top = new THREE.Group(); top.position.set(0, 1.1, 0); top.rotation.x = 0.38; g.add(top);
      addM(top, box(0.86, 0.07, 0.58), dark, 0, 0, 0);
      for (const s of [-1, 1]) { const leaf = addM(top, box(0.36, 0.06, 0.46), vellum, s * 0.19, 0.07, 0); leaf.rotation.z = s * 0.09; for (let n = 0; n < 6; n++) addM(leaf, box(0.27 - (n % 3) * 0.04, 0.004, 0.022), std(0x2a1e14, 0.9), 0, 0.033, -0.15 + n * 0.06); }
      addM(top, box(0.04, 0.02, 0.5), cloth, 0, 0.11, 0.02);
    }
  }

  /** The floor, laid to the ground's own heights, and the dais under the Chronicler. */
  function floor(h, height) {
    const pos = [], col = [];
    const tri = (a, b, c, colour) => { for (const v of [a, b, c]) { pos.push(...v); col.push(colour.r, colour.g, colour.b); } };
    const flag = (x0, z0, x1, z1, colour, lift) => {
      const at = (x, z) => [x, height(x, z) + lift, z];
      tri(at(x0, z0), at(x0, z1), at(x1, z1), colour); tri(at(x0, z0), at(x1, z1), at(x1, z0), colour);
    };
    const mid = h.door.x + 0.5;
    for (let z = h.y0 + 1; z < h.y1 + 1; z++) for (let x = h.x0 + 1; x < h.x1; x++) {
      if (z === h.y1 && x !== h.door.x) continue;
      const n = ((x * 73856093) ^ (z * 19349663)) >>> 0, runner = Math.abs(x + 0.5 - mid) < 1.4;
      const c = lin(runner ? 0x3c1416 : (x + z) % 2 ? 0x4a4643 : 0x3a3734).multiplyScalar(0.86 + (n % 29) / 100);
      flag(x + 0.02, z + 0.02, x + 0.98, z + 0.98, c, 0.035);
      if (Math.abs(x + 0.5 - mid) === 1) flag(x + (x + 0.5 < mid ? 0.0 : 0.84), z, x + (x + 0.5 < mid ? 0.16 : 1.0), z + 1, lin(GOLD), 0.042);
    }
    // a seal in gold before the dais
    const cz = h.chronicler.y + 4.5, ring = lin(GOLD);
    for (const [r0, r1] of [[1.55, 1.7], [1.05, 1.12]]) for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2, b = (i + 1) / 40 * Math.PI * 2, at = (t, r) => [mid + Math.cos(t) * r, height(mid, cz) + 0.05, cz + Math.sin(t) * r];
      tri(at(a, r0), at(b, r1), at(a, r1), ring); tri(at(a, r0), at(b, r0), at(b, r1), ring);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Loose leaves and embers spiralling up round one spot. */
  function pages(n = 90) {
    const g = new THREE.Group(), leaf = new THREE.PlaneGeometry(0.17, 0.23);
    const mats = [new THREE.MeshBasicMaterial({ color: lin(VELLUM), side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: lin(0xffa030).multiplyScalar(3), side: THREE.DoubleSide })];
    const all = Array.from({ length: n }, (_, i) => {
      const m = new THREE.Mesh(leaf, mats[i % 3 ? 0 : 1]);
      if (!(i % 3)) m.scale.setScalar(0.25);
      g.add(m);
      return { m, a: i * 2.39996, r: 0.75 + (i % 11) * 0.12, v: 0.28 + (i % 7) * 0.05, h: (i / n) * 3.6 };
    });
    const update = (t) => {
      for (const p of all) {
        const y = (p.h + t * p.v) % 3.6, a = p.a + t * (1.1 - p.r * 0.3), r = p.r * (0.6 + y * 0.22);
        p.m.position.set(Math.cos(a) * r, 0.1 + y, Math.sin(a) * r);
        p.m.rotation.set(t * p.v * 3 + p.a, -a, t * 1.3 + p.a);
      }
    };
    update(0);
    return { group: g, update };
  }
  return { piece, floor, pages };
}
