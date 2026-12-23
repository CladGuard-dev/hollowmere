// Things lying on the ground: the item itself, laid down and tipped towards the camera, over a dull gold ring.
// The models are the ones the pack pictures are taken of. THREE is the global r128.
import { iconModel } from './icon-geo.js';
import { modelMat } from './models/kit.js';

const LONG = 0.66, SPARE = 24; // longest side on the ground; shapes kept after the last one of them is gone
const shapes = new Map(); // key -> {geo, used}
let ringGeo = null, ringMat = null, lump = null;

/** An item's model turned to lie on y = 0, facing up and slightly towards the viewer. */
export function lie(geo) {
  geo.rotateX(-Math.PI / 2 + 0.22);
  geo.computeBoundingBox();
  const b = geo.boundingBox, s = LONG / Math.max(0.01, b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(s, s, s);
  geo.computeBoundingSphere();
  return geo;
}

function take(key, def) {
  let s = shapes.get(key);
  if (s) shapes.delete(key); // back in as the newest
  else { const m = iconModel(key, def); if (!m) return null; s = { geo: lie(m.geo), used: 0 }; }
  shapes.set(key, s);
  s.used++;
  if (shapes.size > SPARE) for (const [k, old] of shapes) { if (shapes.size <= SPARE) break; if (!old.used) { old.geo.dispose(); shapes.delete(k); } }
  return s;
}

/** The model for a dropped item. Give it back with `clearDrop` once it is picked up. */
export function dropModel(key, def, turn = 0) {
  ringGeo ||= new THREE.RingGeometry(0.33, 0.38, 20).rotateX(-Math.PI / 2);
  ringMat ||= new THREE.MeshBasicMaterial({ color: 0x7a5c1c, transparent: true, opacity: 0.5, depthWrite: false });
  const g = new THREE.Group(), shape = take(key, def), ring = new THREE.Mesh(ringGeo, ringMat);
  const body = new THREE.Mesh(shape ? shape.geo : lump ||= new THREE.DodecahedronGeometry(0.16), shape ? modelMat() : new THREE.MeshStandardMaterial({ color: 0x6b5a40, roughness: 0.9 }));
  body.castShadow = true;
  body.rotation.y = turn;
  ring.position.y = 0.02;
  g.add(body, ring);
  g.userData.shape = shape;
  return g;
}
export function clearDrop(g) {
  if (g.userData.shape) g.userData.shape.used--;
  else g.children[0].material.dispose();
  g.userData.shape = null;
}
