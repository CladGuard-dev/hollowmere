// Just enough of three.js for the figure and gear builders to run under node. The game loads the real library
// from a script tag; here the maths that decides shape (rotations, the icosahedron) is real, the rest is inert.
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { return this.set(v.x, v.y, v.z); }
  add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); }
  sub(v) { return this.set(this.x - v.x, this.y - v.y, this.z - v.z); }
  addScaledVector(v, k) { return this.set(this.x + v.x * k, this.y + v.y * k, this.z + v.z * k); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { const l = this.length() || 1; return this.set(this.x / l, this.y / l, this.z / l); }
  crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  applyQuaternion(q) {
    const { x, y, z } = this, ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
    return this.set(ix * q.w - iw * q.x - iy * q.z + iz * q.y, iy * q.w - iw * q.y - iz * q.x + ix * q.z, iz * q.w - iw * q.z - ix * q.y + iy * q.x);
  }
}
class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
class Quaternion {
  x = 0; y = 0; z = 0; w = 1;
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(q) { return this.set(q.x, q.y, q.z, q.w); }
  invert() { return this.set(-this.x, -this.y, -this.z, this.w); }
  normalize() { const l = Math.hypot(this.x, this.y, this.z, this.w) || 1; return this.set(this.x / l, this.y / l, this.z / l, this.w / l); }
  multiplyQuaternions(a, b) { return this.set(a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z, a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z); }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  premultiply(q) { return this.multiplyQuaternions(q, this); }
  setFromAxisAngle(a, angle) { const s = Math.sin(angle / 2); return this.set(a.x * s, a.y * s, a.z * s, Math.cos(angle / 2)); }
  setFromUnitVectors(a, b) {
    let r = a.x * b.x + a.y * b.y + a.z * b.z + 1;
    if (r < 1e-6) { return (Math.abs(a.x) > Math.abs(a.z) ? this.set(-a.y, a.x, 0, 0) : this.set(0, -a.z, a.y, 0)).normalize(); }
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r).normalize();
  }
  setFromEuler({ x, y, z }) { // XYZ order, as three's default
    const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
    this.x = s1 * c2 * c3 + c1 * s2 * s3; this.y = c1 * s2 * c3 - s1 * c2 * s3; this.z = c1 * c2 * s3 + s1 * s2 * c3; this.w = c1 * c2 * c3 - s1 * s2 * s3;
    return this;
  }
}
class Color {
  constructor(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; }
  convertSRGBToLinear() { const f = (v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); this.r = f(this.r); this.g = f(this.g); this.b = f(this.b); return this; }
}
class Float32BufferAttribute { constructor(a, n) { this.array = Float32Array.from(a); this.itemSize = n; this.count = this.array.length / n; } }
class BufferGeometry {
  attributes = {};
  userData = {};
  setAttribute(k, a) { this.attributes[k] = a; return this; }
  computeVertexNormals() {}
  computeBoundingSphere() { this.boundingSphere = { radius: 0 }; }
  dispose() {}
  setDrawRange(start, count) { this.drawRange = { start, count }; }
  scale(x, y, z) { const p = this.attributes.position.array; for (let i = 0; i < p.length; i += 3) { p[i] *= x; p[i + 1] *= y; p[i + 2] *= z; } return this; }
}
const t = (1 + Math.sqrt(5)) / 2;
const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((c) => c / l); });
const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
class IcosahedronGeometry extends BufferGeometry {
  constructor(radius = 1, detail = 0) {
    super();
    let tris = F.map((f) => f.map((i) => V[i]));
    const mid = (a, b) => { const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]], l = Math.hypot(...m); return m.map((c) => c / l); };
    for (let d = 0; d < detail; d++) tris = tris.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
    this.setAttribute('position', new Float32BufferAttribute(tris.flat(2).map((v) => v * radius), 3));
  }
}
globalThis.THREE = { Vector3, Euler, Quaternion, Color, Float32BufferAttribute, BufferGeometry, IcosahedronGeometry };
