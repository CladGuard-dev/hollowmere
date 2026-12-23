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
  markRare(g, null);
  if (g.userData.shape) g.userData.shape.used--;
  else g.children[0].material.dispose();
  g.userData.shape = null;
}

// A rare find: a thin column of old-gold light over it and its name, so that it can be seen across a field.
let beamGeo = null, beamMat = null;
function beamShared() {
  if (beamGeo) return;
  beamGeo = new THREE.CylinderGeometry(0.05, 0.17, 2.4, 10, 1, true).translate(0, 1.2, 0);
  // brightest at the foot, gone at the top
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const x = c.getContext('2d'), fade = x.createLinearGradient(0, 0, 0, 64);
  fade.addColorStop(0, '#000'); fade.addColorStop(0.55, '#5a3c08'); fade.addColorStop(1, '#ffc23a');
  x.fillStyle = fade;
  x.fillRect(0, 0, 4, 64);
  beamMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}

function nameTag(text) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), font = '700 34px Cinzel, Georgia, serif';
  x.font = font;
  c.width = Math.ceil(x.measureText(text).width) + 28; c.height = 52;
  x.font = font;
  x.fillStyle = '#140c06e6'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#c49a45'; x.lineWidth = 4; x.strokeRect(2, 2, c.width - 4, c.height - 4);
  x.fillStyle = '#ffd86a'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.0085 * c.width, 0.0085 * c.height, 1);
  s.position.y = 1.15;
  s.renderOrder = 9;
  return s;
}

/** Puts the light and the name on a drop, or with no name takes them off again. */
export function markRare(g, name) {
  const old = g.userData.rare;
  if (old && old.name === name) return;
  if (old) {
    g.remove(old.beam, old.tag);
    old.tag.material.map.dispose();
    old.tag.material.dispose();
    g.userData.rare = null;
  }
  if (!name) return;
  beamShared();
  const beam = new THREE.Mesh(beamGeo, beamMat), tag = nameTag(name);
  g.add(beam, tag);
  g.userData.rare = { name, beam, tag };
}
