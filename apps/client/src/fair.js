// The Thistlecombe Solstice Fair as a player meets it: snow, the Great Pine, the stalls and ovens, the
// frost imps, snowballs, the journal and the Quartermaster's stall. The server decides everything; this
// only draws what it says and asks for what the player taps. Nothing here exists outside the season.
import { FAIR_SKILLS, FAIR_STALL, FAIR_STEPS, FAIR_LAMP_XP, fairPrice } from '@hollowmere/shared';

const FLAKES = 900, BITS = 260, BALLS = 24;
const NAMES = {
  yule: 'Elder Yule', bram: 'Master Baker Bram', quartermaster: 'Quartermaster Ilse', sleigh: 'Sleigh to Hollowmere', sleigh_home: 'Sleigh to the Solstice Fair',
  drift: 'Snowdrift', cellar: 'Iced cellar', oven: 'Festival oven', oven2: 'Festival oven', keg: 'Ale keg', flour: 'Festive flour', currants: 'Dried currants', apples: 'Winter apples',
  bough: 'Frost-pine bough', tallow: 'Tallow pot', shed: 'Dark shed', thief: 'Thieving imp', pine: 'The Great Pine', stall: 'Festival stall', giftstall: 'Gift stall', bonfire: 'Solstice bonfire',
};
/* what stands where: how tall the tap target is */
const TALL = { pine: 4.5, shed: 2, stall: 1.8, giftstall: 1.8, sleigh: 1.2, sleigh_home: 1.2, bough: 2 };
const FOLK = {
  yule: { outfit: 'elder', tunic: 0x5a1a18, hair: 0xc8c8c4, beard: 0xd0d0cc, longBeard: 1, hairStyle: 1, skin: 0xd8a888, robe: 1, furCollar: 1, staff: 1 },
  bram: { outfit: 'inn', tunic: 0x6a5a40, hair: 0x6a3a1a, beard: 0x6a3a1a, skin: 0xe8b898, apron: 0xc8c0ac, rolled: 1, flatcap: 1, hat: 0xb8b0a0 },
  quartermaster: { outfit: 'trader', tunic: 0x1f3a2a, hair: 0x2a1a0c, skin: 0xc89070, female: 1, robe: 1, chain: 1, hood: 0x3a1614, cloak: 0x3a1614 },
  driver: { outfit: 'wren', tunic: 0x3a2a1c, hair: 0x4a3a2a, beard: 0x4a3a2a, skin: 0xd8a888, furCollar: 1, broadhat: 1, hat: 0x2a1c14 },
};

/* ---------- settled snow ----------
   While the fair stands, the world's own materials are whitened round it: whatever faces the sky takes
   snow (ground, roofs, crowns of trees), walls do not, and noise breaks the edges so nothing is a shape.
   One shared uniform turns it on and off, so it costs no rebuild and no extra draw. */
const ROOMS = 24;
const SNOWED = {
  uSnow: { value: 0 }, uSnowAt: { value: null }, uRooms: { value: null },
};
const SNOW_GLSL = `
uniform float uSnow; uniform vec2 uSnowAt; uniform vec4 uRooms[${ROOMS}]; varying vec3 vSnowW;
float snHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(snHash(i), snHash(i + vec2(1., 0.)), f.x), mix(snHash(i + vec2(0., 1.)), snHash(i + 1.), f.x), f.y); }
`;
function snowMaterial(mat, { from = 0.35, amount = 0.92, flat = false } = {}) {
  const base = mat.customProgramCacheKey(), before = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => `${base}|snow${from}${amount}${flat}`;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    Object.assign(s.uniforms, SNOWED);
    s.vertexShader = 'varying vec3 vSnowW;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 snw = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      snw = instanceMatrix * snw;
      #endif
      vSnowW = (modelMatrix * snw).xyz;`);
    s.fragmentShader = SNOW_GLSL + s.fragmentShader.replace('#include <lights_physical_fragment>', `
      if (uSnow > .5) {
        vec2 w = vSnowW.xz;
        float area = 1. - smoothstep(30., 44., length(w - uSnowAt) + (snNoise(w * .17) - .5) * 14.);
        if (area > 0.) {
          float drift = snNoise(w * .8) * .65 + snNoise(w * 2.9) * .35;
          float up = ${flat ? '1.' : 'abs(normalize(cross(dFdx(vSnowW), dFdy(vSnowW))).y)'};
          float cover = area * smoothstep(${from.toFixed(2)}, ${(from + 0.3).toFixed(2)}, up + (drift - .5) * .6) * smoothstep(.2, .52, drift + area * .12);
          for (int i = 0; i < ${ROOMS}; i++) {
            vec4 q = uRooms[i];
            if (vSnowW.y < 1.2 && w.x > q.x && w.y > q.y && w.x < q.z && w.y < q.w) cover = 0.;
          }
          vec3 white = mix(vec3(.075, .105, .175), vec3(.21, .26, .36), snNoise(w * .45) * .6 + drift * .4);
          diffuseColor.rgb = mix(diffuseColor.rgb, white, cover * ${amount.toFixed(2)});
        }
      }
      #include <lights_physical_fragment>`);
  };
  mat.needsUpdate = true;
}

export function createFair(env) {
  const { THREE, scene, camera, net, sfx, layout, dialog, box, closeDlg, msg, esc, icon, me, floorY, proj, lowQuality, calm, view } = env;
  const lin = (h) => new THREE.Color(h).convertSRGBToLinear();
  const std = (h, r = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color: lin(h), roughness: r, ...extra });
  const glow = (h, k = 2) => new THREE.MeshBasicMaterial({ color: lin(h).multiplyScalar(k) });
  const mats = new Map(), mat = (h) => mats.get(h) || (mats.set(h, std(h, 0.85, { flatShading: true })), mats.get(h));
  let state = null, at = 0, root = null, lights = null, hud = null;
  SNOWED.uSnowAt.value = new THREE.Vector2(layout.centre.x + 0.5, layout.centre.y + 0.5);
  const near = (h) => Math.hypot((h[0] + h[2]) / 2 - layout.centre.x, (h[1] + h[3]) / 2 - layout.centre.y);
  const rooms = [...env.houses].sort((a, b) => near(a) - near(b)).slice(0, ROOMS);
  SNOWED.uRooms.value = Array.from({ length: ROOMS }, (_, i) => { const h = rooms[i]; return h ? new THREE.Vector4(h[0], h[1], h[2] + 1, h[3] + 1) : new THREE.Vector4(); });
  for (const [mats, how] of env.snowOn) for (const m of mats) snowMaterial(m, how);
  const spot = (id) => layout.spots.get(id);
  const open = () => !!state?.open;
  const ground = (x, y) => floorY(x, y);

  /* ---------- small building pieces ---------- */
  function add(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(geo, typeof m === 'number' ? mat(m) : m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  }
  const Bx = (w, h, d) => new THREE.BoxBufferGeometry(w, h, d), Cy = (a, b, h, n = 8) => new THREE.CylinderBufferGeometry(a, b, h, n), Co = (r, h, n = 8) => new THREE.ConeBufferGeometry(r, h, n), Ic = (r, d = 0) => new THREE.IcosahedronBufferGeometry(r, d);
  const SNOW = 0xb4c0cc, WOOD = 0x4a3020, DARK = 0x2a1a10, BRASS = 0x8d6a2c, RED = 0x6a1c1a, PINE = 0x16301f, STONE = 0x5c5852;

  let pine = null;
  function greatPine(g) {
    add(g, Cy(0.26, 0.36, 1, 8), DARK, 0, 0.5, 0);
    for (let i = 0; i < 6; i++) {
      const r = 1.75 - i * 0.24, y = 1.15 + i * 0.66;
      add(g, Co(r, 1.25, 11), i % 2 ? PINE : 0x1c3a26, 0, y, 0, 0, i * 0.5, 0);
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + i; add(g, Ic(0.14 - i * 0.012), SNOW, Math.sin(a) * r * 0.78, y - 0.45, Math.cos(a) * r * 0.78).scale.set(1.4, 0.45, 1.4); }
    }
    add(g, Co(0.2, 0.7, 7), SNOW, 0, 5.05, 0);
    const lamps = [], colours = [0xffc860, 0xd8402c, 0x5ab0e0, 0xffe6a8];
    for (let i = 0; i < 70; i++) {
      const f = i / 70, a = f * Math.PI * 11, r = 1.6 * (1 - f) + 0.2, y = 0.85 + f * 3.9;
      const o = add(g, Ic(i % 5 ? 0.045 : 0.085), mat(0x2a2620), Math.sin(a) * r, y, Math.cos(a) * r);
      lamps.push({ o, lit: glow(colours[i % 4], 2.6), f });
    }
    const star = add(g, new THREE.OctahedronBufferGeometry(0.28), 0x4a4030, 0, 5.55, 0);
    const bells = [[0xa8782c, -0.95, 1.75, 0.95], [0xb8c0c8, 0.05, 1.55, 1.45], [0xd8ac30, 1, 1.75, 0.9]].map(([c, x, y, z]) => {
      const b = new THREE.Group();
      add(b, Cy(0.07, 0.17, 0.24, 10), std(c, 0.35, { metalness: 0.75, emissive: lin(c).multiplyScalar(0.25) }));
      add(b, Ic(0.05), DARK, 0, -0.14, 0); add(b, Bx(0.02, 0.22, 0.02), RED, 0, 0.22, 0);
      b.position.set(x, y, z); b.visible = false; g.add(b);
      return b;
    });
    pine = { lamps, star, bells, lit: -1, from: 0, dark: mat(0x2a2620), starLit: glow(0xffd870, 3.2) };
  }
  function lightPine(now) {
    const want = state?.step >= 5 ? 1 : 0;
    if (!pine) return;
    pine.bells.forEach((b) => { b.visible = !!want; });
    const k = want ? Math.min(1, (now - pine.from) / 3500) : 0;
    for (const l of pine.lamps) l.o.material = want && l.f <= k && (calm() || Math.sin(now / 300 + l.f * 90) > -0.85) ? l.lit : pine.dark;
    pine.star.material = want && k >= 1 ? pine.starLit : mat(0x4a4030);
    pine.star.rotation.y = now / 1500;
  }

  const flames = [];
  function fire(g, x, y, z, s) {
    for (const [c, r, h, k] of [[0xff3a0a, 0.2, 0.6, 4], [0xff8a1a, 0.13, 0.45, 5], [0xffd060, 0.07, 0.3, 7]]) {
      flames.push(add(g, Co(r * s, h * s, 7), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), x, y + h * s / 2, z));
    }
  }
  function stall(g, cloth) {
    add(g, Bx(1.5, 0.12, 0.7), WOOD, 0, 0.8, 0.1); add(g, Bx(1.4, 0.7, 0.08), DARK, 0, 0.42, 0.42);
    for (const x of [-0.72, 0.72]) for (const z of [-0.3, 0.45]) add(g, Cy(0.035, 0.045, 1.9, 6), WOOD, x, 0.95, z);
    for (let i = 0; i < 6; i++) add(g, Bx(0.27, 0.05, 1.1), i % 2 ? cloth : 0xa89c80, -0.675 + i * 0.27, 1.93, 0.08, 0.22, 0, 0);
    add(g, Bx(1.66, 0.07, 0.5), SNOW, 0, 2.08, -0.26, 0.22, 0, 0);
    for (let i = 0; i < 5; i++) add(g, Bx(0.18, 0.18, 0.18), [RED, PINE, BRASS][i % 3], -0.55 + i * 0.27, 0.96, 0.1, 0, i, 0);
  }
  function crate(g, fill) {
    add(g, Bx(0.62, 0.42, 0.62), WOOD, 0, 0.21, 0);
    for (const y of [0.06, 0.36]) add(g, Bx(0.66, 0.06, 0.66), DARK, 0, y, 0);
    for (let i = 0; i < 9; i++) add(g, Ic(0.09), fill, ((i % 3) - 1) * 0.17, 0.47, (((i / 3) | 0) - 1) * 0.17);
  }
  function sleigh(g) {
    for (const z of [-0.34, 0.34]) { add(g, Bx(1.5, 0.06, 0.06), BRASS, 0, 0.08, z); add(g, Bx(0.06, 0.3, 0.06), BRASS, 0.75, 0.2, z, 0, 0, -0.5); for (const x of [-0.45, 0.35]) add(g, Bx(0.05, 0.22, 0.05), DARK, x, 0.2, z); }
    add(g, Bx(1.25, 0.34, 0.74), RED, -0.05, 0.45, 0); add(g, Bx(0.16, 0.5, 0.78), RED, -0.66, 0.75, 0, 0, 0, 0.22); add(g, Bx(1.3, 0.05, 0.8), BRASS, -0.05, 0.63, 0);
    add(g, Bx(0.4, 0.26, 0.4), PINE, -0.3, 0.78, 0); add(g, Ic(0.2), 0x6a5434, 0.2, 0.74, 0.05);
  }
  function lampPost(g) {
    add(g, Cy(0.05, 0.08, 2.1, 6), DARK, 0, 1.05, 0); add(g, Bx(0.5, 0.05, 0.05), DARK, 0.2, 2.05, 0);
    add(g, Cy(0.11, 0.09, 0.22, 6), glow(0xffa838, 2.4), 0.42, 1.86, 0); add(g, Co(0.17, 0.14, 6), BRASS, 0.42, 2.04, 0);
  }
  const PROPS = {
    pine: greatPine,
    stall: (g) => stall(g, RED), giftstall: (g) => stall(g, PINE),
    oven: (g) => { add(g, Bx(0.95, 0.5, 0.95), STONE, 0, 0.25, 0); add(g, new THREE.SphereBufferGeometry(0.5, 10, 6, 0, 6.3, 0, 1.6), 0x6a4030, 0, 0.5, 0); add(g, Bx(0.34, 0.24, 0.1), glow(0xff6a1a, 3), 0, 0.62, 0.46); add(g, Cy(0.09, 0.11, 0.4, 7), STONE, 0.2, 1.05, -0.15); },
    keg: (g) => { add(g, Cy(0.34, 0.34, 0.8, 10), 0x5a3a1c, 0, 0.55, 0, 0, 0, Math.PI / 2); for (const x of [-0.28, 0.28]) add(g, Cy(0.36, 0.36, 0.07, 10), DARK, x, 0.55, 0, 0, 0, Math.PI / 2); add(g, Bx(0.8, 0.2, 0.5), WOOD, 0, 0.1, 0); add(g, Bx(0.08, 0.08, 0.16), BRASS, 0, 0.45, 0.4); },
    flour: (g) => crate(g, 0xc8bea4), currants: (g) => crate(g, 0x3a1c2a), apples: (g) => crate(g, 0x7a2418),
    cellar: (g) => { add(g, Bx(0.95, 0.2, 0.95), STONE, 0, 0.1, 0); for (const x of [-0.21, 0.21]) add(g, Bx(0.38, 0.06, 0.78), WOOD, x, 0.23, 0); add(g, Bx(0.14, 0.12, 0.1), 0x3a3c42, 0, 0.3, 0.26); for (let i = 0; i < 9; i++) add(g, Co(0.07, 0.2, 5), std(0x9ac8d8, 0.2, { transparent: true, opacity: 0.75 }), Math.sin(i * 2.3) * 0.36, 0.34, Math.cos(i * 2.3) * 0.36); },
    sleigh, sleigh_home: sleigh,
    drift: (g) => { for (const [x, z, r] of [[0, 0, 0.55], [0.42, 0.18, 0.32], [-0.4, -0.1, 0.36]]) add(g, Ic(r, 1), SNOW, x, 0, z).scale.y = 0.6; for (let i = 0; i < 7; i++) add(g, Ic(0.09, 1), 0xd0dae4, Math.sin(i * 2.1) * 0.25, 0.34 + (i % 2) * 0.07, Math.cos(i * 2.1) * 0.25); },
    thief: (g) => { add(g, Ic(0.6, 1), SNOW).scale.y = 0.55; },
    bough: (g) => { add(g, Cy(0.09, 0.13, 0.7, 6), DARK, 0, 0.35, 0); for (let i = 0; i < 3; i++) { add(g, Co(0.62 - i * 0.14, 0.7, 8), PINE, 0, 0.85 + i * 0.42, 0); add(g, Co(0.28 - i * 0.06, 0.2, 8), SNOW, 0, 1.17 + i * 0.42, 0); } },
    tallow: (g) => { add(g, Cy(0.3, 0.2, 0.35, 10), 0x24221f, 0, 0.3, 0); add(g, Cy(0.27, 0.27, 0.02, 10), 0xc8b070, 0, 0.47, 0); for (let i = 0; i < 3; i++) add(g, Cy(0.03, 0.03, 0.35, 5), DARK, Math.sin(i * 2.1) * 0.2, 0.12, Math.cos(i * 2.1) * 0.2, Math.cos(i * 2.1) * 0.35, 0, -Math.sin(i * 2.1) * 0.35); fire(g, 0, 0, 0, 0.45); },
    shed: (g) => {
      add(g, Bx(2.4, 1.5, 0.14), WOOD, 0, 0.75, -0.9); for (const x of [-1.15, 1.15]) add(g, Bx(0.14, 1.5, 1.8), 0x3a2416, x, 0.75, 0);
      for (const s of [-1, 1]) { add(g, Bx(1.5, 0.1, 2.2), DARK, s * 0.64, 1.85, 0, 0, 0, -s * 0.5); add(g, Bx(1.3, 0.07, 2.24), SNOW, s * 0.6, 1.95, 0, 0, 0, -s * 0.5); }
      shedLamp = add(g, Cy(0.1, 0.09, 0.2, 6), mat(0x2a2620), 0, 1.15, -0.6);
      goldBell = add(g, Cy(0.06, 0.14, 0.2, 10), std(0xd8ac30, 0.35, { metalness: 0.75 }), 0.5, 1.45, -0.5);
    },
    lamp1: lampPost, lamp2: lampPost, lamp3: lampPost, lamp4: lampPost,
    bonfire: (g) => { for (let i = 0; i < 5; i++) add(g, Cy(0.08, 0.11, 1.3, 6), i % 2 ? WOOD : DARK, Math.sin(i * 1.26) * 0.28, 0.4, Math.cos(i * 1.26) * 0.28, -Math.cos(i * 1.26) * 0.55, 0, Math.sin(i * 1.26) * 0.55); for (let i = 0; i < 9; i++) add(g, Ic(0.17), STONE, Math.sin(i * 0.7) * 0.72, 0.07, Math.cos(i * 0.7) * 0.72); fire(g, 0, 0.1, 0, 2.3); },
  };
  let shedLamp = null, goldBell = null;

  /* ---------- the imps ---------- */
  function imp(bell) {
    const g = new THREE.Group(), skin = 0x4a7088;
    add(g, Ic(0.2, 1), skin, 0, 0.42, 0).scale.set(1, 1.2, 0.85);
    add(g, Ic(0.17, 1), skin, 0, 0.74, 0.03);
    for (const s of [-1, 1]) {
      add(g, Co(0.05, 0.24, 5), 0xc8dce8, s * 0.1, 0.95, 0, 0, 0, -s * 0.45);
      add(g, Co(0.05, 0.22, 4), skin, s * 0.22, 0.77, 0, 0, 0, -s * 1.35);
      add(g, Ic(0.028), glow(0xffa030, 3), s * 0.065, 0.76, 0.17);
      add(g, Cy(0.04, 0.03, 0.28, 5), skin, s * 0.24, 0.45, 0.05, 0.3, 0, s * 0.7);
      add(g, Cy(0.05, 0.035, 0.3, 5), 0x2e4a5c, s * 0.11, 0.14, 0);
    }
    if (bell) add(g, Cy(0.06, 0.13, 0.19, 9), std(0xc0c8d0, 0.3, { metalness: 0.8, emissive: lin(0x303840) }), 0, 0.4, 0.27);
    return g;
  }
  const imps = [];
  let thief = null;

  /* ---------- the whole fair ---------- */
  const people = [];
  function build() {
    root = new THREE.Group();
    for (const s of layout.spots.values()) {
      const g = new THREE.Group();
      g.position.set(s.x + 0.5, ground(s.x, s.y), s.y + 0.5);
      PROPS[s.id]?.(g);
      const folk = FOLK[s.id];
      if (folk) { const f = env.figure(folk); g.add(f.g); people.push({ f, id: s.id, g }); }
      if (s.id === 'sleigh' || s.id === 'sleigh_home') { const f = env.figure(FOLK.driver); f.g.position.set(0.1, 0.12, -0.55); g.add(f.g); people.push({ f, id: 'driver', g }); }
      root.add(g);
    }
    for (let i = 0; i < 3; i++) { const g = imp(false); imps.push({ g, x: 0, y: 0, hop: 0 }); root.add(g); }
    const t = spot('thief'); thief = imp(true); thief.position.set(t.x + 0.5, ground(t.x, t.y) + 0.3, t.y + 0.5); root.add(thief);
    footprints();
    scene.add(root);
    placeImps(true);
  }
  function footprints() {
    const geo = new THREE.CircleBufferGeometry(0.09, 7).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ color: lin(0x6ab0d0), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    layout.prints.forEach((p, i) => { for (const s of [-1, 1]) add(root, geo, m, p.x + 0.5 + s * 0.14, ground(p.x, p.y) + 0.07, p.y + 0.5 + s * 0.22).scale.z = 1.6; });
  }
  function placeImps(now) {
    for (const [id, x, y] of state?.imps ?? []) {
      const i = imps[id];
      if (!i || (i.x === x && i.y === y)) continue;
      i.from = now || !i.x ? null : { x: i.x, y: i.y };
      i.x = x; i.y = y; i.hop = performance.now();
    }
  }
  function remove() {
    if (!root) return;
    scene.remove(root);
    root.traverse((o) => o.geometry?.dispose?.());
    for (const p of people) p.f.release();
    people.length = imps.length = flames.length = 0;
    root = pine = thief = shedLamp = goldBell = null;
  }

  /* ---------- snow, snowballs, confetti, light ---------- */
  const flakeGeo = new THREE.BufferGeometry(), flake = new Float32Array(FLAKES * 3);
  for (let i = 0; i < flake.length; i += 3) { flake[i] = Math.random() * 28 - 14; flake[i + 1] = Math.random() * 9; flake[i + 2] = Math.random() * 28 - 14; }
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flake, 3));
  const soft = document.createElement('canvas');
  soft.width = soft.height = 32;
  const ink = soft.getContext('2d'), fade = ink.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.45, 'rgba(255,255,255,.75)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  ink.fillStyle = fade; ink.fillRect(0, 0, 32, 32);
  const flakeMat = new THREE.PointsMaterial({ color: lin(0xdce6f0), map: new THREE.CanvasTexture(soft), size: 0.07, transparent: true, opacity: 0.8, depthWrite: false });
  const biggest = { value: 6 * Math.min(2, globalThis.devicePixelRatio || 1) };
  flakeMat.onBeforeCompile = (s) => {
    s.uniforms.uBiggest = biggest;
    s.vertexShader = 'uniform float uBiggest;\n' + s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, uBiggest);\n#include <logdepthbuf_vertex>');
  };
  const snow = new THREE.Points(flakeGeo, flakeMat);
  snow.frustumCulled = false; snow.visible = false;
  scene.add(snow);
  const ballGeo = new THREE.IcosahedronBufferGeometry(0.11, 1), ballMat = std(0xd8e2ec, 0.9);
  const balls = [], bits = [];
  const bitGeo = new THREE.PlaneBufferGeometry(0.1, 0.07), bitMats = [0xc09a3c, 0x8a1f1a, 0x2c5a38, 0xc8d4e0].map((c) => new THREE.MeshBasicMaterial({ color: lin(c), side: THREE.DoubleSide }));
  function scatter(x, y, z, n, colour) {
    if (calm()) return;
    for (let i = 0; i < (lowQuality() ? n / 3 : n) && bits.length < BITS; i++) {
      const o = new THREE.Mesh(bitGeo, bitMats[colour ?? i % 4]);
      o.position.set(x, y, z); scene.add(o);
      const a = Math.random() * 6.28, r = 0.3 + Math.random() * (colour === 3 ? 0.9 : 2.2);
      bits.push({ o, vx: Math.cos(a) * r, vy: 1 + Math.random() * (colour === 3 ? 1.5 : 4), vz: Math.sin(a) * r, life: 1 + Math.random() * 1.8, floor: y - 1.2 });
    }
  }
  function throwBall(from, x, y, hit) {
    const a = env.figureAt(from);
    if (!a || balls.length >= BALLS) return;
    const o = new THREE.Mesh(ballGeo, ballMat);
    scene.add(o);
    const miss = hit ? 0 : 0.9;
    balls.push({ o, t: 0, ax: a.x, ay: a.y + 1.35, az: a.z, bx: x + 0.5 + miss, by: ground(x, y) + (hit ? 0.8 : 0.05), bz: y + 0.5 + miss, hit });
    sfx.whoosh();
  }
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: env.glowTex, color: lin(0xffc070), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  orb.visible = false; scene.add(orb);
  const others = new Map();
  function selfLight(now) {
    const wick = (state && now - at < state.wick) || !!env.wickLit?.(), gear = env.worn(), lantern = gear[6] === 'festival_lantern' || gear[6] === 'tallow_lantern';
    const on = wick || lantern, p = env.figureAt(env.myId());
    if (on && !lights) { lights = new THREE.PointLight(0xffffff, 0, 11, 1.6); scene.add(lights); }
    if (lights) {
      lights.intensity = on ? 1.5 + env.night() * 1.8 : 0;
      if (on && p) { lights.color.set(wick ? 0xbfe0ff : 0xffa850); lights.position.set(p.x - 0.4, p.y + 1.5, p.z + 0.4); }
    }
    orb.visible = !!on && !!p;
    if (orb.visible) { orb.material.color.copy(lin(wick ? 0x9ad0ff : 0xffa850)); orb.scale.setScalar(wick ? 2.4 : 1.1); orb.position.set(p.x, p.y + (wick ? 1.1 : 0.8), p.z); }
    /* other people's lanterns glow, without a light of their own: a crowd must not cost a phone its frames */
    const seen = new Set();
    for (const [id, eq, pos] of env.others()) {
      if (eq?.[6] !== 'festival_lantern' && eq?.[6] !== 'tallow_lantern') continue;
      let s = others.get(id);
      if (!s) { s = new THREE.Sprite(orb.material.clone()); s.material.color.copy(lin(0xffa850)); s.scale.setScalar(1.1); scene.add(s); others.set(id, s); }
      s.position.set(pos.x, pos.y + 0.8, pos.z);
      seen.add(id);
    }
    for (const [id, s] of others) if (!seen.has(id)) { scene.remove(s); others.delete(id); }
  }

  /** In pyjamas, standing still beside a fire: down you sit. */
  function sit() {
    for (const [, eq, pos, f, x, y, moving] of env.figures()) {
      if (moving || eq?.[2] !== 'pyjama_top' || eq?.[3] !== 'pyjama_legs') continue;
      const fair = root && spot('bonfire') && Math.max(Math.abs(spot('bonfire').x - x), Math.abs(spot('bonfire').y - y)) <= 2;
      if (!fair && !env.fireNear(x, y)) continue;
      pos.y -= 0.52;
      for (const l of f.legs) { l.hip.rotation.x = -1.5; l.knee.rotation.x = 1.35; }
      f.arms.forEach((a) => { a.sh.rotation.x = -0.55; a.el.rotation.x = -0.7; });
    }
  }

  function frame(now, dt) {
    const p = me(), south = p.y > env.south;
    SNOWED.uSnow.value = open() ? 1 : 0;
    snow.visible = open() && south && !env.indoors();
    if (snow.visible) {
      const c = env.figureAt(env.myId());
      if (c) snow.position.set(c.x, c.y, c.z);
      const n = lowQuality() ? 260 : FLAKES;
      flakeGeo.setDrawRange(0, n);
      if (!calm()) {
        for (let i = 0; i < n * 3; i += 3) {
          flake[i] += Math.sin(now / 900 + i) * dt * 0.25; flake[i + 1] -= dt * (0.55 + (i % 7) * 0.07); flake[i + 2] += Math.cos(now / 1100 + i) * dt * 0.18;
          if (flake[i + 1] < 0) flake[i + 1] += 9;
        }
        flakeGeo.attributes.position.needsUpdate = true;
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.t += dt / 0.55;
      const k = Math.min(1, b.t);
      b.o.position.set(b.ax + (b.bx - b.ax) * k, b.ay + (b.by - b.ay) * k + Math.sin(k * Math.PI) * 1.2, b.az + (b.bz - b.az) * k);
      if (k >= 1) { scene.remove(b.o); balls.splice(i, 1); scatter(b.bx, b.by, b.bz, 14, 3); if (b.hit) sfx.thud(); }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt; b.vy = Math.max(-0.9, b.vy - 6 * dt);
      b.o.position.x += b.vx * dt; b.o.position.z += b.vz * dt; b.o.position.y = Math.max(b.floor, b.o.position.y + b.vy * dt);
      b.vx *= 1 - 1.6 * dt; b.vz *= 1 - 1.6 * dt;
      b.o.rotation.x += dt * 6; b.o.rotation.y += dt * 4;
      if (b.life <= 0) { scene.remove(b.o); bits.splice(i, 1); }
    }
    selfLight(performance.now());
    if (!root) return;
    const t = performance.now();
    lightPine(t);
    flames.forEach((f, k) => f.scale.set(1 + Math.sin(now / 70 + k) * 0.1, 0.85 + Math.sin(now / 90 + k * 2) * 0.22, 1 + Math.cos(now / 80 + k) * 0.1));
    for (const i of imps) {
      const k = Math.min(1, (t - i.hop) / 500), fx = i.from?.x ?? i.x, fy = i.from?.y ?? i.y;
      const x = fx + (i.x - fx) * k, y = fy + (i.y - fy) * k;
      i.g.position.set(x + 0.5, ground(x, y) + Math.sin(k * Math.PI) * 1.1 + Math.abs(Math.sin(now / 260 + i.x)) * 0.09, y + 0.5);
      i.g.rotation.y = Math.atan2(p.x - x, p.y - y);
    }
    if (thief) { thief.visible = state.step <= 2; thief.rotation.y = Math.atan2(p.x - spot('thief').x, p.y - spot('thief').y) + Math.sin(now / 300) * 0.3; }
    if (shedLamp) shedLamp.material = state.step >= 4 ? lit : mat(0x2a2620);
    if (goldBell) goldBell.visible = state.step < 4;
    for (const q of people) {
      if (q.id === 'driver') continue;
      q.f.g.rotation.y = Math.atan2(p.x - spot(q.id).x, p.y - spot(q.id).y);
      q.f.head.rotation.y = Math.sin(now / 2100 + q.g.position.x) * 0.3;
    }
  }
  const lit = glow(0x8ac8ff, 3);

  /* ---------- screens ---------- */
  const head = (t) => `<h2>${esc(t)}</h2>`;
  const mins = (ms) => `${Math.max(1, Math.ceil(ms / 60_000))} min`;
  /* a hand bell drawn in its own metal, on a red cushion as in the fair's picture */
  const bellIcon = (name, light, mid, dark, got) => `<span style="display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:72px;opacity:${got ? 1 : 0.38}">
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><defs><linearGradient id="bell${name}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
    <ellipse cx="24" cy="42" rx="19" ry="5" fill="#5a1614"/><circle cx="24" cy="6" r="3.4" fill="none" stroke="${mid}" stroke-width="2.4"/>
    <path d="M24 9c-7 0-10 6-10.500 13c-.4 6-2 9-5.500 12h32c-3.500-3-5.100-6-5.500-12C34 15 31 9 24 9Z" fill="url(#bell${name})" stroke="${dark}" stroke-width="1.2"/>
    <path d="M8 34h32v3.500H8Z" fill="${mid}" stroke="${dark}" stroke-width="1"/><circle cx="24" cy="40" r="3.6" fill="${dark}"/><path d="M19 14c-2 3-2.600 7-2.800 12" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/></svg>
    <small>${name}</small></span>`;
  function journal() {
    if (!state?.open) return;
    const bells = [['Brass', '#e0b070', '#a5702c', '#4e3010', state.step >= 2], ['Silver', '#f4f7fa', '#a9b4c0', '#4a525e', state.step >= 3], ['Gold', '#fff0a0', '#e8b423', '#7a5404', state.step >= 4]];
    const since = performance.now() - at, buffs = [['Festive warmth', state.warm], ['Cider-coated orb', state.cider], ['Soul wick', state.wick]].filter(([, ms]) => ms > since);
    dialog(`<div data-fair="journal">${head('The Solstice Fair')}<p class="muted">15 December to 5 January, in Thistlecombe. The sleigh by Hollowmere well carries you there and back.</p>
      <h3>The Stolen Hearthflame</h3><p>${esc(FAIR_STEPS[state.step])}${state.step === 2 ? ` <b>${state.hits} of 3 hits.</b>` : ''}</p>
      <p style="display:flex;gap:8px;justify-content:center">${bells.map((b) => bellIcon(...b)).join('')}</p>
      <p><b>${state.tokens}</b> Hearth Tokens. Earn them by pelting imps (or friends in the snow by the drift), baking, and pulling crackers. Spend them with the Quartermaster.</p>
      ${buffs.map(([n, ms]) => `<p class="muted">${n}: ${mins(ms - since)} left.</p>`).join('')}
      ${state.lamp ? '<div class="row"><button id="fr-lamp" style="min-height:48px;flex:1">Use your experience lamp</button></div>' : ''}</div>`, () => {
      const b = box.querySelector('#fr-lamp');
      if (b) b.onclick = lampScreen;
    });
  }
  function stallScreen() {
    const has = state.done;
    dialog(`<div data-fair="stall">${head('Quartermaster Ilse')}<p>You hold <b>${state.tokens}</b> Hearth Tokens.${has ? ' Elder Yule\u2019s friends pay a tenth less.' : ''}</p>
      <div class="list">${FAIR_STALL.map((w) => { const c = fairPrice(w.cost, has); return `<div class="li"><img src="${icon(w.gives[0])}" alt=""><span>${esc(w.name)}</span><button data-ware="${w.key}" style="min-height:44px;min-width:96px"${state.tokens < c ? ' disabled' : ''}>${c} tokens</button></div>`; }).join('')}</div></div>`, () => {
      box.querySelectorAll('[data-ware]').forEach((b) => (b.onclick = () => { b.disabled = true; net.fair('buy', { key: b.dataset.ware }); }));
    });
  }
  function lampScreen() {
    dialog(`<div data-fair="lamp">${head('A festive lamp')}<p>${FAIR_LAMP_XP} experience, in one craft of your choosing.</p><div class="row">${FAIR_SKILLS.map((s) => `<button data-skill="${s}" style="min-height:48px;flex:1">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>`, () => {
      box.querySelectorAll('[data-skill]').forEach((b) => (b.onclick = () => { net.fair('lamp', { key: b.dataset.skill }); closeDlg(); }));
    });
  }
  function talkScreen(p) {
    dialog(`<div data-fair="talk">${head(p.who)}${p.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
      ${p.show === 'stall' ? '<div class="row"><button id="fr-go" class="sel" style="min-height:48px;flex:1">See the stall</button></div>' : p.show ? '<div class="row"><button id="fr-go" class="sel" style="min-height:48px;flex:1">Choose your lamp</button></div>' : ''}</div>`, () => {
      const b = box.querySelector('#fr-go');
      if (b) b.onclick = p.show === 'stall' ? stallScreen : lampScreen;
    });
  }
  function finale() {
    const s = spot('pine'), y = ground(s.x, s.y);
    if (pine) pine.from = performance.now();
    for (let i = 0; i < 5; i++) setTimeout(() => scatter(s.x + 0.5 + (i - 2) * 1.1, y + 4, s.y + 1.5, 45), i * 500);
    sfx.choir();
  }

  function chip() {
    if (!hud) {
      hud = document.createElement('button');
      hud.id = 'fairhud';
      hud.style.cssText = 'position:absolute;left:10px;top:46px;z-index:2;min-height:44px;display:none;font:700 13px Manrope,system-ui,sans-serif;color:#f4e6c4;background:#1c130ce0;border:2px solid #8d6a2c;border-radius:10px;padding:4px 10px;box-shadow:0 4px 14px #0009';
      hud.onclick = journal;
      view.appendChild(hud);
      /* the story and task cards above it grow and shrink, so it follows their foot */
      const track = document.getElementById('track');
      if (track) new ResizeObserver(() => (hud.style.top = `${track.offsetTop + track.offsetHeight + 6}px`)).observe(track);
    }
    hud.style.display = state?.open ? '' : 'none';
    if (!state?.open) return;
    hud.textContent = `❄ Solstice Fair · ${state.done ? '✓' : `${Math.max(0, state.step - 1)}/3 bells`} · ${state.tokens} tokens`;
  }

  /* ---------- where things are on screen ---------- */
  function targets() {
    if (!root) return [];
    const out = [];
    for (const s of layout.spots.values()) if (!s.id.startsWith('lamp') && !(s.id === 'thief' && state.step > 2)) out.push({ key: s.id, x: s.x, y: s.y, h: TALL[s.id] ?? (FOLK[s.id] ? 1.9 : 1) });
    imps.forEach((i, n) => out.push({ key: `imp${n}`, x: i.x, y: i.y, h: 1 }));
    return out;
  }

  return {
    get open() { return open(); },
    get state() { return state; },
    blocks: (i) => open() && layout.blocked.has(i),
    frame, sit, journal,
    packet(p) {
      if (p.t === 'fair') {
        const was = state;
        state = p; at = performance.now();
        if (p.open && !root) build();
        if (!p.open) remove();
        placeImps();
        chip();
        if (!was || was.candy !== p.candy) env.redress();
        if (was?.open && p.step > was.step && p.step < 5) sfx.bell();
        if (box.querySelector('[data-fair="stall"]') && env.dialogOpen()) stallScreen();
      } else if (p.t === 'fairTalk') {
        env.stop();
        if (p.show === 'finale') { finale(); setTimeout(() => talkScreen({ ...p, show: 'lamp' }), 4200); }
        else if (p.show === 'stall' && p.lines.length === 0) stallScreen();
        else if (p.show === 'lamp' && !p.lines.length) lampScreen();
        else talkScreen(p);
      } else if (p.t === 'snowball') throwBall(p.from, p.x, p.y, p.hit);
      else return false;
      return true;
    },
    /** A tap on something of the fair's: the nearest to the thumb, within reach of it. `rival` is how near the thumb someone of the realm's is: the fair's tall things must not take a tap meant for them. */
    tap(lx, ly, rival = 1e9) {
      if (!open()) return false;
      let best = null, bd = 1e9;
      for (const t of targets()) {
        const y = ground(t.x, t.y), mid = proj(t.x + 0.5, y + t.h * 0.45, t.y + 0.5), top = proj(t.x + 0.5, y + t.h, t.y + 0.5);
        if (!mid || !top) continue;
        const r = Math.max(24, Math.abs(top[1] - mid[1]) * 1.05), dx = Math.abs(mid[0] - lx), dy = Math.abs(mid[1] - ly);
        if (dx > r * 0.8 || dy > r * 1.1 || Math.hypot(dx, dy) > rival) continue;
        const d = Math.hypot(dx, dy) + camera.position.distanceTo(new THREE.Vector3(t.x, y, t.y)) * 1.5;
        if (d < bd) { bd = d; best = t; }
      }
      if (!best) return false;
      env.stop();
      const throwing = env.count('snowball_sack') && (best.key.startsWith('imp') || (best.key === 'thief' && state.step === 2));
      if (throwing) net.fair('throw', { key: best.key });
      else if (best.key.startsWith('imp')) msg('A Frost Imp. Take a Snowball Sack from the drift and pelt it.');
      else { env.hint(NAMES[best.key]); net.fair('tap', { key: best.key }); }
      return true;
    },
    /** Names over the people and places of the fair. */
    labels(og) {
      if (!open() || !root) return;
      const p = me();
      for (const s of layout.spots.values()) {
        if (!NAMES[s.id] || Math.abs(s.x - p.x) + Math.abs(s.y - p.y) > (FOLK[s.id] ? 26 : 9) || (s.id === 'thief' && state.step > 2)) continue;
        const q = proj(s.x + 0.5, ground(s.x, s.y) + (TALL[s.id] ?? (FOLK[s.id] ? 2.05 : 1.15)) + 0.2, s.y + 0.5);
        if (!q) continue;
        og.lineWidth = 3; og.strokeStyle = 'rgba(0,0,0,.75)'; og.fillStyle = FOLK[s.id] ? '#ffe9a0' : '#cfe0f0';
        og.strokeText(NAMES[s.id], q[0], q[1]); og.fillText(NAMES[s.id], q[0], q[1]);
      }
    },
    /** For the browser tests and the screenshots. */
    debug: () => ({ state, spots: [...layout.spots.values()].map((s) => [s.id, s.x, s.y]), imps: imps.map((i) => [i.x, i.y]) }),
    reset() { state = null; SNOWED.uSnow.value = 0; remove(); chip(); },
  };
}
