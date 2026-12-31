// What a blow does to the world: chips, leaves, stone and sparks; the trunk that shudders; the tree that leans and
// falls to its stump, the rock that breaks up, and both growing back. All of it is on screen only. The pieces are
// pooled: nothing is made or freed while the game is running, save a stand-in mesh when a tree falls or grows.
import { lin } from './models/kit.js';

const WOOD = [0x8a6a44, 0xa98a5c, 0x6a4a30], LEAF = [0x3f5a2c, 0x56682f, 0x6a6030], STONE = [0x6e6a62, 0x55514a, 0x8a857a], SPARK = [0xffc46a, 0xff8a2a], WATER = [0x6f8794, 0x93a6ae], STEM = [0x6f7a3a, 0x8a8448];
const CHIPS = 90, SPARKS = 24, SHAKES = 6, FALLS = 4;

export function makeWorkFx({ scene, ground }) {
  const pool = (n, geo, mat) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.instanceMatrix.setUsage?.(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    const colour = new THREE.Color(1, 1, 1);
    for (let i = 0; i < n; i++) mesh.setColorAt(i, colour);
    scene.add(mesh);
    return { mesh, n, next: 0, live: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n), size: new Float32Array(n), flat: new Float32Array(n), spin: new Float32Array(n), floor: new Float32Array(n), weight: new Float32Array(n) };
  };
  const chips = pool(CHIPS, new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }));
  const sparks = pool(SPARKS, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({}));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), tilt = new THREE.Matrix4(), axis = new THREE.Vector3();

  function emit(P, n, x, y, z, colours, { dx = 0, dz = 0, speed = 1.4, up = 1.6, size = 0.035, flat = 0.4, life = 0.8, weight = 9, spread = 0.06, floor } = {}) {
    for (let k = 0; k < n; k++) {
      const i = P.next;
      P.next = (i + 1) % P.n;
      const a = Math.random() * Math.PI * 2, sp = speed * (0.35 + Math.random() * 0.75);
      P.p[i * 3] = x + (Math.random() - 0.5) * spread; P.p[i * 3 + 1] = y + (Math.random() - 0.5) * spread; P.p[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
      P.v[i * 3] = Math.cos(a) * sp * 0.6 + dx * sp; P.v[i * 3 + 1] = up * (0.3 + Math.random() * 0.8); P.v[i * 3 + 2] = Math.sin(a) * sp * 0.6 + dz * sp;
      P.life[i] = life * (0.7 + Math.random() * 0.6);
      P.size[i] = size * (0.6 + Math.random() * 0.9);
      P.flat[i] = flat;
      P.spin[i] = Math.random() * 6;
      P.weight[i] = weight;
      P.floor[i] = (floor ?? ground(x, z)) + 0.02;
      P.mesh.setColorAt(i, c.set(lin(colours[(Math.random() * colours.length) | 0])));
      P.live = Math.max(P.live, P.life[i]);
    }
    P.mesh.instanceColor.needsUpdate = true;
  }
  function fly(P, dt) {
    if (P.live <= 0) return;
    P.live -= dt;
    P.mesh.visible = P.live > 0;
    for (let i = 0; i < P.n; i++) {
      const left = (P.life[i] -= dt);
      if (left <= 0) { s.set(0, 0, 0); m.compose(p.set(0, -50, 0), q, s); P.mesh.setMatrixAt(i, m); continue; }
      const k = i * 3;
      if (P.p[k + 1] > P.floor[i]) {
        P.v[k + 1] -= P.weight[i] * dt;
        P.p[k] += P.v[k] * dt; P.p[k + 1] += P.v[k + 1] * dt; P.p[k + 2] += P.v[k + 2] * dt;
        P.spin[i] += dt * 9;
      }
      const size = P.size[i] * Math.min(1, left * 4);
      q.setFromEuler(e.set(P.spin[i] * (P.p[k + 1] > P.floor[i] ? 1 : 0), P.spin[i] * 0.7, 0));
      m.compose(p.set(P.p[k], Math.max(P.floor[i], P.p[k + 1]), P.p[k + 2]), q, s.set(size, size * P.flat[i], size));
      P.mesh.setMatrixAt(i, m);
    }
    P.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------- the trunk or rock that takes the blow ---------- */
  const shakes = Array.from({ length: SHAKES }, () => ({ prop: null, t: 0, base: new THREE.Matrix4(), ax: 1, az: 0, power: 0 }));
  const alive = (prop) => prop.mesh.parent && prop.mesh.userData.ids?.[prop.n] === prop.i;
  function settle(k) {
    if (k.prop && alive(k.prop)) { k.prop.mesh.setMatrixAt(k.prop.n, k.base); k.prop.mesh.instanceMatrix.needsUpdate = true; }
    k.prop = null;
  }
  /** Rocks a standing tree or rock away from the blow and back. */
  function shudder(prop, dx, dz, power) {
    let k = shakes.find((o) => o.prop && o.prop.mesh === prop.mesh && o.prop.n === prop.n) || shakes.find((o) => !o.prop) || shakes[0];
    settle(k);
    k.prop = prop;
    k.t = 0;
    k.power = power;
    k.ax = dz; k.az = -dx;
    prop.mesh.getMatrixAt(prop.n, k.base);
  }
  function quake(dt) {
    for (const k of shakes) {
      if (!k.prop) continue;
      k.t += dt;
      if (k.t > 0.34 || !alive(k.prop)) { settle(k); continue; }
      const a = k.power * Math.sin(k.t * 46) * (1 - k.t / 0.34) ** 2;
      // about the foot of the thing, not the chunk's corner
      p.setFromMatrixPosition(k.base);
      tilt.makeRotationAxis(axis.set(k.ax, 0, k.az).normalize(), a);
      m.copy(k.base).setPosition(0, 0, 0).premultiply(tilt).setPosition(p.x, p.y, p.z);
      k.prop.mesh.setMatrixAt(k.prop.n, m);
      k.prop.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---------- falling, breaking and growing back ---------- */
  const faded = new Map(); // one see-through copy of a material for each stand-in that may use it at once
  function see(mat, slot) {
    let list = faded.get(mat);
    if (!list) faded.set(mat, (list = []));
    if (!list[slot]) {
      const f = (list[slot] = mat.clone());
      f.onBeforeCompile = mat.onBeforeCompile;
      f.customProgramCacheKey = mat.customProgramCacheKey;
      f.transparent = true;
    }
    return list[slot];
  }
  const falls = Array.from({ length: FALLS }, () => ({ live: false, group: new THREE.Group(), mesh: null, t: 0, wait: 0, kind: '', done: null, started: false, dx: 0, dz: 1, y: 0, calm: false }));
  function end(f) {
    if (!f.live) return;
    f.live = false;
    if (f.mesh) { f.group.remove(f.mesh); f.mesh.dispose?.(); f.mesh = null; }
    scene.remove(f.group);
    const done = f.done, grown = f.grown;
    f.done = f.grown = null;
    grown?.(); // a slot taken back mid-growth must still give the real thing back
    if (!f.started) done?.();
  }
  /**
   * Plays one of 'fall', 'break' or 'grow' with a copy of a standing thing: `what` is {geometry, material, matrix
   * (in the world), x, y, z, i}. `done` is called when the real thing under it may show again.
   */
  function stage(kind, what, { wait = 0, dx = 0, dz = 1, done, calm = false, low = false }) {
    const f = falls.find((o) => !o.live) || falls[0];
    end(f);
    const hinge = kind === 'fall' ? 0.3 : 0;
    f.live = true; f.kind = kind; f.t = 0; f.wait = wait; f.done = done; f.started = false; f.dx = dx; f.dz = dz; f.calm = calm; f.low = low;
    f.i = what.i; f.x = what.x; f.y = what.y; f.z = what.z;
    f.mesh = new THREE.InstancedMesh(what.geometry, see(what.material, falls.indexOf(f)), 1);
    f.mesh.material.opacity = kind === 'grow' ? 0 : 1;
    m.copy(what.matrix);
    p.setFromMatrixPosition(m);
    f.group.position.set(what.x, what.y + hinge, what.z);
    m.setPosition(p.x - what.x, p.y - what.y - hinge, p.z - what.z);
    f.mesh.setMatrixAt(0, m);
    f.mesh.frustumCulled = false;
    f.mesh.castShadow = kind !== 'grow';
    f.group.add(f.mesh);
    f.group.rotation.set(0, 0, 0);
    f.group.quaternion.identity();
    f.group.scale.setScalar(kind === 'grow' ? 0.4 : 1);
    scene.add(f.group);
  }
  /* the blow has landed: the real thing below (stump or rubble) may show */
  function start(f) {
    f.started = true;
    f.done?.();
    f.done = null;
    if (f.calm) return;
    const few = f.low ? 0.5 : 1;
    if (f.kind === 'fall') { emit(chips, Math.round(10 * few), f.x, f.y + 0.4, f.z, WOOD, { dx: f.dx * 0.6, dz: f.dz * 0.6, size: 0.05 }); emit(chips, Math.round(14 * few), f.x, f.y + 2, f.z, LEAF, { speed: 1, up: 0.5, weight: 2.2, flat: 0.14, size: 0.06, life: 1.4, spread: 1 }); }
    if (f.kind === 'break') { emit(chips, Math.round(26 * few), f.x, f.y + 0.3, f.z, STONE, { speed: 1.8, up: 2.6, size: 0.085, flat: 0.75, life: 1.1, spread: 0.45 }); }
  }
  function play(dt) {
    for (const f of falls) {
      if (!f.live) continue;
      if (f.wait > 0) { f.wait -= dt; continue; }
      if (!f.started) start(f);
      f.t += dt;
      const t = f.t, mat = f.mesh.material;
      if (f.kind === 'fall') {
        if (!f.calm) {
          // slow to go, then all at once, with a small bounce as it lands
          const k = Math.min(1, t / 0.95), a = t < 0.95 ? 1.5 * k ** 2.6 : 1.5 - Math.sin(Math.min(1, (t - 0.95) / 0.22) * Math.PI) * 0.07;
          f.group.quaternion.setFromAxisAngle(axis.set(f.dz, 0, -f.dx).normalize(), a);
        }
        mat.opacity = f.calm ? 1 - t / 0.7 : 1 - Math.max(0, (t - 0.9) / 0.45);
        if (t > (f.calm ? 0.7 : 1.35)) end(f);
      } else if (f.kind === 'break') {
        const k = Math.min(1, t / 0.45);
        f.group.scale.set(1 + k * 0.18, 1 - k * 0.8, 1 + k * 0.18);
        f.group.position.y = f.y - k * 0.12;
        mat.opacity = 1 - Math.max(0, (t - 0.15) / 0.35);
        if (t > 0.5) end(f);
      } else {
        const k = Math.min(1, t / 1.1), s2 = 0.4 + 0.6 * k * (2 - k);
        f.group.scale.setScalar(f.calm ? 1 : s2);
        mat.opacity = Math.min(1, k * 1.5);
        if (k >= 1) end(f);
      }
    }
  }

  return {
    emit, shudder,
    /** One blow of `skill` at a point, coming from direction (-dx, -dz). */
    blow(skill, x, y, z, dx, dz, { low = false, calm = false } = {}) {
      if (calm) return;
      const n = low ? 0.5 : 1;
      if (skill === 'woodcutting') {
        emit(chips, Math.round(7 * n), x, y, z, WOOD, { dx: -dx * 0.7, dz: -dz * 0.7, size: 0.04, flat: 0.3, up: 1.5 });
        if (!low) emit(chips, 3, x, y + 1.1, z, LEAF, { speed: 0.6, up: 0.1, weight: 1.6, flat: 0.12, size: 0.05, life: 1.6, spread: 0.9 });
      } else if (skill === 'mining') {
        emit(chips, Math.round(7 * n), x, y, z, STONE, { dx: -dx * 0.5, dz: -dz * 0.5, size: 0.035, flat: 0.7, up: 1.8 });
        if (!low) emit(sparks, 6, x, y + 0.02, z, SPARK, { dx: -dx * 0.6, dz: -dz * 0.6, speed: 2.4, up: 2, size: 0.016, flat: 1, life: 0.28, weight: 7 });
      } else if (skill === 'forging') {
        emit(sparks, Math.round(14 * n), x, y + 0.03, z, SPARK, { speed: 2.6, up: 2.2, size: 0.022, flat: 1, life: 0.42, weight: 7 });
      } else if (skill === 'fishing') emit(chips, Math.round(9 * n), x, y, z, WATER, { speed: 0.8, up: 1.5, size: 0.028, flat: 0.6, life: 0.55, spread: 0.15, floor: y - 0.06 });
      else if (skill === 'crafting' || skill === 'draughtcraft') emit(chips, Math.round(3 * n), x, y, z, STEM, { speed: 0.4, up: 0.8, size: 0.03, flat: 0.15, weight: 3 });
      else if (skill === 'firemaking' || skill === 'smithing') { if (!low) emit(sparks, 3, x, y, z, SPARK, { speed: 0.6, up: 1.1, size: 0.012, flat: 1, life: 0.4, weight: 2 }); }
    },
    fall(what, o) { stage('fall', what, o); },
    shatter(what, o) { stage('break', what, o); },
    grow(what, o) { stage('grow', what, o); const f = falls.find((k) => k.live && k.i === what.i && k.kind === 'grow'); if (f) { f.grown = o.done; f.done = null; } },
    /** Forget anything being played on a tile (it has changed again), or everywhere. */
    cancel(i) { for (const f of falls) if (f.live && (i === undefined || f.i === i)) end(f); if (i === undefined) for (const k of shakes) settle(k); },
    clear() { for (const f of falls) f.done = null; this.cancel(); for (const P of [chips, sparks]) { P.life.fill(0); P.live = 0; P.mesh.visible = false; } },
    update(dt) { fly(chips, dt); fly(sparks, dt); quake(dt); play(dt); },
    /** For the tests: what is being played now. */
    playing: () => falls.filter((f) => f.live).map((f) => ({ i: f.i, kind: f.kind, waiting: f.wait > 0, t: f.t })),
  };
}
