// Cloaks and capes: the cloth they are built from, and how they move.
// A cape stays one mesh over shared geometry. It is bent in the vertex shader from four numbers that belong to the
// wearer (how far each side is swung out, the size of the ripple and where it has got to), so it costs no extra
// draw call or joint. Those numbers come from how fast the figure is moving and where its legs are.
// Nothing here needs three.js until a cape is actually hung on someone.
import { modelMat } from '../kit.js';
import { HIP_Y, KNEE, CAPE_Y } from '../figure.js';

/* ---------- building ---------- */
/**
 * The profile every metal and hide cloak hangs by: off the back of the shoulders, then nearly straight down, its
 * sides brought forward and alternate columns pushed back into folds. `u` runs -0.5..0.5 across, `v` 0..1 down,
 * `col` is the (fractional) column, out of which the folds are made.
 */
export function hang(u, v, col, len = 1) {
  const a = Math.floor(col), t = col - a, f = (n) => (n % 2 ? 0.042 : -0.006), fold = f(a) + (f(Math.ceil(col)) - f(a)) * t;
  return -0.155 - Math.sqrt(Math.min(1, v * 1.8)) * 0.07 - v * 0.022 * len - fold * (0.55 + v * 0.45) + u * u * 0.26;
}

/**
 * Marks a surface as showing only from the side it faces. The two faces of a cloak are two centimetres apart, which
 * the game's depth buffer cannot tell apart across a street: whichever face is turned away is simply not drawn.
 */
export const oneFaced = ([rough, ...rest]) => [rough + 2, ...rest];

/**
 * A cloak as cloth with a thickness: an outer face on `at(i, j)`, a lining just inside it, and the edge between
 * them closed at the sides, the hem and around any opening. `rows` lists the `j` of each seam from collar to hem,
 * so that a narrow last strip makes the hem; `face(i, k)` colours the outer side of column i in strip k.
 */
export function drape(P, at, cols, rows, { th = 0.022, face, lining, edge, surf, edgeSurf = surf, skip = () => false }) {
  const inner = (i, j) => { const p = at(i, j); return [p[0], p[1], p[2] + th]; };
  const outside = oneFaced(surf);
  // the diagonals mirror about the spine, so the facets read as folds rather than stripes
  const sheet = (a, b, c, d, col, front, flip) => {
    const q = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2 + front];
    if (flip) { P.tri(a, b, d, col, outside, q); P.tri(b, c, d, col, outside, q); } else { P.tri(a, b, c, col, outside, q); P.tri(a, c, d, col, outside, q); }
  };
  const strips = rows.length - 1;
  for (let k = 0; k < strips; k++) for (let i = 0; i < cols; i++) {
    const j = rows[k], l = rows[k + 1];
    if (skip(i, j)) continue;
    sheet(at(i, j), at(i + 1, j), at(i + 1, l), at(i, l), face(i, k), 0.2, i >= cols / 2);
    sheet(inner(i, j), inner(i + 1, j), inner(i + 1, l), inner(i, l), lining, -0.2, i >= cols / 2);
    if (k === strips - 1 || skip(i, l)) P.quad(at(i, l), at(i + 1, l), inner(i + 1, l), inner(i, l), edge, edgeSurf);
    for (const [e, next] of [[i, i - 1], [i + 1, i + 1]]) if (next < 0 || next >= cols || skip(next, j)) P.quad(at(e, j), at(e, l), inner(e, l), inner(e, j), edge, edgeSurf);
  }
}

/** A falling collar: from the nape out and down over the shoulders, with a bound outer edge. */
export function capeCollar(P, Y, col, edge, surf, edgeSurf = surf) {
  const n = 6, ring = (rx, y, back, side) => Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n - 0.5) * 3.5;
    return [Math.sin(a) * rx, y - Math.abs(Math.sin(a)) * side, -Math.cos(a) * back - 0.012];
  });
  const nape = ring(0.098, Y + 0.085, 0.104, 0.012), fall = ring(0.215, Y + 0.02, 0.17, 0.004), lip = ring(0.232, Y - 0.004, 0.19, 0.004);
  for (let k = 0; k < n; k++) {
    P.quad(nape[k], nape[k + 1], fall[k + 1], fall[k], col, surf, [0, Y - 0.2, 0]);
    P.quad(fall[k], fall[k + 1], lip[k + 1], lip[k], edge, edgeSurf, [0, Y - 0.2, 0]);
  }
}

/* ---------- fitting ---------- */
/**
 * Notes on a finished cape geometry what moving it needs: how far down it reaches, how near the body its cloth
 * comes at each depth, and the rearmost points of the legs it is worn over (as built, so robes and greaves count).
 * A hip quiver is draped over rather than cut through.
 */
export function fit(cape, legs, quiverAtHip, female) {
  const p = cape.attributes.position, a = p.array;
  if (quiverAtHip) {
    const near = (x, x0, x1) => Math.max(0, Math.min(1, (x - x0) / 0.09, (x1 - x) / 0.09)), shift = female ? 0.012 : 0;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i] + shift, y = a[i + 1] + CAPE_Y;
      const over = near(x, -0.38, 0.02) * Math.max(0, Math.min(1, (1.34 - y) / 0.2, (y - 0.42) / 0.14));
      if (over > 0) a[i + 2] -= 0.1 * over; // both faces together, so it keeps its thickness
    }
    cape.computeVertexNormals();
  }
  const rest = new Array(12).fill(-1);
  let len = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = -a[i + 1];
    if (d > len) len = d;
    if (Math.abs(a[i]) < 0.19 && d > 0.3) { const k = Math.min(11, d / 0.1 | 0); if (a[i + 2] > rest[k]) rest[k] = a[i + 2]; }
  }
  for (let k = 0; k < 12; k++) if (rest[k] === -1) rest[k] = rest[k - 1] ?? -0.04;
  // the rearmost point of each leg segment at each height, in that bone's own space; long faces (a robe's skirt)
  // are sampled along their edges too, not just at their corners
  const rear = (g) => {
    const q = g.attributes.position.array, bins = new Map();
    const note = (x, y, z) => { const k = Math.round(y / 0.07), had = bins.get(k); if (!had || z < had[1]) bins.set(k, [y, z, x]); };
    for (let i = 0; i < q.length; i += 9) for (let c = 0; c < 3; c++) {
      const j = i + c * 3, m = i + (c + 1) % 3 * 3;
      for (let t = 0; t < 1; t += 0.25) note(q[j] + (q[m] - q[j]) * t, q[j + 1] + (q[m + 1] - q[j + 1]) * t, q[j + 2] + (q[m + 2] - q[j + 2]) * t);
    }
    return [...bins.values()].flat();
  };
  cape.userData.fit = { len, rest, legs: legs.map(([hip, knee]) => ({ hip: rear(hip), knee: rear(knee) })) };
  cape.computeBoundingSphere();
  cape.boundingSphere.radius += 0.6; // it swings well clear of where it hangs
  return cape;
}

/* ---------- moving ---------- */
const RUN = 3.3, MAX = 1.15;
const smooth = (t) => t * t * (3 - 2 * t);
/** How much of the swing reaches the cloth `d` below the collar. */
const reach = (d) => smooth(Math.max(0, Math.min(1, d / 0.55)));
const side = (x) => smooth(Math.max(0, Math.min(1, (x + 0.1) / 0.2)));

/** A wearer's state; `u` is what the shader reads: swing on the -x side, on the +x side, ripple, phase. */
export const sway = () => ({ u: { x: 0, y: 0, z: 0.006, w: 0 }, swing: 0, spin: 0, speed: 0 });

/** Where a point of the cape is once bent, in cape space. The shader does exactly this. */
export function bend(x, y, z, u, out) {
  const d = Math.max(0, -y - 0.03), w = side(x);
  const a = (u.x + (u.y - u.x) * w) * reach(d) + u.z * Math.sin(u.w - d * 5 + x * 4) * d;
  const c = Math.cos(a), s = Math.sin(a);
  out[0] = x; out[1] = c * y - s * z; out[2] = s * y + c * z;
  return out;
}

/**
 * The swing each side needs to stay behind the legs as posed: every noted point of a leg is carried into cape
 * space, and the cloth at that depth must lie at least as far round from the collar as it does.
 */
function clear(fitted, legs, capeZ, turn, ripple, out) {
  const ct = Math.cos(turn), st = Math.sin(turn);
  out[0] = out[1] = 0;
  for (let n = 0; n < 2; n++) {
    const hip = legs[n].hip.rotation.x, shin = hip + legs[n].knee.rotation.x, pts = fitted.legs[n];
    const ch = Math.cos(hip), sh = Math.sin(hip), cs = Math.cos(shin), ss = Math.sin(shin);
    for (let part = 0; part < 2; part++) {
      const list = part ? pts.knee : pts.hip, c = part ? cs : ch, s = part ? ss : sh;
      const oy = part ? HIP_Y - KNEE * ch : HIP_Y, oz = part ? -KNEE * sh : 0, ox = legs[n].hip.position.x;
      for (let i = 0; i < list.length; i += 3) {
        const py = oy + c * list[i] - s * list[i + 1] - CAPE_Y, pz = oz + s * list[i] + c * list[i + 1] - capeZ, px = ox + list[i + 2];
        const x = ct * px - st * pz, z = st * px + ct * pz - 0.02, far = Math.hypot(py, z);
        if (-py < 0.3 || far > fitted.len + 0.05 || Math.abs(x) > 0.34) continue;
        const d = Math.min(far, fitted.len);
        const need = (Math.atan2(-z, -py) - Math.atan2(-fitted.rest[Math.min(11, d / 0.1 | 0)], d)) / Math.max(0.2, reach(d - 0.03)) + ripple + 0.012;
        const w = side(x);
        // a point near the middle holds both sides out
        if (w < 0.85 && need > out[0]) out[0] = need;
        if (w > 0.15 && need > out[1]) out[1] = need;
      }
    }
  }
  return out;
}

const need = [0, 0];
/**
 * Moves a wearer's cape on by `dt` seconds at `speed` units a second: it lifts with speed on a soft spring, so it
 * trails when setting off, streams when running and swings back to rest after stopping.
 */
export function step(state, dt, speed, fitted, legs, capeZ = -0.14, turn = 0, time = 0) {
  state.speed += (speed - state.speed) * Math.min(1, dt * 8);
  const v = Math.min(state.speed, RUN * 1.3), target = Math.min(0.72, v * 0.18), u = state.u;
  for (let left = dt; left > 1e-4; left -= 0.02) {
    const h = Math.min(0.02, left);
    state.spin += ((target - state.swing) * 38 - state.spin * 7.5) * h;
    state.swing += state.spin * h;
  }
  u.z = 0.007 + Math.min(0.06, v * 0.018);
  u.w = (u.w + dt * (1.6 + v * 3.6)) % (Math.PI * 2);
  // standing, a slow breath; the sine keeps it from ever reaching into the body
  const own = Math.max(0, state.swing) + (1 + Math.sin(time * 1.7)) * 0.008;
  clear(fitted, legs, capeZ, turn, u.z * 0.8, need);
  u.x = Math.min(MAX, Math.max(own, need[0]));
  u.y = Math.min(MAX, Math.max(own, need[1]));
  // the middle of the cloth takes the mean of the two sides, so they may not differ by much (a robe meets there)
  u.x = Math.max(u.x, u.y - 0.03);
  u.y = Math.max(u.y, u.x - 0.03);
  return state;
}

/* ---------- on a figure ---------- */
const BEND = `
  {float d=max(0.,-transformed.y-.03);
  float a=mix(uCape.x,uCape.y,smoothstep(-.1,.1,transformed.x))*smoothstep(0.,.55,d)+uCape.z*sin(uCape.w-d*5.+transformed.x*4.)*d;
  float c=cos(a),s=sin(a);
  transformed.yz=vec2(c*transformed.y-s*transformed.z,s*transformed.y+c*transformed.z);
  #ifdef CLOTH
  vCloth=normalMatrix*vec3(transformed.x*.9,s,-c);
  #endif
  }`;
// Flat facets alone turn the shaded wall of every fold into a near-black stripe. Cloth lets light round its folds,
// so each facet leans towards the way the cloth as a whole faces.
const SOFT = `
  if(vSurf.x>1.5){vec3 cloth=normalize(vCloth);normal=normalize(mix(normal,cloth*(dot(cloth,normal)<0.?-1.:1.),.62));}`;
function bent(shader) {
  if (this.userData.base) this.userData.base.onBeforeCompile(shader);
  shader.uniforms.uCape = this.userData.cape;
  if (this.userData.base) shader.fragmentShader = 'varying vec3 vCloth;\n' + shader.fragmentShader
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + SOFT)
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if(vSurf.x>1.5&&!gl_FrontFacing)discard;')
    .replace('float roughnessFactor=vSurf.x;', 'float roughnessFactor=vSurf.x>1.5?vSurf.x-2.:vSurf.x;');
  shader.vertexShader = (this.userData.base ? '#define CLOTH\nvarying vec3 vCloth;\n' : '') + 'uniform vec4 uCape;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + BEND);
  // two faces a finger apart would stripe each other with shadow: cast as if a little further from the sun
  if (!this.userData.base) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z+=.0022*gl_Position.w;');
}
const spare = [];
/** The pair of materials one worn cape needs. They share a program; only the four numbers differ. */
function cloths() {
  if (spare.length) return spare.pop();
  const state = sway(), cape = { value: new THREE.Vector4() };
  const base = modelMat(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  Object.assign(mat.userData, { cape, base });
  depth.userData.cape = cape;
  mat.onBeforeCompile = bent; depth.onBeforeCompile = bent;
  return { state, cape, mat, depth };
}

/** Called as the cape is about to be drawn: reads how far its wearer has come since last time. */
function beforeDraw() {
  const c = this.cloth, s = c.state, at = this.parent.matrixWorld.elements, now = performance.now() / 1000;
  const dt = now - c.then;
  if (dt < 0.004) return;
  const gone = Math.hypot(at[12] - c.x, at[14] - c.z), fitted = this.geometry.userData.fit;
  // out of sight for a while, or moved by a jump: start again from rest rather than whip round
  const fresh = !(dt < 0.3) || gone > 1.5;
  c.then = now; c.x = at[12]; c.z = at[14];
  if (fresh) { s.swing = s.spin = s.speed = 0; }
  step(s, fresh ? 0 : Math.min(0.05, dt), fresh ? 0 : gone / dt, fitted, this.legs, this.position.z, this.rotation.y, now);
  c.cape.value.set(s.u.x, s.u.y, s.u.z, s.u.w);
}

/** Puts a figure's cape mesh in motion. `legs` are the figure's {hip, knee} groups. */
export function wearCape(mesh, legs) {
  const c = mesh.cloth || cloths();
  Object.assign(c, { then: -1, x: 0, z: 0 });
  mesh.cloth = c; mesh.legs = legs;
  mesh.material = c.mat; mesh.customDepthMaterial = c.depth;
  mesh.onBeforeRender = beforeDraw;
}
/** Takes back a removed cape's materials for the next wearer. */
export function doffCape(mesh) {
  if (!mesh?.cloth) return;
  spare.push(mesh.cloth);
  mesh.cloth = null;
  mesh.onBeforeRender = () => {};
}
/** Holds a cape at the shape it would have after a while at `speed`, for still pictures. */
export function stillCape(mesh, legs, speed, phase, source = mesh) {
  const c = cloths(), s = c.state;
  Object.assign(s, { swing: Math.min(0.72, speed * 0.18), spin: 0, speed });
  s.u.w = phase;
  step(s, 0, speed, source.geometry.userData.fit, legs, source.position.z, source.rotation.y);
  c.cape.value.set(s.u.x, s.u.y, s.u.z, s.u.w);
  mesh.material = c.mat; mesh.customDepthMaterial = c.depth; mesh.onBeforeRender = () => {};
}
