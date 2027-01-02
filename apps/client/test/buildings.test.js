import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '@hollowmere/world';
import { LANDMARK } from '../src/models/buildings.js';
import { painter } from '../src/models/paint.js';
import { interiors } from '../src/models/interiors.js';

/* The painters use a handful of three.js's maths classes; the game gets them from a script tag, so stand
   in just enough of them here: colours pass through, and a frame is a turn about the upright plus a move. */
class Matrix4 {
  constructor() { this.e = [1, 0, 0, 0]; } // cos, sin and the offset are all a standing frame needs
  compose(p, yaw) { this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.p = [p.x, p.y, p.z]; return this; }
  multiplyMatrices(a, b) {
    const q = a.apply(b.p);
    this.c = a.c * b.c - a.s * b.s; this.s = a.s * b.c + a.c * b.s; this.p = q;
    return this;
  }
  apply([x, y, z]) { return [this.p[0] + this.c * x + this.s * z, this.p[1] + y, this.p[2] - this.s * x + this.c * z]; }
}
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  applyMatrix4(m) { return this.set(...m.apply([this.x, this.y, this.z])); }
}
class Attribute { constructor(array) { this.array = array; } }
globalThis.THREE = {
  Matrix4, Vector3,
  Color: class { constructor() { this.r = this.g = this.b = 1; } convertSRGBToLinear() { return this; } },
  Euler: class { constructor(x, y) { this.y = y; } },
  Quaternion: class { setFromEuler(e) { return e.y; } },
  BufferGeometry: class { attributes = {}; setAttribute(k, a) { this.attributes[k] = a; } setIndex(i) { this.index = i; } computeBoundingSphere() {} },
  Float32BufferAttribute: Attribute,
  Mesh: class { constructor(geometry) { this.geometry = geometry; this.position = new Vector3(); } },
  Group: class { children = []; add(c) { this.children.push(c); } },
};

const triangles = (p) => (p.empty ? 0 : p.geometry().index.length / 3);
const drawn = (fn) => { const p = painter(); fn(p); return triangles(p); };

test('flat and hidden faces are left out', () => {
  assert.equal(drawn((p) => p.box(0, 0, 0, 1, 1, 1, 0)), 10);
  assert.equal(drawn((p) => p.box(0, 0, 0, 1, 1, 1, 0, { noTop: true, noX: true })), 4);
  assert.equal(drawn((p) => p.plate(0, 0, 0, 1, 1, 0)), 2);
  assert.equal(drawn((p) => p.flat(0, 0, 0, 1, 1, 0)), 2);
});

const world = loadWorld();
const nearest = (x, y) => world.settlements.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
const houses = world.houses.map((h) => ({ rect: h, kind: h[5], settle: nearest((h[0] + h[2]) / 2, (h[1] + h[3]) / 2) }));

test('every landmark has a house to stand on', () => {
  for (const [name, [, kind]] of Object.entries(LANDMARK)) {
    assert.ok(houses.some((h) => h.settle.name === name && h.kind === kind), `${name} has no ${kind}`);
  }
});

test('furniture never stands on a chest, a person, a forge or inside the doorway', () => {
  const W = world.W, tl = (x, y) => world.tiles[y * W + x];
  const rooms = interiors({
    mats: { plain: {}, ember: {} }, hash: (x, y, s) => Math.abs(Math.sin(x * 12.9 + y * 78.2 + s * 37.7) * 43758.5) % 1,
    tl, obj: world.obj, W, pigment: () => 0x444444, barrel: (P, x, z) => P.box(x, 0.3, z, 0.36, 0.56, 0.36, 0),
  });
  let looked = 0;
  for (const h of houses) {
    const [x0, y0, x1, y1] = h.rect;
    let door = null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (door || tl(x, y) !== 4 || !(x === x0 || x === x1 || y === y0 || y === y1)) continue;
      door = { x, y, nx: x === x0 ? -1 : x === x1 ? 1 : 0, ny: y === y0 ? -1 : y === y1 ? 1 : 0 };
    }
    const style = h.settle.type === 'village' ? 'village' : h.settle.type === 'town' ? 'town' : 'city';
    const room = rooms.room(0, 0, h.rect, h.kind, style, door, h.settle.name, 0.11, []);
    const keep = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (world.obj[y * W + x] && world.obj[y * W + x].t !== 'fire') keep.push([x, y]);
    if (door) keep.push([door.x - door.nx, door.y - door.ny]);
    for (const mesh of room.children) {
      const at = mesh.geometry.attributes.position.array;
      for (let i = 0; i < at.length; i += 3) {
        const [x, y, z] = [at[i], at[i + 1], at[i + 2]];
        if (y < 0.2) continue; // floors, rugs and litter lie under anyone's feet
        /* the middle of the tile, leaving room for what leans in from the next one */
        const hit = keep.find(([kx, ky]) => Math.abs(x - kx - 0.5) < 0.2 && Math.abs(z - ky - 0.5) < 0.2);
        assert.ok(!hit, `${h.kind} in ${h.settle.name} has furniture on ${hit}`);
      }
    }
    looked++;
  }
  assert.ok(looked > 80, 'looked through the realm'); // cities gave up some plain houses for yards
});
