// The lit path: a soft gold ribbon laid on the ground from your feet towards what you are after. THREE is
// the global r128 build. One mesh, rebuilt only when you step onto a new tile or the mark moves.
import { route, smooth } from './guide-path.js';

const MAX_POINTS = 160;

export function makeGuideLine(THREE, scene, { walk, height, colour }) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX_POINTS * 3 * 3), col = new Float32Array(MAX_POINTS * 3 * 4), idx = [];
  for (let i = 0; i < MAX_POINTS - 1; i++) {
    const a = i * 3, b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let key = '', shown = 0;

  function lay(points) {
    shown = Math.min(MAX_POINTS, points.length);
    for (let i = 0; i < shown; i++) {
      const [x, z] = points[i], [ax, az] = points[Math.max(0, i - 1)], [bx, bz] = points[Math.min(shown - 1, i + 1)];
      const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len;
      // fades in just ahead of the feet and out at the far end
      const fade = Math.min(1, i / 6) * Math.min(1, (shown - 1 - i) / 14);
      for (let s = 0; s < 3; s++) {
        const off = (s - 1) * 0.17, v = (i * 3 + s) * 3, px = x + nx * off, pz = z + nz * off, k = s === 1 ? fade : 0;
        pos[v] = px;
        pos[v + 1] = height(px, pz) + 0.07;
        pos[v + 2] = pz;
        // a solid gold thread that thins to nothing at its edges, so it reads on snow as well as on soil
        const c = (i * 3 + s) * 4;
        col[c] = colour.r;
        col[c + 1] = colour.g;
        col[c + 2] = colour.b;
        col[c + 3] = k;
      }
    }
    geo.setDrawRange(0, Math.max(0, shown - 1) * 12);
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }

  return {
    /** `to` null puts the path away. */
    update(from, to, now, still) {
      if (!to) { mesh.visible = false; key = ''; return; }
      const next = `${from}|${to}`;
      if (next !== key) {
        key = next;
        const way = route(walk, from, to);
        if (way.length > 2) lay(smooth(way));
        else shown = 0;
      }
      mesh.visible = shown > 2;
      mat.opacity = still ? 0.8 : 0.72 + Math.sin(now / 420) * 0.16;
    },
    /** The ground has changed under it (a chunk built, a door opened): lay it again. */
    stale() { key = ''; },
    length: () => (mesh.visible ? shown : 0),
  };
}
