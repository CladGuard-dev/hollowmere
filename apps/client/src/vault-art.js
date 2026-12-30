// The Drowned Vault's own shapes: its wet stone, what lies in it, the sluice wheel, the way up and the way down.
const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`;
const cloak = (cloth, edge, mark) => svg(`<path d="M24 8q8-5 16 0l5 8 9 38-7-3-3 8-6-6-6 8-6-8-6 6-3-8-7 3 9-38z" fill="${cloth}" stroke="${edge}" stroke-width="2.5"/><path d="M32 24v18M25 30h14" stroke="${mark}" stroke-width="3"/>`);
/** A Salt Mark: a sea-green coin stamped with a stair going down. */
export const SALT_MARK = svg('<circle cx="32" cy="32" r="28" fill="#1c5248" stroke="#8fd8c0" stroke-width="4"/><path d="M16 22h10v8h10v8h10v10" fill="none" stroke="#d8fff0" stroke-width="5"/>');
export const VAULT_SEAL = svg('<circle cx="32" cy="32" r="29" fill="#0e2e2a" stroke="#2e6a5a" stroke-width="3"/><path d="M14 44V26q18-22 36 0v18" fill="none" stroke="#c8b890" stroke-width="4"/><path d="M8 40q6-6 12 0t12 0t12 0t12 0M10 50q6-6 11 0t11 0t11 0t11 0" fill="none" stroke="#5fd8b4" stroke-width="3.5"/>');
export const WARE_ART = {
  drowned_shroud: cloak('#122420', '#2e5a44', '#8ac8a8'),
  sunken_mantle: cloak('#0e1c30', '#8a6a24', '#c8a23c'),
  drowners_lantern: svg('<path d="M32 6v10" stroke="#8a8a80" stroke-width="3"/><path d="M20 18h24l-4-4H24zM22 48h20l3 6H19z" fill="#24403a" stroke="#8a8a80"/><path d="M23 18v30M41 18v30" stroke="#8a8a80" stroke-width="3"/><path d="M32 22q11 14 0 24q-11-10 0-24z" fill="#3ad8b0"/>'),
};

export function createVaultArt(THREE) {
  const col = (c) => new THREE.Color(c).convertSRGBToLinear();
  const solid = (c, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: col(c), roughness: rough, metalness: metal });
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(k) });
  const M = {
    stone: solid('#3d4240', 0.95), dark: solid('#242a2a', 0.98), cap: solid('#565c56', 0.9), weed: solid('#1f3a26', 1), bone: solid('#b9ad90', 0.8),
    iron: solid('#26282a', 0.45, 0.75), oak: solid('#2c1d12', 0.9), silver: solid('#8b949a', 0.4, 0.85), gold: solid('#b08a34', 0.35, 0.9),
    bronze: solid('#7a5a2e', 0.45, 0.8), leather: solid('#4a3020', 0.85), verdigris: solid('#3e6a58', 0.6, 0.55), red: solid('#5a1810', 0.7),
    flame: lit('#59e0b0', 2.4), ember: lit('#ff9a3c', 2.2), glint: lit('#d8fff0', 2.2),
  };
  // treasure holds its own shine: there is little down there for metal to catch
  const shine = (c, k = 0.45) => new THREE.MeshStandardMaterial({ color: col(c), roughness: 0.3, metalness: 0.55, emissive: col(c), emissiveIntensity: k });
  Object.assign(M, { silver: shine('#c4d2dc'), gold: shine('#e0a830', 0.35), bronze: shine('#c88438'), verdigris: shine('#3a9a78', 0.14), red: shine('#e0242c', 0.8), leather: shine('#8a5a30', 0.25), oak: shine('#5a3418', 0.2) });
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const part = (g, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };

  /** Something worth carrying off, lying on the floor. */
  function find(kind) {
    const g = new THREE.Group();
    if (kind === 'coins') {
      part(g, new THREE.SphereGeometry(0.17, 9, 7), M.leather, 0, 0.12, 0).scale.y = 0.75;
      part(g, Cyl(0.04, 0.07, 0.1), M.leather, 0, 0.27, 0);
      // spilled open, so that it is never taken for one of the clay urns
      for (let i = 0; i < 14; i++) part(g, Cyl(0.065, 0.065, 0.025, 10), M.gold, 0.08 + ((i * 0.137) % 0.3), 0.02 + (i % 3) * 0.028, -0.16 + ((i * 0.211) % 0.34)).rotation.z = ((i % 5) - 2) * 0.12;
    } else if (kind === 'plate') {
      part(g, Cyl(0.27, 0.2, 0.05, 18), M.silver, 0, 0.05, 0).rotation.x = 0.25;
      for (const [r, m] of [[0.25, M.gold], [0.15, M.iron]]) part(g, new THREE.TorusGeometry(r, 0.014, 5, 22), m, 0, 0.09, 0).rotation.x = Math.PI / 2 + 0.25;
      part(g, new THREE.OctahedronGeometry(0.05), M.red, 0, 0.1, 0);
    } else if (kind === 'goblet' || kind === 'chalice') {
      const big = kind === 'chalice', m = big ? M.gold : M.silver, s = big ? 1.3 : 1;
      part(g, Cyl(0.11 * s, 0.13 * s, 0.04, 12), m, 0, 0.02, 0);
      part(g, Cyl(0.03 * s, 0.03 * s, 0.2 * s), m, 0, 0.13 * s, 0);
      part(g, Cyl(0.15 * s, 0.06 * s, 0.17 * s, 12), m, 0, 0.3 * s, 0);
      if (big) for (let i = 0; i < 5; i++) part(g, new THREE.OctahedronGeometry(0.035), M.red, Math.cos(i * 1.26) * 0.18, 0.4, Math.sin(i * 1.26) * 0.18);
    } else if (kind === 'censer') {
      part(g, new THREE.SphereGeometry(0.17, 10, 8), M.bronze, 0, 0.2, 0);
      part(g, Cyl(0.1, 0.14, 0.07, 10), M.bronze, 0, 0.04, 0);
      part(g, new THREE.ConeGeometry(0.13, 0.17, 10), M.verdigris, 0, 0.4, 0);
      part(g, new THREE.TorusGeometry(0.06, 0.014, 6, 12), M.iron, 0, 0.53, 0);
    } else if (kind === 'idol') {
      part(g, Box(0.28, 0.08, 0.22), M.dark, 0, 0.04, 0);
      part(g, Cyl(0.08, 0.14, 0.34, 7), M.verdigris, 0, 0.25, 0);
      part(g, new THREE.SphereGeometry(0.1, 8, 6), M.verdigris, 0, 0.49, 0);
      for (const s of [-1, 1]) part(g, new THREE.ConeGeometry(0.03, 0.14, 5), M.verdigris, s * 0.09, 0.6, 0).rotation.z = -s * 0.5;
      for (const s of [-1, 1]) part(g, Box(0.03, 0.03, 0.02), M.glint, s * 0.035, 0.5, 0.095);
    } else if (kind === 'crown') {
      const band = part(g, Cyl(0.19, 0.19, 0.1, 14), M.gold, 0, 0.14, 0);
      band.rotation.x = 0.18;
      for (let i = 0; i < 7; i++) part(g, new THREE.ConeGeometry(0.035, 0.15, 5), M.gold, Math.cos(i * 0.9) * 0.17, 0.25, Math.sin(i * 0.9) * 0.17);
      part(g, new THREE.OctahedronGeometry(0.055), M.red, 0, 0.16, 0.2);
      part(g, new THREE.SphereGeometry(0.12, 8, 6), M.bone, 0.02, 0.06, 0);
    } else {
      // the sealed reliquary: a gabled iron-bound casket
      part(g, Box(0.52, 0.2, 0.3), M.oak, 0, 0.1, 0);
      part(g, new THREE.CylinderGeometry(0.15, 0.15, 0.52, 12, 1, false, 0, Math.PI), M.oak, 0, 0.2, 0).rotation.z = Math.PI / 2;
      for (const x of [-0.2, 0, 0.2]) {
        part(g, Box(0.055, 0.21, 0.32), M.iron, x, 0.1, 0);
        part(g, new THREE.TorusGeometry(0.153, 0.022, 5, 12, Math.PI), M.gold, x, 0.2, 0).rotation.y = Math.PI / 2;
      }
      part(g, Box(0.09, 0.1, 0.03), M.gold, 0, 0.19, 0.17);
      part(g, new THREE.OctahedronGeometry(0.04), M.flame, 0, 0.19, 0.19);
    }
    g.scale.setScalar(1.6);
    return g;
  }

  function wheel() {
    const g = new THREE.Group(), turn = new THREE.Group();
    part(g, Box(0.5, 0.2, 0.5), M.cap, 0, 0.1, 0);
    part(g, Cyl(0.08, 0.1, 0.9), M.iron, 0, 0.6, 0);
    turn.position.set(0, 1.12, 0.06);
    part(turn, new THREE.TorusGeometry(0.42, 0.055, 8, 22), M.verdigris);
    for (let i = 0; i < 3; i++) part(turn, Box(0.84, 0.055, 0.055), M.iron).rotation.z = (i * Math.PI) / 3;
    part(turn, Cyl(0.09, 0.09, 0.14), M.bronze).rotation.x = Math.PI / 2;
    g.add(turn);
    g.userData.turn = turn;
    return g;
  }

  /** The stair up out of the tomb: steps rising into a shaft of pale light. */
  function stair(g) {
    for (let i = 0; i < 5; i++) part(g, Box(0.92, 0.2 + i * 0.22, 0.2), i % 2 ? M.stone : M.cap, 0, (0.2 + i * 0.22) / 2, -0.4 + i * 0.2);
    for (const s of [-1, 1]) {
      part(g, Box(0.12, 1.9, 0.12), M.dark, s * 0.52, 0.95, 0.4);
      part(g, new THREE.OctahedronGeometry(0.055, 1).scale(1, 1.8, 1), M.ember, s * 0.52, 2.0, 0.4);
      part(g, Cyl(0.1, 0.06, 0.09), M.iron, s * 0.52, 1.89, 0.4);
    }
    const shaft = part(g, Cyl(0.34, 0.6, 3.2, 14), new THREE.MeshBasicMaterial({ color: col('#bfe8d8'), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 1.8, 0.1);
    shaft.castShadow = false;
    shaft.raycast = () => {};
  }

  /** The way down, by Reedholm: a sunken tomb door under a broken lintel. */
  function mouth(g) {
    for (const s of [-1, 1]) {
      part(g, Box(0.4, 1.7, 0.55), M.stone, s * 0.7, 0.85, 0);
      part(g, Box(0.52, 0.16, 0.66), M.cap, s * 0.7, 1.78, 0);
      part(g, new THREE.SphereGeometry(0.14, 9, 7), M.bone, s * 0.7, 1.99, 0.1);
    }
    part(g, Box(1.9, 0.34, 0.5), M.dark, 0, 2.02, -0.08).rotation.z = 0.05;
    part(g, Box(1.0, 1.55, 0.1), solid('#050807', 1), 0, 0.78, -0.16);
    for (let i = 0; i < 3; i++) part(g, Box(1.0, 0.1, 0.22), M.dark, 0, 0.14 - i * 0.05, 0.1 + i * 0.2);
    const pool = part(g, new THREE.CircleGeometry(0.62, 20), new THREE.MeshStandardMaterial({ color: col('#0e2a26'), roughness: 0.15, metalness: 0.4 }), 0, 0.03, 0.62);
    pool.rotation.x = -Math.PI / 2;
    for (const [x, y, h] of [[-0.55, 1.3, 0.7], [0.3, 1.55, 0.45], [0.62, 0.9, 0.55]]) part(g, Box(0.06, h, 0.03), M.weed, x, y, 0.3);
  }

  /** Fallen stone filling a doorway. */
  function rubble(tiles, seed) {
    const g = new THREE.Group();
    tiles.forEach(([x, z], n) => {
      for (let i = 0; i < 4; i++) {
        const h = Math.abs(Math.sin(seed + n * 7.1 + i * 3.7)), s = 0.28 + h * 0.3;
        const r = part(g, new THREE.DodecahedronGeometry(s), i % 2 ? M.stone : M.dark, x + 0.2 + ((i * 0.37 + h) % 0.6), s * 0.7 + (i === 3 ? 0.45 : 0), z + 0.2 + ((i * 0.61 + h) % 0.6));
        r.rotation.set(h * 5, h * 9, h * 3);
      }
    });
    return g;
  }

  /** The dressing over a tomb's plain walls: dark wet blocks, a weed line, and lamps at the corners. */
  function walls(tiles) {
    const g = new THREE.Group(), n = tiles.length;
    const body = new THREE.InstancedMesh(Box(1.02, 1.04, 1.02), M.stone, n), cap = new THREE.InstancedMesh(Box(1.06, 0.1, 1.06), M.cap, n), weed = new THREE.InstancedMesh(Box(1.04, 0.1, 1.04), M.weed, n);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    tiles.forEach(([x, z, post], i) => {
      const h = Math.abs(Math.sin(x * 12.9 + z * 78.2));
      body.setMatrixAt(i, m.makeTranslation(x + 0.5, 0.52, z + 0.5));
      body.setColorAt(i, c.setScalar(0.72 + h * 0.4));
      cap.setMatrixAt(i, m.makeTranslation(x + 0.5, 1.08 + h * 0.04, z + 0.5));
      weed.setMatrixAt(i, m.makeTranslation(x + 0.5, 0.3 + h * 0.16, z + 0.5));
      if (post) {
        part(g, Box(0.62, 0.7, 0.62), M.dark, x + 0.5, 1.4, z + 0.5);
        part(g, Box(0.74, 0.12, 0.74), M.cap, x + 0.5, 1.8, z + 0.5);
        part(g, Cyl(0.16, 0.09, 0.14), M.iron, x + 0.5, 1.93, z + 0.5);
        part(g, new THREE.OctahedronGeometry(0.07, 1).scale(1, 1.8, 1), M.ember, x + 0.5, 2.1, z + 0.5);
      }
    });
    for (const im of [body, cap, weed]) { im.castShadow = im === body; im.receiveShadow = true; im.frustumCulled = false; g.add(im); }
    return g;
  }

  /** Old flagstones over a hall's floor, cracked and green at the joints. */
  let stone = null;
  const tinted = [];
  const TINTS = [0x66727a, 0x6a6a58, 0x58686a, 0x555a70, 0x6e5a48]; // colder, then darker, then the warm of the kings' hall
  function floor(x, z, w, h, row = 0) {
    if (!stone) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const d = c.getContext('2d');
      d.fillStyle = '#10160f';
      d.fillRect(0, 0, 256, 256);
      for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) {
        const n = Math.abs(Math.sin((i + 2) * 17.3 + j * 41.7));
        const v = Math.round(52 + n * 30), at = i * 64 + (j % 2) * 32;
        for (const dx of [0, 256]) {
          d.fillStyle = `rgb(${v - 6},${v},${v - 3})`;
          d.fillRect(at + dx + 2, j * 64 + 2, 60, 60);
          d.strokeStyle = '#0b100c';
          d.lineWidth = 1.5;
          if (n > 0.5) { d.beginPath(); d.moveTo(at + dx + 8 + n * 30, j * 64 + 3); d.lineTo(at + dx + 30, j * 64 + 30 + n * 12); d.lineTo(at + dx + 16 + n * 20, j * 64 + 61); d.stroke(); }
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      stone = tex;
      for (const c of TINTS) tinted.push(new THREE.MeshStandardMaterial({ map: tex, color: c, roughness: 0.9 }));
    }
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / 4, (z + uv.getY(i) * h) / 4);
    const m = new THREE.Mesh(geo, tinted[row]);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x + w / 2, 0.05, z + h / 2);
    m.receiveShadow = true;
    m.raycast = () => {};
    return m;
  }

  return { find, wheel, stair, mouth, rubble, walls, floor };
}
