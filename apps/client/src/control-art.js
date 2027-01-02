/**
 * What each Deepwild site is known by from a distance, and the ring on its ground. The landmarks stand on the
 * squares the world package shuts (SITE_SOLIDS); the ring is drawn where the server counts you.
 */
import { CONTROL_RADIUS } from '@hollowmere/shared';
import { SITE_SOLIDS } from '@hollowmere/world';

const STEPS = 160;
/** The ring's colour by what is happening there. */
export const RING = { none: '#8e877a', taking: '#e07400', fight: '#e23400', ours: '#1e8a3a', theirs: '#a80c18' };

export function createControlArt({ THREE, std, cut, halo, fire, groundY }) {
  const kit = {};
  const mat = (name, colour, rough = 0.95, metal = 0) => {
    if (!kit[name]) (kit[name] = std(colour, rough, metal, { flatShading: true })), cut(kit[name]);
    return kit[name];
  };
  /* colours that glow are given as they should look: no fog over them, or a black mouth reads as a hole to the sky */
  const paint = (m, colour) => (m.color.set(colour).convertSRGBToLinear(), m);
  const lit = (name, colour) => (kit[name] ??= paint(new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), colour));

  /** A builder for one site: places are given in squares from its middle, heights from the ground there. */
  function builder(g, x, y) {
    const base = groundY(x, y);
    const h = (dx, dz) => groundY(Math.round(x + dx), Math.round(y + dz)) - base;
    const add = (geo, m, dx, up, dz, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(dx, h(dx, dz) + up, dz);
      o.rotation.set(rx, ry, rz);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      return o;
    };
    return {
      add, h,
      box: (w, t, d, m, dx, up, dz, rx, ry, rz) => add(new THREE.BoxGeometry(w, t, d), m, dx, up, dz, rx, ry, rz),
      cyl: (a, b, t, n, m, dx, up, dz, rx, ry, rz) => add(new THREE.CylinderGeometry(a, b, t, n), m, dx, up, dz, rx, ry, rz),
      rock: (r, m, dx, up, dz, turn = 0) => add(new THREE.DodecahedronGeometry(r, 0), m, dx, up, dz, turn, turn * 2.3, turn * 0.7),
    };
  }

  const LANDMARKS = {
    mine(b) {
      const rock = mat('rock', 0x4a443c), dark = mat('rockDark', 0x2e2a26), timber = mat('timber', 0x4a3018), iron = mat('iron', 0x3a3a3e, 0.55, 0.6), rust = mat('rust', 0x5a2c16, 0.8, 0.3);
      /* the hill the shaft was driven into */
      [[-3, -7.6, 1.15, 0.7], [-2.2, -8, 1.7, 1.2], [3, -7.6, 1.15, 0.7], [2.2, -8, 1.65, 1.1], [0, -8.5, 1.9, 2.1], [-1.2, -8.3, 1.4, 2.6], [1.3, -8.2, 1.3, 2.5], [0, -8, 1.1, 3.2]]
        .forEach(([dx, dz, r, up], i) => b.rock(r, i % 2 ? rock : dark, dx, up, dz, i * 1.7));
      b.box(2, 2.3, 0.5, lit('hole', 0x000000), 0, 1.15, -6.9);
      for (const side of [-1, 1]) b.box(0.34, 2.6, 0.4, timber, side * 1.15, 1.3, -6.65, 0, 0, side * 0.05);
      b.box(3.1, 0.38, 0.46, timber, 0, 2.62, -6.65, 0, 0, 0.09);
      /* one beam has come down across the mouth, and the roof after it */
      b.box(0.28, 3, 0.28, timber, -0.15, 1.1, -6.5, 0, 0, 0.95);
      [[-0.7, 0.25], [0.35, 0.3], [0.9, 0.18]].forEach(([dx, r], i) => b.rock(r, rock, dx, r * 0.7, -6.5, i));
      /* the winding frame over the shaft: what is seen first, from far off */
      for (const side of [-1, 1]) b.box(0.22, 5.6, 0.22, timber, side * 1.25, 2.7, -7.3, 0, 0, side * 0.2);
      b.box(1.6, 0.22, 0.22, timber, 0, 5.45, -7.3);
      b.add(new THREE.TorusGeometry(0.55, 0.08, 6, 14), iron, 0, 5.5, -7.15);
      b.box(0.06, 2.4, 0.06, iron, 0.55, 4.3, -7.15);
      /* rails run out into the ring */
      for (const side of [-1, 1]) b.box(0.09, 0.09, 4.4, rust, side * 0.38, 0.11, -4.4);
      for (let i = 0; i < 8; i++) b.box(1.25, 0.06, 0.22, timber, 0, 0.05, -6.4 + i * 0.58, 0, (i % 3) * 0.06 - 0.06);
      for (const [dx, tip] of [[-5, 0], [5, 0.7]]) {
        b.box(1.1, 0.75, 0.85, rust, dx, 0.72 - tip * 0.15, -6, 0, 0.3, tip);
        b.box(1.2, 0.1, 0.95, iron, dx - tip * 0.4, 1.12 - tip * 0.25, -6, 0, 0.3, tip);
        for (const wx of [-0.36, 0.36]) for (const wz of [-0.48, 0.48]) b.cyl(0.2, 0.2, 0.08, 8, iron, dx + wx, 0.2, -6 + wz, Math.PI / 2);
        if (!tip) for (let i = 0; i < 4; i++) b.rock(0.24, i % 2 ? dark : rock, dx + (i % 2) * 0.4 - 0.2, 1.15, -6.15 + (i > 1) * 0.3, i);
        else for (let i = 0; i < 4; i++) b.rock(0.2, dark, dx + 0.6 + (i % 2) * 0.35, 0.12, -5.6 + i * 0.2, i);
      }
    },
    forge(b, g, moving) {
      const stone = mat('forgeStone', 0x3b3532), soot = mat('soot', 0x1c1716), blood = mat('blood', 0x52140e, 0.7, 0.2), iron = mat('iron', 0x3a3a3e, 0.55, 0.6), timber = mat('timber', 0x4a3018);
      b.box(3, 2, 2.6, stone, 0, 1, -8);
      b.box(3.3, 0.35, 2.9, soot, 0, 2.15, -8);
      b.box(2.2, 0.9, 2, stone, 0, 2.75, -8.1);
      b.cyl(0.52, 0.85, 4.6, 7, stone, 0, 5.4, -8.2);
      for (const up of [4, 5.6, 7.1]) b.cyl(0.83 - (up - 4) * 0.08, 0.85 - (up - 4) * 0.08, 0.18, 7, iron, 0, up, -8.2);
      b.cyl(0.72, 0.6, 0.45, 7, soot, 0, 7.85, -8.2);
      /* what has run down it for years */
      [[-1.1, 1.5, 0.4, 1], [0.95, 1.2, 0.26, 1.5], [1.25, 1.7, 0.2, 0.6]].forEach(([dx, up, w, t]) => b.box(w, t, 0.05, blood, dx, up, -6.68));
      b.box(0.2, 1.8, 0.05, blood, 0.2, 4.4, -7.42, -0.07);
      /* the mouth, with its fire */
      b.box(1.25, 1.15, 0.12, lit('hole', 0x000000), 0, 0.62, -6.69);
      for (const side of [-1, 1]) b.box(0.24, 1.35, 0.3, soot, side * 0.74, 0.68, -6.66);
      b.box(1.75, 0.26, 0.3, soot, 0, 1.43, -6.66);
      const hearth = new THREE.Group();
      /* its own thing in the world, not a child of the site: the game reads where a fire is from its position */
      hearth.position.set(g.position.x, g.position.y + b.h(0, -6.6), g.position.z - 6.5);
      fire(hearth, 0.05, 1.15);
      moving.fires.push(hearth);
      /* anvil, ingots and the slag heap */
      b.cyl(0.34, 0.42, 0.55, 8, timber, 3, 0.28, -7);
      b.box(0.34, 0.26, 0.4, iron, 3, 0.68, -7);
      b.box(0.95, 0.22, 0.44, iron, 3, 0.92, -7);
      b.cyl(0.02, 0.17, 0.4, 6, iron, 3.65, 0.93, -7, 0, 0, -Math.PI / 2);
      for (let i = 0; i < 5; i++) b.box(0.55, 0.16, 0.22, blood, 2.2, 0.09 + (i > 2) * 0.17, -6.6 - (i % 3) * 0.26, 0, 0.1 * i);
      [[-3, -7, 0.75], [-3.45, -6.6, 0.45], [-2.5, -6.7, 0.35], [-3.1, -7.4, 0.5]].forEach(([dx, dz, r], i) => b.rock(r, soot, dx, r * 0.55, dz, i * 2));
      for (let i = 0; i < 5; i++) b.rock(0.07, lit('slag', 0xff5a10), -3.4 + i * 0.2, 0.35 + (i % 3) * 0.14, -6.55 + (i % 2) * 0.12, i);
      /* smoke, climbing */
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: 0x0d0b0a, transparent: true, depthWrite: false }));
        s.raycast = () => {};
        g.add(s);
        moving.smoke.push([s, i / 6, b.h(0, -8)]);
      }
    },
    shrine(b) {
      const old = mat('menhir', 0x55585c), foot = mat('rockDark', 0x2e2a26), rune = lit('rune', 0x5fd6c4), bone = mat('bone', 0x9a8f78);
      SITE_SOLIDS.shrine.filter(([dx, dz]) => !(dz === -7 && Math.abs(dx) <= 1)).forEach(([dx, dz], i) => {
        const tall = 2.5 + ((i * 7) % 5) * 0.28, face = Math.atan2(-dx, -dz), lean = ((i % 3) - 1) * 0.07;
        b.cyl(0.3, 0.52, tall, 5, old, dx, tall / 2 - 0.05, dz, lean * 0.6, face, lean);
        for (let k = 0; k < 3; k++) b.rock(0.25, foot, dx + Math.cos(k * 2.1 + i) * 0.5, 0.1, dz + Math.sin(k * 2.1 + i) * 0.5, k + i);
        /* cut on both faces, and still giving off a little light */
        for (const way of [0, Math.PI]) {
          const turn = face + way, px = dx + Math.sin(turn) * 0.46, pz = dz + Math.cos(turn) * 0.46;
          [[0, 0.62, 0.09, 0.56, 0], [0.08, 0.5, 0.08, 0.32, 0.8], [-0.09, 0.36, 0.08, 0.3, -0.7]].forEach(([off, up, w, t, roll]) =>
            b.box(w, t, 0.05, rune, px + Math.cos(turn) * off, tall * up, pz - Math.sin(turn) * off, 0, turn, roll + lean));
        }
      });
      /* the altar */
      b.box(3.2, 0.25, 1.4, foot, 0, 0.13, -7);
      for (const side of [-1, 1]) b.box(0.45, 0.85, 0.9, old, side * 0.9, 0.6, -7);
      b.box(2.7, 0.34, 1.15, old, 0, 1.18, -7, 0, 0.03);
      b.box(1.7, 0.03, 0.07, rune, 0, 1.37, -6.75);
      b.box(2.2, 0.09, 0.05, rune, 0, 1.18, -6.4, 0, 0.03);
      b.cyl(0.3, 0.18, 0.24, 9, bone, 0, 1.48, -7);
      b.rock(0.16, bone, -0.85, 1.46, -7.1, 1);
      /* a broken arch behind it, for its outline against the dark */
      for (const side of [-1, 1]) b.box(0.4, side < 0 ? 3.9 : 2.7, 0.4, old, side * 1.35, side < 0 ? 1.9 : 1.3, -7.65, 0, 0, side * 0.04);
      b.box(1.9, 0.34, 0.42, old, -0.55, 3.85, -7.65, 0, 0, -0.16);
    },
  };

  /**
   * The ring on the ground: a dark bed, a bright band and a low curtain of light, all following the ground,
   * with a second band that fills as the site is taken. Its shape is the square the server counts.
   */
  function ring(g, x, y) {
    const base = groundY(x, y), r = CONTROL_RADIUS + 0.45;
    const clamp = (v) => Math.max(-r, Math.min(r, v * r * 1.41));
    const at = [];
    for (let i = 0; i <= STEPS; i++) {
      const a = (i / STEPS) * Math.PI * 2 - Math.PI / 2, px = clamp(Math.cos(a)), pz = clamp(Math.sin(a));
      at.push([px, groundY(Math.floor(x + 0.5 + px), Math.floor(y + 0.5 + pz)) - base, pz]);
    }
    const strip = (inner, outer, rise, top, colour, opacity, order) => {
      const pos = new Float32Array((STEPS + 1) * 6), index = [];
      at.forEach(([px, py, pz], i) => {
        pos.set([px * inner, py + rise, pz * inner, px * outer, py + top, pz * outer], i * 6);
        if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(index);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order }));
      paint(m.material, colour);
      m.renderOrder = order;
      g.add(m);
      return m;
    };
    const w = (d) => 1 + d / r;
    strip(w(-0.38), w(0.22), 0.07, 0.07, 0x000000, 0.75, 1);
    const band = strip(w(-0.24), w(0.08), 0.1, 0.1, RING.none, 0.95, 2);
    const curtain = strip(1, 1, 0.1, 0.5, RING.none, 0.22, 3);
    /* what has been won so far, broader than the ring and standing taller, filling round from the north */
    const fills = [strip(w(-0.42), w(0.2), 0.13, 0.13, RING.taking, 1, 4), strip(1, 1, 0.1, 0.8, RING.taking, 0.5, 5)];
    for (const f of fills) f.geometry.setDrawRange(0, 0);
    return {
      /** Each frame: the colour for the state, how much is filled, and a beat while it is fought over. */
      set(state, progress, now) {
        const beat = state === 'fight' && Math.floor(now / 260) % 2;
        const colour = beat ? '#ffc070' : state === 'taking' ? RING.none : RING[state];
        paint(band.material, colour);
        paint(curtain.material, colour);
        curtain.material.opacity = state === 'none' || state === 'taking' ? 0.18 : 0.34;
        const filled = state === 'taking' || (state === 'fight' && progress) ? Math.round((STEPS * progress) / 100) * 6 : 0;
        for (const f of fills) f.geometry.setDrawRange(0, filled);
      },
    };
  }

  return {
    build(key, x, y) {
      const g = new THREE.Group(), moving = { fires: [], smoke: [] };
      g.position.set(x + 0.5, groundY(x, y), y + 0.5);
      LANDMARKS[key]?.(builder(g, x, y), g, moving);
      const band = ring(g, x, y);
      return {
        g, band, fires: moving.fires,
        frame(now) {
          for (const [s, from, up] of moving.smoke) {
            const t = (now / 5200 + from) % 1;
            s.position.set(Math.sin(t * 3 + from * 9) * 0.4 + t * 1.4, up + 8.2 + t * 3.6, -8.2);
            s.scale.setScalar(0.9 + t * 2.2);
            s.material.opacity = 0.75 * (1 - t) * Math.min(1, t * 5);
          }
        },
      };
    },
  };
}
