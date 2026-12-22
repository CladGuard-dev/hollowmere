// What hangs in the air: shafts of light in the woods, cold flames and falling ash in the north,
// and the next country's outline standing in the haze beyond the fog.
import { rnd } from './natkit.js';

const TAU = 6.2832;

export function makeAmbient(THREE, { wilds, country, deepwildY, hW, openAt }) {
  const group = new THREE.Group();
  const glowMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const geo = (pos, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  };
  // a shaft: two slanting ribbons, brightest along the middle and gone at both ends
  const shaft = (() => {
    const pos = [], col = [];
    const rows = [[0, 0, 0], [1.6, 1, 0.55], [5.2, 0, 1.75]]; // height, strength, lean
    for (const [ax, az] of [[0.85, 0], [0.25, 0.7]]) {
      for (let i = 0; i < 2; i++) {
        const [y0, k0, l0] = rows[i], [y1, k1, l1] = rows[i + 1];
        for (const d of [-1, 1]) {
          const a = [l0 + ax * d, y0, az * d], b = [l1 + ax * d * 0.5, y1, az * d * 0.5], m0 = [l0, y0, 0], m1 = [l1, y1, 0];
          for (const [p, k] of [[a, 0], [m0, k0], [m1, k1], [a, 0], [m1, k1], [b, 0]]) { pos.push(...p); col.push(0.62 * k, 0.55 * k, 0.34 * k); }
        }
      }
    }
    return geo(pos, col);
  })();
  const flame = (() => {
    const pos = [], col = [];
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7, x = Math.cos(a) * (k ? 0.12 : 0), z = Math.sin(a) * (k ? 0.12 : 0), h = k ? 0.28 : 0.5, r = k ? 0.07 : 0.12;
      for (let s = 0; s < 4; s++) {
        const p = s * 1.571, q = p + 1.571;
        pos.push(x + Math.cos(p) * r, 0.08, z + Math.sin(p) * r, x + Math.cos(q) * r, 0.08, z + Math.sin(q) * r, x, h, z);
        col.push(0.08, 0.42, 0.48, 0.08, 0.42, 0.48, 0, 0.08, 0.16);
      }
    }
    return geo(pos, col);
  })();
  const shafts = new THREE.InstancedMesh(shaft, glowMat(), 28), flames = new THREE.InstancedMesh(flame, glowMat(), 14);
  const ASH = 240, ashPos = new Float32Array(ASH * 3), ashGeo = new THREE.BufferGeometry();
  for (let i = 0; i < ASH; i++) ashPos.set([rnd(i, 1) * 28 - 14, rnd(i, 2) * 3.6, rnd(i, 3) * 28 - 14], i * 3);
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  const ash = new THREE.Points(ashGeo, new THREE.PointsMaterial({ color: 0x9a9088, size: 0.045, transparent: true, opacity: 0.75, depthWrite: false }));
  for (const m of [shafts, flames, ash]) { m.frustumCulled = false; group.add(m); }
  shafts.count = flames.count = 0;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let atX = -1e9, atZ = -1e9, fires = [], last = 0;

  function place(x, z) {
    atX = x; atZ = z;
    let n = 0;
    const C = 8, i0 = Math.floor(x / C), j0 = Math.floor(z / C);
    for (let j = j0 - 3; j <= j0 + 3; j++) for (let i = i0 - 3; i <= i0 + 3; i++) {
      const sx = i * C + 1 + rnd(i, j, 601) * 6, sz = j * C + 1 + rnd(i, j, 602) * 6;
      if (rnd(i, j, 603) > 0.42 || sz < deepwildY || country(sx, sz) !== 1 || n >= 28) continue;
      const w = 0.7 + rnd(i, j, 604) * 0.8;
      shafts.setMatrixAt(n++, m4.compose(v.set(sx, hW(sx, sz), sz), q.setFromAxisAngle(up, -0.5 + rnd(i, j, 605) * 0.3), s.set(w, 0.8 + rnd(i, j, 606) * 0.4, w)));
    }
    shafts.count = n;
    shafts.instanceMatrix.needsUpdate = true;
    fires = [];
    const F = wilds.FIRE, a0 = Math.floor(x / F), b0 = Math.floor(z / F);
    for (let j = b0 - 2; j <= b0 + 2; j++) for (let i = a0 - 2; i <= a0 + 2; i++) {
      const f = wilds.coldFireIn(i, j);
      if (f && fires.length < 14 && openAt(f.x | 0, f.z | 0)) fires.push(f);
    }
    flames.count = fires.length;
  }

  function update(x, z, ground, now, night) {
    if (Math.hypot(x - atX, z - atZ) > 5) place(x, z);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    shafts.material.opacity = 0.1 * (1 - night);
    shafts.visible = shafts.count > 0 && night < 0.9;
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i], k = 0.85 + Math.sin(now / 130 + i * 2) * 0.16 + Math.sin(now / 57 + i) * 0.07;
      flames.setMatrixAt(i, m4.compose(v.set(f.x, hW(f.x, f.z), f.z), q.setFromAxisAngle(up, now / 900 + i), s.set(1, k, 1)));
    }
    flames.visible = fires.length > 0;
    flames.instanceMatrix.needsUpdate = flames.visible;
    const b = z < deepwildY ? Math.min(1, (deepwildY - z) / deepwildY) : 0;
    ash.visible = z < deepwildY;
    if (!ash.visible) return;
    ashGeo.setDrawRange(0, Math.round(60 + 180 * Math.min(1, b * 2)));
    ash.position.set(x, ground, z);
    for (let i = 0; i < ASH; i++) {
      const k = i * 3;
      ashPos[k] += dt * (0.5 + (i % 5) * 0.1);
      ashPos[k + 1] -= dt * (0.18 + (i % 3) * 0.07) - Math.sin(now / 700 + i) * dt * 0.1;
      if (ashPos[k] > 14) ashPos[k] -= 28;
      if (ashPos[k + 1] < 0) ashPos[k + 1] += 3.6;
    }
    ashGeo.attributes.position.needsUpdate = true;
  }
  return { group, update };
}

/* ---------- the horizon ---------- */
const SEG = 120, RAD = 310;
/* [rise, roughness of the outline, teeth] by REGION; open sea lies flat */
const OUTLINE = [[7, 5, 0], [9, 4, 3], [3, 2, 0], [16, 14, 0], [8, 7, 0], [8, 5, 4], [6, 6, 0], [18, 17, 5]];

export function makeHorizon(THREE, { regionAt, seaAt, vn, colour }) {
  const pos = new Float32Array((SEG + 1) * 6 * 2), tone = new Float32Array((SEG + 1) * 2 * 2), idx = [];
  // two ranges: the far one is drawn first and is fainter
  for (let l = 0; l < 2; l++) {
    const base = l * (SEG + 1) * 2;
    for (let i = 0; i < (SEG + 1) * 2; i++) tone[base + i] = l ? 0.74 : 0.88;
    for (let i = 0; i < SEG; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
  g.setIndex(idx);
  // Drawn after the world but tested as if it stood where the haze is solid: whatever is nearer hides
  // it, and it hides what is fully fogged, which would otherwise cut pale holes in the ranges. Below
  // eye level it is exactly the haze colour, so the ground runs into it without an edge.
  const uFar = { value: 60 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, uniforms: { uHor: colour, uFar },
    vertexShader: `attribute float tone;uniform float uFar;varying float vT,vY;
      void main(){vT=tone;vec4 w=modelMatrix*vec4(position,1.);vY=w.y-cameraPosition.y;
        gl_Position=projectionMatrix*viewMatrix*w;
        vec4 q=projectionMatrix*vec4(0.,0.,-uFar,1.);gl_Position.z=q.z/q.w*gl_Position.w;}`,
    fragmentShader: `uniform vec3 uHor;varying float vT,vY;void main(){gl_FragColor=vec4(uHor*mix(1.,vT,smoothstep(-1.5,4.,vY)),1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`,
  }));
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;

  let atX = -1e9, atZ = -1e9;
  function update(x, z, far) {
    uFar.value = far;
    mesh.position.set(x, 0, z);
    if (Math.hypot(x - atX, z - atZ) < 12) return;
    atX = x; atZ = z;
    const shape = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * TAU;
      // what lies that way, looked at over a fair spread so ranges swell and fall gently
      let rise = 0, rough = 0, teeth = 0;
      for (const d of [70, 130, 200]) for (const w of [-0.12, 0.12]) {
        const px = x + Math.cos(a + w) * d, pz = z + Math.sin(a + w) * d;
        if (seaAt(px, pz)) continue;
        const o = OUTLINE[regionAt(px, pz)];
        rise += o[0] / 6; rough += o[1] / 6; teeth += o[2] / 6;
      }
      shape.push([Math.cos(a), Math.sin(a), rise, rough, teeth]);
    }
    let p = 0;
    for (let l = 0; l < 2; l++) {
      const far = l === 0;
      for (let i = 0; i <= SEG; i++) {
        const [cx, cz, rise, rough, teeth] = shape[i % SEG], r = far ? RAD + 20 : RAD;
        // noise read round a circle, so the outline closes on itself
        const u = cx * (far ? 5 : 9) + 40 + (far ? 17 : 0), w = cz * (far ? 5 : 9) + 40;
        const h = rise * (far ? 1.25 : 0.62) + (vn(u, w, 611) - 0.45) * rough * (far ? 1.6 : 1) + (vn(u * 4, w * 4, 613) - 0.5) * rough * 0.4 + (i % 2) * teeth * (far ? 0.6 : 1);
        pos.set([cx * r, -40, cz * r, cx * r, rise < 0.5 ? -12 : h + 1, cz * r], p);
        p += 6;
      }
    }
    g.attributes.position.needsUpdate = true;
  }
  return { mesh, update };
}
