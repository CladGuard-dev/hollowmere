// Pack icons photographed from the models in icon-geo.js, with the game's own renderer drawing into a small
// offscreen target. icon() stays synchronous: it hands back the old flat drawing straight away, marked with the
// item's key, and the picture is swapped into every <img> showing it once it has been made. Pictures are made a
// few at a time between frames, so a full bank opening on a phone never stops play. THREE is the global r128.
import { modelMat } from './models/kit.js';
import { iconModel } from './icon-geo.js';

const SIZE = 96, SS = 2, PAD = 4.5; // picture, supersampling, room for the outline
const BUDGET = 8, GAP = 16; // ms of drawing per turn, and between turns
const KEEP = 700; // pictures held; there are fewer items than this today, so nothing is redrawn in a session
const MARK = '#ic-';

export function makeIconArt(renderer) {
  const done = new Map(), failed = new Set(), waiting = new Set(), batches = [];
  const stats = { made: 0, ms: 0, worst: 0, bytes: 0, failed: 0 };
  let studio = null, batch = null, timer = 0, swapping = 0;

  function makeStudio() {
    const target = new THREE.WebGLRenderTarget(SIZE * SS, SIZE * SS);
    target.texture.encoding = THREE.sRGBEncoding;
    const inner = { value: 1 }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    mat.toneMapped = false; // the same picture whatever the world's exposure is doing
    mat.onBeforeCompile = (s) => {
      modelMat().onBeforeCompile(s);
      s.uniforms.uMoon = { value: new THREE.Color(0, 0, 0) }; // pictures are the same day and night
      s.uniforms.uInner = inner;
      // there is no sky to mirror here, so metal gives up some of its mirror; insides of empty armour are dimmed
      s.fragmentShader = 'uniform float uInner;\n' + s.fragmentShader
        .replace('float metalnessFactor=vSurf.y;', 'float metalnessFactor=vSurf.y*.55;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  if(!gl_FrontFacing)diffuseColor.rgb*=uInner;');
    };
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xc4ccd8, 0x4a3828, 1.05));
    for (const [colour, strength, x, y, z] of [[0xffe2bc, 1.55, -0.55, 0.75, 0.85], [0x8aa8d8, 1.15, 0.85, 0.35, -0.45], [0xd8c8b8, 0.3, 0.8, -0.2, 0.7]]) {
      const l = new THREE.DirectionalLight(colour, strength);
      l.position.set(x, y, z);
      scene.add(l);
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    return { target, inner, mat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40), canvas, g: canvas.getContext('2d'), pix: new Uint8Array(SIZE * SS * SIZE * SS * 4), clear: new THREE.Color() };
  }

  /** Draws a model into the target and leaves the pixels in studio.pix. */
  function shoot(m) {
    const s = studio, mesh = new THREE.Mesh(m.geo, s.mat), cam = s.cam;
    const half = Math.max(m.max[0] - m.min[0], m.max[1] - m.min[1]) / 2 * SIZE / (SIZE - PAD * 2) / (m.fill || 1) || 1;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.position.set((m.min[0] + m.max[0]) / 2, (m.min[1] + m.max[1]) / 2, m.max[2] + 10);
    cam.far = 20 + m.max[2] - m.min[2];
    cam.updateProjectionMatrix();
    mesh.frustumCulled = false;
    s.inner.value = m.inner;
    s.scene.add(mesh);
    const was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    s.clear.copy(renderer.getClearColor(s.clear));
    try {
      renderer.setRenderTarget(s.target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(s.scene, cam);
      renderer.readRenderTargetPixels(s.target, 0, 0, SIZE * SS, SIZE * SS, s.pix);
    } finally {
      renderer.setRenderTarget(was);
      renderer.setClearColor(s.clear, alpha);
      s.scene.remove(mesh);
    }
  }

  /** True once the picture is on its way. */
  function make(key, def) {
    const t0 = performance.now(), m = iconModel(key, def);
    if (!m) return false;
    studio ||= makeStudio();
    try { shoot(m); } finally { m.geo.dispose(); }
    const img = finish(studio.pix, studio.g.createImageData(SIZE, SIZE));
    if (!img) return false;
    studio.g.putImageData(img, 0, 0);
    // a blob address is short, so a bank of hundreds does not rebuild megabytes of markup
    studio.canvas.toBlob((blob) => {
      waiting.delete(key);
      if (!blob) { failed.add(key); return; }
      done.set(key, URL.createObjectURL(blob));
      stats.bytes += blob.size;
      while (done.size > KEEP) { const [old, url] = done.entries().next().value; done.delete(old); URL.revokeObjectURL(url); }
      swapping ||= setTimeout(swap, 0);
    });
    const ms = performance.now() - t0;
    stats.made++; stats.ms += ms; stats.worst = Math.max(stats.worst, ms);
    return true;
  }

  function swap() {
    swapping = 0;
    for (const img of document.querySelectorAll(`img[src*="${MARK}"]`)) {
      const src = img.getAttribute('src'), url = done.get(decodeURIComponent(src.slice(src.lastIndexOf(MARK) + MARK.length)));
      if (url) img.setAttribute('src', url);
    }
  }

  function pump() {
    timer = 0;
    if (renderer.getContext().isContextLost()) { timer = setTimeout(pump, 500); return; }
    const t0 = performance.now();
    batch = null;
    do {
      const list = batches[0];
      if (!list) break;
      const [key, def] = list.shift();
      if (!list.length) batches.shift();
      let ok = false;
      try { ok = make(key, def); } catch (e) { console.warn('icon not drawn:', key, e); }
      if (ok) continue;
      waiting.delete(key);
      // a picture that cannot be made leaves the flat one standing, and is not tried again
      if (!renderer.getContext().isContextLost()) { failed.add(key); stats.failed++; }
    } while (performance.now() - t0 < BUDGET);
    if (batches.length) timer = setTimeout(pump, GAP);
  }

  return {
    /** The address of item `key`'s icon: its picture if made, else `flat`, to be swapped when it is. */
    url(key, def, flat) {
      const url = done.get(key);
      if (url) { done.delete(key); done.set(key, url); return url; }
      if (failed.has(key)) return flat;
      if (!waiting.has(key)) {
        waiting.add(key);
        // whatever was asked for last is what the player is looking at: it goes first, in the order shown
        if (!batch) batches.unshift(batch = []);
        batch.push([key, def]);
        timer ||= setTimeout(pump, 0);
      }
      return flat + MARK + encodeURIComponent(key);
    },
    busy: () => waiting.size > 0 || swapping !== 0,
    stats: () => ({ ...stats, held: done.size, queued: waiting.size }),
  };
}

/**
 * Supersampled pixels to the finished icon: shrunk, shadows lifted so nothing sinks into the slot, a touch more
 * colour, a lit edge on the side the light comes from and a dark outline round the whole. Null if nothing drew.
 */
function finish(src, out) {
  const n = SIZE, d = out.data, a = new Float32Array(n * n), rgb = new Float32Array(n * n * 3);
  let any = false;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, al = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const p = (((n - 1 - y) * SS + j) * n * SS + x * SS + i) * 4; // the target reads bottom row first
      if (src[p + 3]) { r += src[p]; g += src[p + 1]; b += src[p + 2]; al++; }
    }
    if (!al) continue;
    any = true;
    const q = y * n + x;
    a[q] = al / (SS * SS);
    const c = [r, g, b].map((v) => 0.05 + 0.95 * (v / al / 255) ** 0.84), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    for (let k = 0; k < 3; k++) rgb[q * 3 + k] = l + (c[k] - l) * 1.04;
  }
  if (!any) return null;
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : a[y * n + x]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = y * n + x, o = q * 4, cover = a[q];
    let ring = 0;
    if (cover < 1) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const v = at(x + i, y + j);
      if (v) ring = Math.max(ring, v * Math.min(1, Math.max(0, 3.1 - Math.hypot(i, j))));
    }
    let lit = 0;
    if (cover) lit = Math.max(0, cover - Math.min(at(x - 2, y - 2), at(x, y - 2))) * 0.24 + Math.max(0, cover - at(x + 2, y)) * 0.1;
    const under = ring * 0.92 * (1 - cover), alpha = cover + under;
    if (!alpha) continue;
    for (let k = 0; k < 3; k++) {
      const c = cover ? rgb[q * 3 + k] + lit * [1, 0.94, 0.82][k] : 0;
      d[o + k] = (c * cover + [0.047, 0.031, 0.024][k] * under) / alpha * 255;
    }
    d[o + 3] = alpha * 255;
  }
  return out;
}
