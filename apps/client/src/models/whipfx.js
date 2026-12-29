// The four whips' special attacks: ribbons of light swung round the wielder and torn across the foe, sparks,
// and lightning. Specials are rare (two to a full bar of energy), so each is built as it happens and thrown
// away after. Black adds no light, so a ribbon fades out simply by darkening toward its tail.
const LIFE = 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const glow = (opts) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexColors: true, side: THREE.DoubleSide, ...opts });

function geometry(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** A strip through `pts` ([x, y, z, wx, wy, wz]: a point and half its width), white hot down the middle. */
function strip(pts, color) {
  const pos = [], col = [], c = new THREE.Color(color), hot = c.clone().lerp(new THREE.Color(0xffffff), 0.22), dark = new THREE.Color(0);
  const at = (i, side) => { const [x, y, z, wx, wy, wz] = pts[i]; return [x + wx * side, y + wy * side, z + wz * side]; };
  const shade = (i, side) => { const k = Math.pow(i / (pts.length - 1), 0.8); return dark.clone().lerp(side ? c : hot, k * (side ? 0.45 : 0.85)); };
  for (let i = 0; i < pts.length - 1; i++) for (const side of [-1, 1]) {
    for (const [j, s] of [[i, 0], [i + 1, 0], [i + 1, side], [i, 0], [i + 1, side], [i, side]]) {
      pos.push(...at(j, s));
      const v = shade(j, s);
      col.push(v.r, v.g, v.b);
    }
  }
  return geometry(pos, col);
}
/** A crescent of `span` radians lying flat, its bright head at the leading end. */
function arc(r, width, span, color) {
  const n = 28;
  return strip(Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, a = t * span, w = width * Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.86), x = Math.sin(a), z = Math.cos(a);
    return [x * r, 0, z * r, x * w, w * 0.35, z * w];
  }), color);
}
/** A forked bolt from a to b. */
function bolt(a, b, width, color) {
  const n = 9;
  return strip(Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, j = i && i < n ? 0.28 : 0;
    return [a.x + (b.x - a.x) * t + rand(-j, j), a.y + (b.y - a.y) * t + rand(-j, j), a.z + (b.z - a.z) * t + rand(-j, j), 0, width, width * 0.4];
  }).reverse(), color);
}

export function makeWhipFx(scene) {
  const live = [];
  const mesh = (geo, group) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(glow({ depthTest: false })));
    group.add(m);
    return m;
  };
  /** One part of an effect, from `delay` for `dur` ms; `move(obj, k)` poses it. */
  const part = (fx, obj, delay, dur, move) => {
    obj.visible = false;
    fx.parts.push({ obj, delay, dur, move });
  };
  const fade = (k) => (k < 0.12 ? k / 0.12 : k < 0.55 ? 1 : (1 - k) / 0.45);
  const ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k);

  /** A crescent swung about `at`, tipped by rx and rz, turning `turns` radians from `from`. */
  function swing(fx, at, { r, width, color, span = 4.2, rx = 0, rz = 0, from = 0, turns = 4, delay = 0, dur = 520 }) {
    const g = new THREE.Group();
    g.position.copy(at);
    g.rotation.set(rx, 0, rz);
    fx.group.add(g);
    const m = mesh(arc(r, width, span, color), g);
    part(fx, m, delay, dur, (o, k) => {
      o.rotation.y = from + ease(k) * turns;
      o.scale.setScalar(0.72 + ease(k) * 0.36);
      o.material.opacity = fade(k);
    });
  }
  /** Sparks from `at`, flung out and falling; with `to`, drawn across to it instead. */
  function sparks(fx, at, { n, color, speed = 2.4, size = 0.11, to = null, delay = 0, dur = 640 }) {
    const c = new THREE.Color(color), seed = [], col = [];
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), up = rand(-0.2, 1), v = rand(0.35, 1) * speed;
      seed.push([Math.cos(a) * v, up * v, Math.sin(a) * v, rand(0, 1)]);
      col.push(c.r, c.g, c.b);
    }
    const geo = geometry(new Array(n * 3).fill(0), col);
    const points = new THREE.Points(geo, new THREE.PointsMaterial(glow({ depthTest: false, size })));
    points.frustumCulled = false;
    fx.group.add(points);
    part(fx, points, delay, dur, (o, k) => {
      const p = geo.attributes.position, t = k * dur / 1000;
      seed.forEach(([vx, vy, vz, lag], i) => {
        if (to) { // a stream that winds as it goes
          const u = Math.min(1, Math.max(0, k * 1.6 - lag * 0.6)), turn = u * 9 + lag * 6, wide = Math.sin(u * Math.PI) * 0.45;
          p.setXYZ(i, at.x + (to.x - at.x) * u + Math.cos(turn) * wide, at.y + (to.y - at.y) * u + Math.sin(turn) * wide, at.z + (to.z - at.z) * u + Math.sin(turn * 1.3) * wide * 0.6);
        } else p.setXYZ(i, at.x + vx * t, at.y + vy * t - 3 * t * t, at.z + vz * t);
      });
      p.needsUpdate = true;
      o.material.opacity = fade(k);
    });
  }
  /** A ring of light running out along the ground. */
  function shock(fx, at, { r, color, delay = 0, dur = 480, width = 0.22 }) {
    const m = mesh(strip(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return [x * r, 0, z * r, x * width, 0, z * width]; }), color), fx.group);
    m.geometry.attributes.color.array.forEach((_, i, all) => { if (i % 3 === 0) { const c = new THREE.Color(color), v = i / 3 % 6; const lit = v === 0 || v === 1 || v === 3 ? 1 : 0.15; all[i] = c.r * lit; all[i + 1] = c.g * lit; all[i + 2] = c.b * lit; } });
    m.position.copy(at);
    part(fx, m, delay, dur, (o, k) => { o.scale.setScalar(0.2 + ease(k) * 0.8); o.material.opacity = 1 - k; });
  }
  function lightning(fx, a, b, { color, delay = 0, dur = 520 }) {
    const g = new THREE.Group();
    fx.group.add(g);
    const forks = [0, 1, 2].map(() => [mesh(bolt(a, b, 0.07, color), g), mesh(bolt(a, b, 0.03, color), g)]);
    part(fx, g, delay, dur, (o, k) => {
      const on = Math.floor(k * 9) % 3; // it flickers between three paths
      forks.forEach((pair, i) => pair.forEach((m) => { m.visible = i === on || (i + 1) % 3 === on; m.material.opacity = fade(k); }));
    });
  }

  const PLAY = {
    bonespine(fx, you, foe, low) { // three claws raked across the foe, and blood thrown off it
      swing(fx, you, { r: 1.15, width: 0.2, color: 0xc9a06a, rx: 0.25, from: fx.yaw - 2.6, turns: 3.4, dur: 420 });
      for (let i = 0; i < (low ? 1 : 3); i++) {
        const at = foe.clone(); at.y += (i - 1) * 0.34;
        swing(fx, at, { r: 1.45, width: 0.3, color: i === 1 ? 0xff7a3a : 0xff1608, span: 3, rx: 1.15, rz: 0.75, from: fx.yaw + 1.2, turns: 2.6, delay: 110 + i * 70, dur: 620 });
      }
      sparks(fx, foe, { n: low ? 14 : 46, color: 0xff2a1a, speed: 2.6, size: 0.17, delay: 200, dur: 800 });
      const red = foe.clone(); red.y -= 0.8;
      shock(fx, red, { r: 1.7, color: 0xd01808, delay: 200, dur: 700 });
    },
    blightthorn(fx, you, foe, low) { // the thorns bite, and the life runs back down the lash in a green stream
      swing(fx, foe, { r: 1.05, width: 0.3, color: 0x3ed80c, rx: 0.5, rz: -0.4, from: fx.yaw, turns: 3.8, dur: 560 });
      sparks(fx, foe, { n: low ? 10 : 30, color: 0x6ee81a, size: 0.16, delay: 80 });
      const root = foe.clone(); root.y -= 0.8;
      shock(fx, root, { r: 1.7, color: 0x2fae08, delay: 100, dur: 700 });
      sparks(fx, foe, { n: low ? 24 : 90, color: 0x52e010, to: you, size: 0.19, delay: 200, dur: 900 });
      for (let i = 0; i < (low ? 1 : 3); i++) {
        const at = you.clone(); at.y += -0.55 + i * 0.45;
        swing(fx, at, { r: 0.75 - i * 0.08, width: 0.17, color: 0x36c80c, rx: 0.12, from: i * 2.1, turns: 5, delay: 520 + i * 110, dur: 620 });
      }
    },
    riftfang(fx, you, foe, low) { // three crescents one after another, each on a new slant
      const slant = [[0.35, 0.55], [-0.3, -0.75], [1.35, 0.1]];
      for (let i = 0; i < 3; i++) {
        const [rx, rz] = slant[i];
        swing(fx, foe, { r: 1.25 + i * 0.12, width: 0.34, color: 0x08c8b4, rx, rz, from: fx.yaw - 2 + i * 1.9, turns: i === 1 ? -3.6 : 3.6, delay: i * 190, dur: 500 });
        sparks(fx, foe, { n: low ? 6 : 18, color: 0x2ae8d4, delay: i * 190 + 90, dur: 460 });
      }
      swing(fx, you, { r: 1.3, width: 0.26, color: 0x0a9c90, rx: -0.2, from: fx.yaw - 3, turns: 4.6 });
    },
    stormrune(fx, you, foe, low, also) { // the whole lash swung full circle, and lightning to all it catches
      const waist = you.clone(); waist.y -= 0.15;
      for (let i = 0; i < (low ? 2 : 4); i++) swing(fx, waist, { r: 2.1 - i * 0.22, width: 0.42 - i * 0.06, color: i % 2 ? 0x2a9cff : 0x0a5cf0, span: 5, rx: (i - 1.5) * 0.09, from: i * 1.7, turns: 6, delay: i * 60, dur: 800 });
      const floor = you.clone(); floor.y -= 0.95;
      shock(fx, floor, { r: 2.9, color: 0x1470e8, delay: 120, dur: 620 });
      for (const [i, to] of [foe, ...also].entries()) {
        lightning(fx, you, to, { color: 0x3aa8ff, delay: 180 + i * 60 });
        const sky = to.clone(); sky.y += 3.2;
        lightning(fx, sky, to, { color: 0x6ac4ff, delay: 260 + i * 60, dur: 420 });
        sparks(fx, to, { n: low ? 10 : 34, color: 0xffc24a, speed: 3, delay: 260 + i * 60 });
      }
    },
  };

  const drop = (fx) => {
    scene.remove(fx.group);
    fx.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  };
  return {
    /** `you` and `foe` are chest points, `also` any others caught; `t0` is when the lash arrives. */
    play(kind, you, foe, also, t0, low) {
      const fx = { group: new THREE.Group(), parts: [], t0, yaw: Math.atan2(foe.x - you.x, foe.z - you.z) };
      PLAY[kind](fx, you.clone(), foe.clone(), low, also);
      scene.add(fx.group);
      live.push(fx);
      while (live.length > 8) drop(live.shift()); // a crowd all at once: the oldest goes
    },
    update(now) {
      for (let i = live.length - 1; i >= 0; i--) {
        const fx = live[i];
        let left = false;
        for (const p of fx.parts) {
          const k = (now - fx.t0 - p.delay) / p.dur;
          p.obj.visible = k >= 0 && k < 1;
          if (p.obj.visible) p.move(p.obj, k);
          if (k < 1) left = true;
        }
        if (!left || now - fx.t0 > LIFE * 3) { drop(fx); live.splice(i, 1); }
      }
    },
  };
}
