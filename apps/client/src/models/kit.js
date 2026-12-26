// The model kit shared by figures, worn gear and creatures.
// Every part of a bone is written into one geometry with its colour and surface baked per vertex, so a model
// costs one draw call per moving part whatever it is made of. THREE is the global r128 build.

export const lin = (h) => new THREE.Color(h).convertSRGBToLinear();

/** Darken/desaturate a colour (k scales, s scales saturation): dyes and metals are never shop-bright. */
export function dye(hex, k = 0.82, s = 0.7) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, y = 0.3 * r + 0.59 * g + 0.11 * b;
  const f = (v) => Math.max(0, Math.min(255, (y + (v - y) * s) * k)) | 0;
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
export const tone = (hex, k) => dye(hex, k, 1);

/* One unique piece in its own colour: every shade of a tier's palette (but its trim and glow) is moved onto
   the dye, keeping how light or dark it was against the others. */
const light = (h) => 0.3 * ((h >> 16) & 255) + 0.59 * ((h >> 8) & 255) + 0.11 * (h & 255);
export function recolour(look, to) {
  if (!to) return look;
  const out = {}, mid = light(look.hide ?? look.cloth ?? look.plate ?? to) || 1;
  for (const [k, v] of Object.entries(look)) out[k] = typeof v !== 'number' ? v : k === 'trim' || k === 'edge' ? 0x7a6434 : (k === 'glow' && v ? tone(to, 0.3) : tone(to, Math.max(0.35, Math.min(1.5, light(v) / mid))));
  return out;
}

/* Surfaces: [roughness, metalness, emissive]. */
export const CLOTH = [0.95, 0, 0], SKIN = [0.7, 0, 0], HIDE = [0.82, 0, 0], FUR = [0.96, 0, 0], PLATE = [0.5, 0.42, 0], MAIL = [0.65, 0.32, 0], HORN = [0.55, 0, 0], WET = [0.62, 0, 0];
export const GLOW = (k) => [1, 0, k];

/* Night light for figures and creatures alone: black hide and dark cloth vanish against night ground, so their
   surfaces take a little moonlight of their own, most where they turn away (which draws the outline of a leg or a
   skirt) and more on what faces the sky. The colour is black by day, so day is untouched. It is one term in the
   shader they already use: no lights, passes or draw calls. */
let moon = null;
export const moonlight = () => moon || (moon = { value: new THREE.Color(0, 0, 0) });
/* By day the sun catches the turning edge of a figure the same way (a fresnel rim), and light bleeds a
   little red through bare skin. Black until the sky sets it. */
let rim = null;
export const rimlight = () => rim || (rim = { value: new THREE.Color(0, 0, 0) });

function patch(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uMoon = moonlight();
    s.uniforms.uRim = rimlight();
    s.vertexShader = 'attribute vec3 surf;\nvarying vec3 vSurf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSurf=surf;');
    s.fragmentShader = 'uniform vec3 uMoon, uRim;\nvarying vec3 vSurf;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vSurf.z;\n  float moonEdge=1.0-abs(dot(normal,normalize(vViewPosition)));\n  totalEmissiveRadiance+=uMoon*((diffuseColor.rgb*0.55+0.022)*(0.65+0.35*dot(normal,viewMatrix[1].xyz))+(diffuseColor.rgb*0.5+0.07)*moonEdge*moonEdge);\n  totalEmissiveRadiance+=uRim*(diffuseColor.rgb*0.8+0.075)*moonEdge*moonEdge*(0.6+0.4*dot(normal,viewMatrix[1].xyz));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n  if (abs(vSurf.x - 0.7) < 0.004 && vSurf.y < 0.01) { float thru = max(dot(-geometry.normal, directionalLights[0].direction) * 0.5 + 0.5, 0.0);\n    reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * thru * thru * vec3(0.11, 0.028, 0.018); }\n#endif');
  };
  return m;
}
let solid = null, ghost = null;
/** The one material every solid model shares. */
export const modelMat = () => solid || (solid = patch(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })));
/** See-through parts (wraith rags, wisp shell). */
export const ghostMat = () => ghost || (ghost = patch(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.62 })));

export const hash3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (pts) => { const c = [0, 0, 0]; for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; } return c; };

/* Sculpted people are lit smoothly (everything else keeps its hard facets) and painted pixel by pixel as they
   are drawn: brush strokes over everything, grime in patches, and bright nicks on metal. The strokes are tied to
   the bone, so they move with the limb; no textures to fetch and nothing to unwrap. */
const STROKES = `varying vec3 vPaint;
float hmHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hmNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hmHash(i), hmHash(i + vec3(1,0,0)), f.x), mix(hmHash(i + vec3(0,1,0)), hmHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hmHash(i + vec3(0,0,1)), hmHash(i + vec3(1,0,1)), f.x), mix(hmHash(i + vec3(0,1,1)), hmHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const PAINT = `#include <color_fragment>
  if (vSurf.z < 0.5) {
    float skin = abs(vSurf.x - 0.7) < 0.004 && vSurf.y < 0.01 ? 0.35 : 1.0, metal = step(0.1, vSurf.y);
    float cloth = step(0.9, vSurf.x) * (1.0 - metal);
    float broad = hmNoise(vPaint * vec3(24.0, 15.0, 24.0)) - 0.5, fine = hmNoise(vPaint * vec3(80.0, 34.0, 80.0)) - 0.5;
    diffuseColor.rgb *= 1.0 + (broad * mix(0.6, 0.22, cloth) + fine * 0.36) * (skin < 1.0 ? 0.07 : 1.0);
    float grime = smoothstep(0.55, 0.8, hmNoise(vPaint * 9.0 + 3.7)) * (skin < 1.0 ? 0.0 : mix(0.5, 0.3, cloth));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.42, 0.3), grime);
    float nick = smoothstep(0.85, 0.94, hmNoise(vPaint * vec3(110.0, 44.0, 110.0))) * metal;
    diffuseColor.rgb = diffuseColor.rgb * (1.0 + nick * 0.4);
  }`;
let smooth = null;
export const figureMat = () => {
  if (smooth) return smooth;
  smooth = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const base = smooth.onBeforeCompile;
  smooth.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = 'varying vec3 vPaint;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPaint=position;');
    s.fragmentShader = STROKES + s.fragmentShader.replace('#include <color_fragment>', PAINT)
      /* a painted outline: surfaces turning away are inked in, so shapes separate at a glance on a small screen */
      .replace('moonEdge=1.0-abs(dot(normal,normalize(vViewPosition)));', 'moonEdge=1.0-abs(dot(normal,normalize(vViewPosition)));\n  diffuseColor.rgb*=1.0-0.6*smoothstep(0.55,0.92,moonEdge);');
  };
  smooth.customProgramCacheKey = () => 'figure';
  return smooth;
};

/** A geometry being written. `o` shifts everything added, so parts can be authored in model space. `finish`
    paints it by hand-painter's rules as it is built (see brushwork), for people seen close. */
export function pack(o = [0, 0, 0], grain = 0.09, finish = false) {
  const pos = [], col = [], srf = [], nrm = [], cache = new Map(); /* nrm: a sculpted corner's own normal, else null */
  const colour = (h) => cache.get(h) || (cache.set(h, lin(h)), cache.get(h));
  const api = {
    grain,
    mud: 0, // height below which what is written is dirtied
    /** One triangle, wound so that it faces away from `inside` when that is given. */
    tri(a, b, c, h, s = CLOTH, inside) {
      if (inside && dot(cross(sub(b, a), sub(c, a)), sub(mid([a, b, c]), inside)) < 0) { const t = b; b = c; c = t; }
      const m = mid([a, b, c]);
      let k = s[2] > 0.5 ? 1 : 1 + (hash3(m[0] * 9, m[1] * 9, m[2] * 9) - 0.5) * api.grain * (finish ? 0.3 : 2), q = colour(h); /* painted figures take their variation from brushwork, not from facet to facet */
      if (s[3]) { // forged surfaces (see gear/forge.js) wear unevenly
        const n = hash3(m[0] * 31, m[1] * 37, m[2] * 41);
        if (s[3] === 1) { // an edge: bright where it faces the sky and gets knocked, nearly gone underneath, broken along its length
          const up = norm(cross(sub(b, a), sub(c, a)))[1];
          k *= (up > 0.3 ? 1 : up > -0.25 ? 0.66 : 0.36) * (n < 0.3 ? 0.55 : 0.8 + n * 0.28);
        } else k *= finish ? 0.96 + n * 0.05 : n < 0.22 ? 0.74 : 0.9 + n * 0.14; // a plate: blotched and tarnished
      }
      if (m[1] < api.mud) { // road dirt, thickest at the ground
        const t = Math.min(1, (api.mud - m[1]) / api.mud * 1.7) * (0.45 + hash3(m[0] * 23, m[1] * 19, m[2] * 29) * 0.5), dirt = colour(0x2e2418);
        q = { r: q.r + (dirt.r - q.r) * t, g: q.g + (dirt.g - q.g) * t, b: q.b + (dirt.b - q.b) * t };
      }
      for (const p of [a, b, c]) { pos.push(p[0] - o[0], p[1] - o[1], p[2] - o[2]); col.push(q.r * k, q.g * k, q.b * k); srf.push(s[0], s[1], s[2]); nrm.push(null); }
    },
    /** A triangle of a sculpted part: each corner brings its own colour, shade and normal. */
    painted(...corners) {
      for (const { p, n, hex, surf, shade } of corners) {
        const q = colour(hex);
        pos.push(p[0] - o[0], p[1] - o[1], p[2] - o[2]); col.push(q.r * shade, q.g * shade, q.b * shade); srf.push(surf[0], surf[1], surf[2]); nrm.push(n[0] || n[1] || n[2] ? n : [0, 1, 0]);
      }
    },
    quad(a, b, c, d, h, s, inside) { api.tri(a, b, c, h, s, inside); api.tri(a, c, d, h, s, inside); },
    /** A skin over rings of equal length; `h` may be a function of (segment, side). */
    skin(rings, h, s, { capA = true, capB = true, loop = true } = {}) {
      const n = rings[0].length, f = typeof h === 'function' ? h : () => h;
      for (let i = 0; i < rings.length - 1; i++) {
        const A = rings[i], B = rings[i + 1], inside = mid([mid(A), mid(B)]);
        for (let k = 0; k < (loop ? n : n - 1); k++) { const j = (k + 1) % n; api.quad(A[k], A[j], B[j], B[k], f(i, k), s, inside); }
      }
      const last = rings.length - 1;
      for (const [on, i, other] of [[capA, 0, 1], [capB, last, last - 1]]) {
        if (!on) continue;
        const R = rings[i], c = mid(R), inside = mid(rings[other]);
        for (let k = 0; k < n; k++) api.tri(c, R[k], R[(k + 1) % n], f(i ? last - 1 : 0, k), s, inside);
      }
    },
    /** A faceted tube through [x,y,z,rx,ry] points: limbs, bodies, necks, tails, horns. */
    tube(pts, sides, h, s, opt) {
      const rings = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = norm(sub(b, a));
        let side = cross([0, 1, 0], d);
        side = Math.hypot(...side) < 0.25 ? norm(cross(d, [0, 0, 1])) : norm(side);
        if (side[0] < 0) side = [-side[0], -side[1], -side[2]];
        let up = norm(cross(d, side));
        if (Math.abs(d[1]) < 0.9 ? up[1] < 0 : up[2] < 0) up = [-up[0], -up[1], -up[2]];
        const rx = p[3], ry = p[4] ?? p[3];
        return Array.from({ length: sides }, (_, k) => {
          const t = (k + 0.5) / sides * Math.PI * 2, cs = Math.cos(t) * rx, sn = Math.sin(t) * ry;
          return [p[0] + side[0] * cs + up[0] * sn, p[1] + side[1] * cs + up[1] * sn, p[2] + side[2] * cs + up[2] * sn];
        });
      });
      api.skin(rings, h, s, opt);
    },
    /** A box centred on c, `top` scaling its upper face; rotated about its centre by r = [rx,ry,rz]. */
    box(w, hh, d, c, h, s, r, top = 1, topD = top) {
      const q = r && new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] || 0, r[1] || 0, r[2] || 0)), v = new THREE.Vector3();
      const ring = (y, kx, kz) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        v.set(i * w / 2 * kx, y, j * d / 2 * kz); if (q) v.applyQuaternion(q); return [c[0] + v.x, c[1] + v.y, c[2] + v.z];
      });
      api.skin([ring(-hh / 2, 1, 1), ring(hh / 2, top, topD)], h, s);
    },
    /** A spike/horn/claw from a to b. */
    spike(a, b, r, h, s = HORN, sides = 4) { api.tube([[...a, r], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r * 0.6], [...b, r * 0.04]], sides, h, s, { capB: false }); },
    /** A lumpy faceted rock/clod/tuft: an icosahedron, each corner pushed in or out by `rough`. */
    lump(c, rx, ry, rz, h, s, rough = 0.2, seed = 1, detail = 0) {
      const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position.array;
      for (let i = 0; i < p.length; i += 9) {
        const t = [0, 3, 6].map((j) => {
          const x = p[i + j], y = p[i + j + 1], z = p[i + j + 2], k = 1 + (hash3(x * 3 + seed, y * 3, z * 3) - 0.5) * 2 * rough;
          return [c[0] + x * rx * k, c[1] + y * ry * k, c[2] + z * rz * k];
        });
        api.tri(t[0], t[1], t[2], h, s, c);
      }
      g.dispose();
    },
    /** Any three.js geometry under a matrix. */
    geom(g, m, h, s) {
      const src = g.index ? g.toNonIndexed() : g.clone(), p = src.attributes.position, v = new THREE.Vector3(), pts = [];
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pts.push([v.x, v.y, v.z]); }
      for (let i = 0; i + 2 < pts.length; i += 3) api.tri(pts[i], pts[i + 1], pts[i + 2], h, s);
      src.dispose();
    },
    get empty() { return !pos.length; },
    build() {
      const out = finish ? brushwork(pos, col, srf, nrm) : { pos, col, srf };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
      g.setAttribute('surf', new THREE.Float32BufferAttribute(out.srf, 3));
      if (out.nrm) g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nrm, 3));
      else g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    },
  };
  return api;
}

/* ---------- brushwork ---------- */
const CREASE = Math.cos(50 * Math.PI / 180);
const value = (x, y, z) => { /* smooth noise, 0..1 */
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let fx = x - i, fy = y - j, fz = z - k, v = 0;
  fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz);
  for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2; v += (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (d ? fz : 1 - fz) * hash3(i + a, j + b, k + d); }
  return v;
};
/**
 * Paints code-built clothes and armour the way the sculpted flesh is painted: gentle curves are smoothed and hard
 * corners kept, ridges catch a highlight, hollows are shaded, and uneven strokes break up flat fields of colour.
 * No triangles are added (crowds pay for every one): the fine strokes are painted by figureMat. Sculpted corners
 * pass through untouched.
 */
function brushwork(pos, col, srf, nrm) {
  const tris = [];
  const corner = (i) => ({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], c: [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], s: [srf[i * 3], srf[i * 3 + 1], srf[i * 3 + 2]], n: nrm[i] });
  for (let i = 0; i < nrm.length; i += 3) tris.push([corner(i), corner(i + 1), corner(i + 2)]);
  /* faces meeting at each point, for smoothing and for telling a ridge from a hollow */
  const at = new Map(), key = (p) => `${Math.round(p[0] * 4000)},${Math.round(p[1] * 4000)},${Math.round(p[2] * 4000)}`;
  const faces = tris.map((t) => {
    if (t[0].n) return null;
    const f = { n: norm(cross(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p))), m: mid(t.map((v) => v.p)) };
    for (const v of t) { v.key = key(v.p); (at.get(v.key) || at.set(v.key, []).get(v.key)).push(f); }
    return f;
  });
  const out = { pos: [], col: [], srf: [], nrm: [] };
  let low = Infinity, high = -Infinity; /* each part is lit from its top and sinks into shade at its foot */
  for (let i = 1; i < pos.length; i += 3) { low = Math.min(low, pos[i]); high = Math.max(high, pos[i]); }
  tris.forEach((t, i) => {
    const f = faces[i];
    for (const v of t) {
      let n = v.n, k = 1;
      if (f) {
        const sum = [0, 0, 0];
        let ridge = 0;
        for (const g of at.get(v.key)) {
          const d = dot(f.n, g.n);
          if (d > CREASE) { sum[0] += g.n[0]; sum[1] += g.n[1]; sum[2] += g.n[2]; }
          if (d < 0.86 && d > -0.6) { const out = dot(sub(g.m, v.p), f.n) < -0.002 ? 1 : dot(sub(g.m, v.p), f.n) > 0.002 ? -1 : 0; if (Math.abs(out) > Math.abs(ridge)) ridge = out; }
        }
        n = norm(sum);
        if (!n[0] && !n[1] && !n[2]) n = [0, 1, 0]; /* a sliver with no facing: a blank normal would black out the glow pass */
        if (v.s[2] < 0.5) {
          const [x, y, z] = v.p;
          const metal = v.s[1] > 0.1;
          k = (0.84 + 0.28 * (y - low) / Math.max(0.05, high - low)) + (value(x * 11, y * 11, z * 11) - 0.5) * (metal ? 0.4 : 0.28)
            + (ridge > 0 ? (metal ? 0.55 : 0.28) : ridge < 0 ? -0.3 : 0) + n[1] * 0.14;
        }
      }
      out.pos.push(...v.p); out.col.push(v.c[0] * k, v.c[1] * k, v.c[2] * k); out.srf.push(...v.s); out.nrm.push(...n);
    }
  });
  return out;
}

/** Merges [geometry, material, x, y, z, rx] parts (the weapon and tool tables) into one model geometry. */
export function bake(parts) {
  const P = pack([0, 0, 0], 0.05), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [geo, mat, x, y, z, rx] of parts) {
    q.setFromEuler(new THREE.Euler(rx || 0, 0, 0));
    m.compose(at.set(x || 0, y || 0, z || 0), q, one);
    const src = geo.index ? geo.toNonIndexed() : geo.clone(), p = src.attributes.position, pts = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pts.push([v.x, v.y, v.z]); }
    // the material's colour is already linear; go back to a hex so it passes through the same path as everything else
    const lit = !mat.isMeshBasicMaterial, c = mat.color.clone(), em = lit ? (mat.emissive && mat.emissiveIntensity && mat.emissive.getHex() ? mat.emissiveIntensity * 0.6 : 0) : Math.max(c.r, c.g, c.b);
    if (!lit && em > 1) c.multiplyScalar(1 / em);
    const hex = c.convertLinearToSRGB().getHex(), surf = lit ? [mat.roughness, mat.metalness, em] : [1, 0, Math.max(1, em)];
    for (let i = 0; i + 2 < pts.length; i += 3) P.tri(pts[i], pts[i + 1], pts[i + 2], hex, surf);
    src.dispose();
  }
  return P.build();
}

/** A tapered, diamond-section blade standing on y = y0. */
export function bladeGeo(w, len, th, y0) {
  const P = [[-w / 2, 0, 0], [0, 0, th / 2], [w / 2, 0, 0], [0, 0, -th / 2]].map((p) => [p[0], y0, p[2]]);
  const Q = P.map((p) => [p[0] * 0.82, y0 + len * 0.82, p[2] * 0.8]), tip = [0, y0 + len, 0], v = [];
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; v.push(...P[k], ...P[j], ...Q[j], ...P[k], ...Q[j], ...Q[k], ...Q[k], ...Q[j], ...tip); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}
