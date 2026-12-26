// The things an emote puts in your hands or on your head: a hat, a coin, a scroll, a sword and stone, a mug,
// a lantern, chalk, two bells and a red cap. Each is built once per use and thrown away with the emote.
// +y runs along the thing from the grip. THREE is the global r128.
let geos = null;
const mats = new Map();
let parchment = null;
const mat = (hex, glow = false) => {
  const k = hex + (glow ? 'g' : '');
  if (!mats.has(k)) {
    const c = new THREE.Color(hex).convertSRGBToLinear();
    mats.set(k, glow ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0.15, flatShading: true, side: THREE.DoubleSide }));
  }
  return mats.get(k);
};
const G = () => (geos ||= {
  box: new THREE.BoxGeometry(1, 1, 1),
  tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 9),
  cone: new THREE.CylinderGeometry(0.12, 0.5, 1, 9),
  ball: new THREE.IcosahedronGeometry(0.5, 0),
});
/** One block of a prop: shape, colour, size, place, turn. */
function part(group, shape, hex, [w, h, d], [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], glow = false) {
  const m = new THREE.Mesh(G()[shape], mat(hex, glow));
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  group.add(m);
  return m;
}
const make = (f) => () => { const g = new THREE.Group(); f(g); return g; };

export const PROPS = {
  hat: make((g) => { // sits with its brim at 0, on the head
    part(g, 'tube', 0x3b291b, [0.34, 0.016, 0.34]);
    part(g, 'cone', 0x3b291b, [0.34, 0.03, 0.34], [0, 0.012, 0]);
    part(g, 'tube', 0x452f1f, [0.21, 0.09, 0.22], [0, 0.055, 0]);
    part(g, 'tube', 0x1c130d, [0.215, 0.025, 0.225], [0, 0.025, 0]);
  }),
  coin: make((g) => { part(g, 'tube', 0xf0c040, [0.085, 0.014, 0.085], [0, 0, 0], [Math.PI / 2, 0, 0], true); part(g, 'tube', 0x9a7420, [0.045, 0.017, 0.045], [0, 0, 0], [Math.PI / 2, 0, 0], true); }),
  scroll: make((g) => { // held by its two sides, facing the reader
    // parchment lets the light through, so the side turned away from the reader is not a black slate
    const sheet = part(g, 'box', 0xcdb98a, [0.22, 0.26, 0.008]);
    sheet.material = parchment ||= Object.assign(sheet.material.clone(), { emissive: new THREE.Color(0x3a2f1c) });
    for (const y of [0.14, -0.14]) part(g, 'tube', 0xa98f5c, [0.042, 0.25, 0.042], [0, y, 0], [0, 0, Math.PI / 2]);
    for (const [y, w] of [[0.07, 0.15], [0.03, 0.17], [-0.01, 0.12], [-0.05, 0.16]]) part(g, 'box', 0x4a3420, [w, 0.008, 0.004], [-(0.17 - w) / 2, y, -0.007]);
  }),
  sword: make((g) => {
    part(g, 'tube', 0x3c2a1c, [0.034, 0.13, 0.034], [0, -0.01, 0]);
    part(g, 'ball', 0x8d7136, [0.055, 0.055, 0.055], [0, -0.09, 0]);
    part(g, 'box', 0x8d7136, [0.17, 0.028, 0.045], [0, 0.065, 0]);
    part(g, 'box', 0xb9c0c8, [0.05, 0.6, 0.014], [0, 0.38, 0]);
    part(g, 'cone', 0xb9c0c8, [0.05, 0.08, 0.016], [0, 0.72, 0]);
  }),
  stone: make((g) => part(g, 'box', 0x55565a, [0.07, 0.15, 0.055])),
  mug: make((g) => { // upright along +y, the handle toward the hand
    part(g, 'tube', 0x6a4526, [0.13, 0.17, 0.13], [0, 0.03, 0.05]);
    for (const y of [-0.035, 0.09]) part(g, 'tube', 0x55585e, [0.137, 0.018, 0.137], [0, y, 0.05]);
    for (const [x, z, s] of [[0, 0.05, 0.11], [0.04, 0.07, 0.065], [-0.035, 0.03, 0.06]]) part(g, 'ball', 0xf2ead6, [s, s * 0.6, s], [x, 0.125, z]);
    part(g, 'box', 0x6a4526, [0.024, 0.09, 0.024], [0, 0.03, -0.028]);
  }),
  lantern: make((g) => { // hangs below the hand
    part(g, 'box', 0x2a241e, [0.012, 0.06, 0.012], [0, -0.035, 0]);
    part(g, 'cone', 0x4a3c26, [0.17, 0.06, 0.17], [0, -0.085, 0]);
    part(g, 'box', 0xffc860, [0.085, 0.13, 0.085], [0, -0.18, 0], [0, 0, 0], true);
    for (const x of [-0.05, 0.05]) for (const z of [-0.05, 0.05]) part(g, 'box', 0x4a3c26, [0.014, 0.14, 0.014], [x, -0.18, z]);
    part(g, 'box', 0x4a3c26, [0.13, 0.025, 0.13], [0, -0.26, 0]);
  }),
  chalk: make((g) => part(g, 'tube', 0xf4f2ea, [0.022, 0.09, 0.022], [0, 0.04, 0], [0, 0, 0], true)),
  bell: make((g) => { // held by the handle, mouth down
    part(g, 'tube', 0x4a2e18, [0.03, 0.08, 0.03], [0, 0.01, 0]);
    part(g, 'cone', 0xd9aa3c, [0.14, 0.11, 0.14], [0, -0.08, 0]);
    part(g, 'tube', 0xf0c860, [0.148, 0.018, 0.148], [0, -0.135, 0]);
    part(g, 'ball', 0x6a5020, [0.035, 0.035, 0.035], [0, -0.15, 0]);
  }),
  redcap: make((g) => {
    part(g, 'tube', 0xe8e4da, [0.235, 0.05, 0.25], [0, 0, 0]);
    part(g, 'cone', 0x8c1f1c, [0.215, 0.16, 0.23], [0, 0.1, -0.012], [-0.28, 0, 0]);
    part(g, 'ball', 0xe8e4da, [0.07, 0.07, 0.07], [0, 0.175, -0.05]);
  }),
  // the tally: four strokes and the one across them, showing one at a time
  tally: make((g) => {
    for (const x of [-0.09, -0.03, 0.03, 0.09]) part(g, 'box', 0xe8e6de, [0.014, 0.24, 0.006], [x, 0, 0], [0, 0, -0.08], true);
    part(g, 'box', 0xe8e6de, [0.3, 0.014, 0.008], [0, 0, 0.006], [0, 0, 0.45], true);
  }),
  // a cloak lent for the flourish to someone wearing none: it hangs from 0 and opens to the front
  cloak: make((g) => {
    const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x3a2a1c).convertSRGBToLinear(), roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
    g.userData.mat = cloth;
    for (const [top, bottom, h, y, m] of [[0.2, 0.42, 0.95, -0.475, cloth], [0.425, 0.432, 0.04, -0.95, mat(0x9a7428)]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 12, 1, true, Math.PI * 0.5, Math.PI), m);
      c.position.y = y; g.add(c);
    }
  }),
  // the sigil that flares underfoot
  sigil: make((g) => {
    const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf0b84a).convertSRGBToLinear(), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    g.userData.mat = gold;
    const flat = (geo, turn = 0) => { const m = new THREE.Mesh(geo, gold); m.rotation.set(-Math.PI / 2, 0, turn); g.add(m); };
    flat(new THREE.RingGeometry(0.62, 0.68, 32));
    flat(new THREE.RingGeometry(0.44, 0.465, 32));
    flat(new THREE.RingGeometry(0.3, 0.33, 4));
    flat(new THREE.RingGeometry(0.3, 0.33, 4), Math.PI / 4);
    flat(new THREE.RingGeometry(0.06, 0.1, 8));
  }),
};
/** Frees what a prop made for itself; shapes and plain materials are shared and kept. */
export function dropProp(g) {
  g.parent?.remove(g);
  if (g.userData.mat) { g.userData.mat.dispose(); g.traverse((c) => c.geometry?.dispose()); }
}
