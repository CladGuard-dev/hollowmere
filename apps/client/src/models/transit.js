/* The wagon and the ferry that wait at their stops. Built from shaped parts with painted planks and worn
   cloth, then joined by material so a whole vessel costs a handful of draws. */

/** A small painted texture; `paint` gets the 2D context, its size and a repeatable random. */
function painted(THREE, size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  let n = 7;
  paint(c.getContext('2d'), size, () => (n = (n * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
const planks = (base) => (x, s, rnd) => {
  x.fillStyle = base; x.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += s / 6) {
    x.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.25})`; x.fillRect(0, y, s, s / 6);
    for (let i = 0; i < 26; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(255,230,190,.10)'; x.fillRect(rnd() * s, y + rnd() * (s / 6), 6 + rnd() * 30, 1); }
    x.fillStyle = 'rgba(0,0,0,.75)'; x.fillRect(0, y, s, 2);
    x.fillRect(rnd() * s, y, 2, s / 6);
  }
};
const cloth = (base, band) => (x, s, rnd) => {
  x.fillStyle = base; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${rnd() < 0.7 ? '40,28,16' : '225,210,180'},${0.04 + rnd() * 0.1})`; x.beginPath(); x.ellipse(rnd() * s, rnd() * s, 3 + rnd() * 24, 3 + rnd() * 14, rnd() * 3, 0, 7); x.fill(); }
  if (band) { x.fillStyle = band; x.fillRect(0, s * 0.42, s, s * 0.16); }
  x.strokeStyle = 'rgba(30,20,10,.55)'; x.lineWidth = 2;
  for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo((k * s) / 5, 0); x.lineTo((k * s) / 5 + (rnd() - 0.5) * 6, s); x.stroke(); }
  for (let i = 0; i < 4; i++) { const px = rnd() * (s - 26), py = rnd() * (s - 22); x.fillStyle = `rgba(${i % 2 ? '96,78,52' : '150,132,98'},.85)`; x.fillRect(px, py, 16 + rnd() * 10, 14 + rnd() * 8); x.setLineDash([3, 3]); x.strokeRect(px, py, 20, 18); x.setLineDash([]); }
};

export function makeTransit({ THREE, std, glow, halo, beast }) {
  const tex = (paint) => painted(THREE, 128, paint);
  const M = {
    wood: std(0xffffff, 0.85, 0, { map: tex(planks('#6e4a2a')) }),
    hull: std(0xffffff, 0.8, 0, { map: tex(planks('#4c3018')), side: THREE.DoubleSide }),
    beam: std(0x2b1c10, 0.95), iron: std(0x2c2e33, 0.55, 0.5), rope: std(0x6f5c3c, 1), leather: std(0x241610, 0.7),
    brass: std(0x9a7430, 0.4, 0.7), red: std(0x4a1612, 0.95), sack: std(0x7d6b4a, 1),
    tilt: std(0xffffff, 1, 0, { map: tex(cloth('#94825e')), side: THREE.DoubleSide }),
    sail: std(0xffffff, 1, 0, { map: tex(cloth('#a89470', 'rgba(86,24,18,.9)')), side: THREE.DoubleSide }),
    lamp: glow(0xffa850, 2.4),
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const UP = V(0, 1, 0);

  /** Parts are gathered here and joined at the end, one mesh to a material. */
  function yard() {
    const parts = new Map();
    const put = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
      let list = parts.get(mat);
      if (!list) parts.set(mat, (list = []));
      list.push((geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m));
    };
    const box = (mat, w, h, d, x, y, z, rx, ry, rz) => put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
    const rod = (mat, a, b, r, r2 = r, sides = 5) => {
      const d = V(...b).sub(V(...a)), len = d.length();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
      put(new THREE.CylinderGeometry(r2, r, len, sides), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, e.x, e.y, e.z);
    };
    const build = (group) => {
      for (const [mat, list] of parts) {
        const out = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'uv']) {
          const all = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
          let at = 0;
          for (const g of list) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
          out.setAttribute(name, new THREE.BufferAttribute(all, name === 'uv' ? 2 : 3));
        }
        const mesh = new THREE.Mesh(out, mat);
        mesh.castShadow = mesh.receiveShadow = mat !== M.lamp;
        group.add(mesh);
      }
    };
    return { put, box, rod, build };
  }

  /** A lantern in an iron cage, with a soft glow about it. */
  function lantern(y, group, x, h, z) {
    y.box(M.lamp, 0.11, 0.15, 0.11, x, h, z);
    for (const sx of [-0.065, 0.065]) for (const sz of [-0.065, 0.065]) y.box(M.iron, 0.018, 0.19, 0.018, x + sx, h, z + sz);
    y.put(new THREE.ConeGeometry(0.12, 0.09, 4), M.iron, x, h + 0.14, z, 0, Math.PI / 4, 0);
    y.box(M.iron, 0.16, 0.03, 0.16, x, h - 0.1, z);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: 0xff9a40, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(x, h, z); s.scale.setScalar(1.1); group.add(s);
  }

  function barrel(y, x, h, z, r = 0.17) {
    y.put(new THREE.CylinderGeometry(r * 0.86, r, 0.2, 9), M.wood, x, h - 0.1, z);
    y.put(new THREE.CylinderGeometry(r, r * 0.86, 0.2, 9), M.wood, x, h + 0.1, z);
    for (const k of [-0.15, 0, 0.15]) y.put(new THREE.TorusGeometry(r * (k ? 0.93 : 1.01), 0.012, 4, 12), M.iron, x, h + k, z, Math.PI / 2);
  }
  const sack = (y, x, h, z, s = 1) => {
    y.put(new THREE.SphereGeometry(0.17 * s, 8, 6), M.sack, x, h, z);
    y.put(new THREE.ConeGeometry(0.07 * s, 0.12 * s, 6), M.sack, x, h + 0.18 * s, z);
    y.put(new THREE.TorusGeometry(0.04 * s, 0.012, 4, 8), M.rope, x, h + 0.15 * s, z, Math.PI / 2);
  };

  /** One spoked wheel shod with iron, gathered into a yard with its hub at (x, h, z). */
  function wheel(y, x, h, z, r) {
    const { put, box, rod } = y;
    put(new THREE.TorusGeometry(r, 0.022, 4, 20), M.iron, x, h, z, 0, Math.PI / 2);
    put(new THREE.TorusGeometry(r - 0.045, 0.035, 5, 20), M.wood, x, h, z, 0, Math.PI / 2);
    for (let k = 0; k < 5; k++) box(M.wood, 0.035, (r - 0.04) * 2, 0.042, x, h, z, (k * Math.PI) / 5);
    rod(M.beam, [x - 0.08, h, z], [x + 0.08, h, z], 0.085, 0.085, 8);
    rod(M.brass, [x - 0.11, h, z], [x + 0.11, h, z], 0.032, 0.032, 6);
  }

  /** The wagon, pointing along +z with its mule between the shafts. Given `loose`, each wheel is built as a
   *  group of its own and listed there (front left, front right, hind left, hind right), so it can turn or come off. */
  function wagon(body, loose) {
    const y = yard(), { put, box, rod } = y;
    // bed of planks on two frame rails, with boarded and railed sides
    box(M.wood, 1.0, 0.09, 1.75, 0, 0.66, -0.25);
    for (const x of [-0.36, 0.36]) box(M.beam, 0.1, 0.1, 1.9, x, 0.58, -0.22);
    for (const x of [-0.52, 0.52]) {
      for (const h of [0.79, 0.96]) box(M.wood, 0.05, 0.14, 1.75, x, h, -0.25);
      box(M.beam, 0.08, 0.06, 1.8, x, 1.07, -0.25);
      for (const z of [-1.08, -0.65, -0.2, 0.25, 0.6]) box(M.beam, 0.08, 0.46, 0.07, x * 1.04, 0.87, z);
    }
    for (const h of [0.79, 0.96]) box(M.wood, 1.02, 0.14, 0.05, 0, h, -1.12);
    for (const x of [-0.34, 0.34]) box(M.iron, 0.05, 0.36, 0.02, x, 0.88, -1.15);
    // axles and spoked wheels shod with iron, the hind pair the larger
    for (const [z, r] of [[-0.78, 0.47], [0.42, 0.37]]) {
      rod(M.beam, [-0.66, r + 0.03, z], [0.66, r + 0.03, z], 0.045);
      for (const x of [-0.62, 0.62]) {
        const h = r + 0.03;
        if (!loose) { wheel(y, x, h, z, r); continue; }
        const own = yard(), g = new THREE.Group();
        wheel(own, 0, 0, 0, r);
        own.build(g);
        g.position.set(x, h, z);
        body.add(g);
        loose[(z > 0 ? 0 : 2) + (x > 0 ? 0 : 1)] = { g, r, x, z };
      }
    }
    // the tilt: patched canvas sagging a little between three hoops, lashed down at the sides
    for (const [z, len] of [[-0.82, 0.55], [-0.27, 0.55]]) put(new THREE.CylinderGeometry(0.52, 0.52, len, 14, 1, true, Math.PI / 2, Math.PI), M.tilt, 0, 1.13, z, Math.PI / 2);
    for (const z of [-1.1, -0.545, 0.01]) {
      put(new THREE.TorusGeometry(0.545, 0.028, 4, 16, Math.PI), M.beam, 0, 1.13, z);
      for (const s of [-1, 1]) rod(M.rope, [s * 0.545, 1.14, z], [s * 0.57, 0.86, z + 0.04], 0.012);
    }
    rod(M.rope, [0, 1.68, -1.12], [0, 1.68, 0.02], 0.014);
    // the load left in the open, and the driver's board with its footrest
    barrel(y, 0.26, 0.92, 0.2); sack(y, -0.2, 0.85, 0.12); sack(y, -0.27, 0.83, 0.37, 0.85);
    box(M.wood, 0.98, 0.06, 0.26, 0, 1.13, 0.55);
    for (const x of [-0.45, 0.45]) box(M.beam, 0.06, 0.42, 0.08, x, 0.9, 0.55);
    box(M.wood, 0.7, 0.04, 0.2, 0, 0.76, 0.74, -0.35);
    // shafts run forward either side of the mule; reins come back to the board
    for (const x of [-0.3, 0.3]) { rod(M.wood, [x * 0.9, 0.62, 0.6], [x, 0.78, 2.15], 0.032); rod(M.leather, [x * 0.45, 1.17, 0.66], [x * 0.55, 1.17, 2.12], 0.009); }
    rod(M.beam, [-0.34, 0.62, 0.86], [0.34, 0.62, 0.86], 0.03);
    // collar, saddle cloth and girth, lying on the mule's own shape
    put(new THREE.TorusGeometry(0.205, 0.04, 6, 16), M.leather, 0, 1.02, 1.99, -0.55);
    for (const x of [-0.12, 0.12]) put(new THREE.SphereGeometry(0.028, 6, 5), M.brass, x, 1.2, 1.95);
    put(new THREE.CylinderGeometry(0.29, 0.29, 0.3, 14, 1, true, -1.25, 2.5), M.red, 0, 0.94, 1.55, Math.PI / 2, Math.PI);
    put(new THREE.TorusGeometry(0.285, 0.018, 4, 18), M.leather, 0, 0.93, 1.66);
    for (const x of [-0.29, 0.29]) rod(M.leather, [x, 0.9, 1.97], [x, 0.78, 1.55], 0.014);
    lantern(y, body, 0.57, 1.36, 0.62);
    rod(M.iron, [0.45, 1.16, 0.56], [0.57, 1.55, 0.62], 0.016);
    y.build(body);
    const mule = beast('moor_mule');
    mule.g.scale.setScalar(1.12);
    mule.g.position.set(0, 0, 1.62);
    body.add(mule.g);
    return mule;
  }

  /* half the hull's width and the height of its rail, at places from stern (-1) to stem (1) */
  const HULL = [[-1, 0.34, 1.06], [-0.82, 0.55, 0.86], [-0.55, 0.71, 0.66], [-0.2, 0.78, 0.57], [0.2, 0.77, 0.57], [0.55, 0.66, 0.66], [0.82, 0.38, 0.84], [1, 0.03, 1.16]];
  const HALF = 2.35, MID = 0.9;

  function hullGeometry() {
    const pos = [], uv = [];
    // one section, rail down to keel and up to the other rail
    const ring = ([u, b, rail]) => [[-b, rail], [-b * 1.04, rail * 0.55], [-b * 0.82, 0.02], [-b * 0.38, -0.24], [0, -0.32], [b * 0.38, -0.24], [b * 0.82, 0.02], [b * 1.04, rail * 0.55], [b, rail]].map(([z, h]) => [u * HALF * (h < 0.1 ? 0.9 : 1), h, z + MID]);
    const rings = HULL.map(ring);
    const tri = (a, b, c) => { for (const p of [a, b, c]) { pos.push(...p); uv.push(p[0] * 0.55, p[1] * 1.3); } };
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j + 1 < rings[i].length; j++) {
      tri(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1]); tri(rings[i][j], rings[i + 1][j + 1], rings[i][j + 1]);
    }
    const stern = rings[0]; for (let j = 1; j + 1 < stern.length; j++) tri(stern[0], stern[j], stern[j + 1]);
    // the deck, a step below the rail
    for (let i = 0; i + 1 < HULL.length; i++) {
      const [u0, b0] = HULL[i], [u1, b1] = HULL[i + 1], a = [u0 * HALF, 0.38, MID - b0 * 0.96], b = [u1 * HALF, 0.38, MID - b1 * 0.96], c = [u1 * HALF, 0.38, MID + b1 * 0.96], d = [u0 * HALF, 0.38, MID + b0 * 0.96];
      tri(a, c, b); tri(a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  /** A square sail hung from the yard, bellied by the wind. */
  function sailGeometry(w, h) {
    const g = new THREE.PlaneGeometry(w, h, 10, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / (w / 2), v = p.getY(i) / h + 0.5;
      p.setZ(i, (1 - x * x) * Math.sin(v * Math.PI * 0.85) * 0.34);
      p.setX(i, p.getX(i) * (1 - (1 - v) * 0.06));
      p.setY(i, p.getY(i) + x * x * (1 - v) * -0.08);
    }
    g.computeVertexNormals();
    return g;
  }

  /** The ferry, lying broadside to the jetty with its stern to -x. */
  function ship(body) {
    const y = yard(), { put, box, rod } = y;
    put(hullGeometry(), M.hull);
    // rail, a wale along each side, ribs showing inboard
    for (let i = 0; i + 1 < HULL.length; i++) for (const s of [-1, 1]) {
      const [u0, b0, r0] = HULL[i], [u1, b1, r1] = HULL[i + 1];
      rod(M.beam, [u0 * HALF, r0, MID + s * b0], [u1 * HALF, r1, MID + s * b1], 0.05);
      rod(M.beam, [u0 * HALF, r0 * 0.55, MID + s * b0 * 1.06], [u1 * HALF, r1 * 0.55, MID + s * b1 * 1.06], 0.035);
    }
    // stem and sternpost, curling up
    rod(M.beam, [HALF * 0.9, -0.22, MID], [HALF, 1.16, MID], 0.06);
    rod(M.beam, [HALF, 1.16, MID], [HALF + 0.2, 1.62, MID], 0.06, 0.04);
    rod(M.beam, [HALF + 0.2, 1.62, MID], [HALF + 0.05, 1.82, MID], 0.04, 0.02);
    rod(M.beam, [-HALF * 0.9, -0.22, MID], [-HALF, 1.1, MID], 0.06);
    // the stern deck and its rail
    box(M.wood, 0.95, 0.07, 1.04, -HALF * 0.72, 0.93, MID);
    for (const x of [-2.12, -1.7, -1.24]) for (const s of [-0.5, 0.5]) box(M.beam, 0.05, 0.62, 0.05, x, 0.92, MID + s);
    for (const s of [-0.5, 0.5]) box(M.beam, 0.95, 0.045, 0.045, -1.68, 1.24, MID + s);
    box(M.beam, 0.045, 0.045, 1.04, -1.24, 1.24, MID);
    rod(M.wood, [-HALF - 0.05, -0.1, MID], [-HALF - 0.12, 0.5, MID], 0.09, 0.03);
    rod(M.wood, [-HALF - 0.1, 0.5, MID], [-1.7, 1.2, MID], 0.025);
    // mast, yard, crow's nest and pennant
    const mx = 0.15;
    rod(M.beam, [mx, 0.35, MID], [mx, 3.65, MID], 0.085, 0.05, 8);
    rod(M.wood, [mx - 1.2, 2.92, MID + 0.08], [mx + 1.2, 2.92, MID + 0.08], 0.045, 0.045, 7);
    put(new THREE.CylinderGeometry(0.2, 0.15, 0.2, 8, 1, true), M.hull, mx, 3.24, MID);
    put(new THREE.TorusGeometry(0.2, 0.022, 4, 10), M.beam, mx, 3.34, MID, Math.PI / 2);
    box(M.red, 0.55, 0.16, 0.015, mx + 0.3, 3.62, MID);
    put(sailGeometry(2.15, 1.65), M.sail, mx, 2.06, MID + 0.12);
    // standing rigging: stays to stem and stern, shrouds with their rungs, sheets from the sail
    for (const end of [[HALF + 0.1, 1.4, MID], [-HALF, 1.1, MID]]) rod(M.rope, [mx, 3.45, MID], end, 0.011);
    for (const s of [-1, 1]) {
      const feet = [[mx - 0.45, 0.62, MID + s * 0.75], [mx + 0.45, 0.62, MID + s * 0.75]];
      for (const f of feet) rod(M.rope, f, [mx, 3.15, MID], 0.012);
      for (let k = 1; k < 7; k++) { const t = k / 8; rod(M.rope, feet[0].map((v, i) => v + ([mx, 3.15, MID][i] - v) * t), feet[1].map((v, i) => v + ([mx, 3.15, MID][i] - v) * t), 0.008); }
      rod(M.rope, [mx + s * 1.2, 2.92, MID + 0.08], [mx + s * 1.6, 0.62, MID - 0.7], 0.009);
      rod(M.rope, [mx + s * 1.0, 1.25, MID + 0.15], [mx + s * 1.3, 0.6, MID - 0.72], 0.009);
    }
    // cargo, a coil of rope, fenders along the jetty side, and the gangplank
    barrel(y, 0.95, 0.58, MID + 0.3); barrel(y, 1.3, 0.58, MID + 0.1, 0.14); sack(y, -0.6, 0.52, MID + 0.3); sack(y, -0.85, 0.5, MID + 0.1, 0.85);
    box(M.wood, 0.36, 0.3, 0.36, -0.55, 0.53, MID - 0.25, 0, 0.3);
    for (let k = 0; k < 3; k++) put(new THREE.TorusGeometry(0.17 - k * 0.04, 0.025, 4, 12), M.rope, 1.6, 0.42 + k * 0.03, MID, Math.PI / 2);
    for (const x of [-1.0, 0, 1.0]) { put(new THREE.TorusGeometry(0.13, 0.055, 5, 10), M.leather, x, 0.3, MID - 0.84); rod(M.rope, [x, 0.43, MID - 0.84], [x, 0.6, MID - 0.79], 0.01); }
    box(M.wood, 0.42, 0.04, 0.75, -0.2, 0.62, MID - 1.05, -0.16);
    lantern(y, body, -HALF + 0.14, 1.55, MID);
    rod(M.iron, [-HALF + 0.14, 0.95, MID], [-HALF + 0.14, 1.42, MID], 0.018);
    lantern(y, body, mx + 0.12, 1.12, MID - 0.14);
    y.build(body);
  }

  /** What stays when the wagon or ship has gone: lamp posts, the waiting bench, crates on the landing. */
  function landing(group, ferry) {
    const y = yard(), { box, rod } = y;
    if (ferry) {
      rod(M.beam, [-0.45, 0.1, -0.75], [-0.45, 1.85, -0.75], 0.055, 0.045, 7);
      rod(M.iron, [-0.45, 1.82, -0.75], [-0.18, 1.82, -0.75], 0.02);
      lantern(y, group, -0.18, 1.62, -0.75);
      box(M.wood, 0.34, 0.3, 0.34, 0.36, 0.4, -1.4, 0, 0.4); barrel(y, 0.34, 0.45, -1.85, 0.15);
      // the line that holds her
      rod(M.rope, [0.4, 0.5, -0.45], [1.3, 0.66, 0.2], 0.016);
    } else {
      rod(M.beam, [-0.9, 0, 0.3], [-0.9, 1.9, 0.3], 0.055, 0.045, 7);
      box(M.wood, 0.66, 0.28, 0.05, -0.9, 1.6, 0.3); box(M.iron, 0.7, 0.03, 0.07, -0.9, 1.76, 0.3);
      lantern(y, group, -0.9, 2.02, 0.3);
      box(M.wood, 0.95, 0.07, 0.3, -1.1, 0.36, -0.55);
      for (const x of [-1.46, -0.74]) box(M.beam, 0.08, 0.34, 0.26, x, 0.17, -0.55);
    }
    y.build(group);
  }

  return { wagon, ship, landing };
}
