/* The sculpted monsters: a painted, boned .glb each (built by assets-src/monsters). Whichever kinds have a
   file in ./rigged/ use it; every other creature is still built in code (creatures.js). A file is fetched the
   first time its monster is near, and the code-built one stands in until it arrives, so nothing waits. */
import { moonlight, rimlight } from './kit.js';
import { lamplit } from '../gfx.js';

const FILES = import.meta.glob('./rigged/*.glb', { eager: true, query: '?url', import: 'default' });
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice('./rigged/'.length, -'.glb'.length), url]));

/* the same beast at another size shares its file, as it shares the code-built shape (creatures.js) */
const ALIAS = { cellar_rat:['courtyard_rat',1.25],gloomdrake_hatchling:['gloomdrake',.55],pebblecross_wraith:['wraith',1.5],deepwild_gloomdrake:['gloomdrake',1.45],void_ravager:['void_beast',1.5] };
const fileOf = (kind) => ALIAS[kind]?.[0] ?? kind;
export const isRigged = (kind) => fileOf(kind) in URLS;

const ready = new Map(), loading = new Map();
let loader = null;

/* the same night outline and lamp light every other figure takes (kit.js, gfx.js) */
function dress(material) {
  material.envMapIntensity = 0.9;
  material.color.setScalar(1.3); /* painted shade is already in the texture, so lift it off the dark ground */
  material.emissiveIntensity = 1.8;
  material.onBeforeCompile = (s) => {
    s.uniforms.uMoon = moonlight();
    s.uniforms.uRim = rimlight();
    s.fragmentShader = 'uniform vec3 uMoon, uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float moonEdge=1.0-abs(dot(normal,normalize(vViewPosition)));
  totalEmissiveRadiance+=uMoon*((diffuseColor.rgb*0.55+0.022)*(0.65+0.35*dot(normal,viewMatrix[1].xyz))+(diffuseColor.rgb*0.5+0.07)*moonEdge*moonEdge);
  totalEmissiveRadiance+=uRim*(diffuseColor.rgb*0.8+0.075)*moonEdge*moonEdge*(0.6+0.4*dot(normal,viewMatrix[1].xyz));`);
  };
  lamplit(material);
}

/* The files pack the bone weights into bytes. The graphics card unpacks them; this three.js does not when it
   works out where a press falls, so it looked for every one of these bodies 255 times too far away and no press
   ever landed on one. Unpack them once. */
function unpack(geometry) {
  const packed = geometry.attributes.skinWeight;
  if (!packed?.normalized) return;
  const most = (packed.array ?? packed.data.array) instanceof Uint8Array ? 255 : 65535, out = new Float32Array(packed.count * 4);
  for (let i = 0; i < packed.count; i++) out.set([packed.getX(i) / most, packed.getY(i) / most, packed.getZ(i) / most, packed.getW(i) / most], i * 4);
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(out, 4));
}

/* The file lists every triangle and then a quarter as many again, over the same points (kit.py). The
   two share their data on the graphics card, so a far monster costs a quarter and the light copy nothing. */
function thin(full) {
  const { near, far } = full.userData;
  if (!far) return;
  const light = new THREE.BufferGeometry();
  for (const name in full.attributes) light.setAttribute(name, full.attributes[name]);
  light.setIndex(full.index);
  light.boundingSphere = full.boundingSphere;
  light.setDrawRange(near, far);
  full.setDrawRange(0, near);
  full.userData.light = light;
}

export function load(wanted) {
  const kind = fileOf(wanted);
  let p = loading.get(kind);
  if (p) return p;
  loader ||= new THREE.GLTFLoader();
  p = new Promise((resolve, reject) => loader.load(URLS[kind], (gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      /* culled by the pose it was built in, so leave room for a lunge or a fall */
      o.geometry.computeBoundingSphere();
      o.geometry.boundingSphere.radius *= 1.6;
      dress(o.material);
      unpack(o.geometry);
      thin(o.geometry);
    });
    ready.set(kind, gltf);
    resolve(gltf);
  }, undefined, reject));
  p.catch(() => loading.delete(kind)); /* a dropped connection: try again when the next one is wanted */
  loading.set(kind, p);
  return p;
}

/** A small beast's body, for building its shaders ahead of time (warm.js). Null if the file is slow or will not
 * come: loading never waits long for it. Throw the meshes away with `done()`. */
export async function sample(kind, wait = 2500) {
  const gltf = await Promise.race([load(kind).catch(() => null), new Promise((r) => setTimeout(r, wait, null))]);
  if (!gltf) return null;
  const body = THREE.SkeletonUtils.clone(gltf.scene), meshes = [], skins = [];
  body.traverse((o) => { if (o.isSkinnedMesh) { meshes.push(o); skins.push(o.skeleton); } });
  if (!meshes.length) return null;
  const still = new THREE.Mesh(meshes[0].geometry, meshes[0].material);
  return { objects: [body, still], done: () => skins.forEach((s) => s.dispose()) };
}

const ONCE = { attack: true, attack2: true, hurt: true, die: true };

/** One monster's bones and clips. */
function animate(root, clips) {
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of clips) {
    const a = actions[clip.name] = mixer.clipAction(clip);
    if (ONCE[clip.name]) { a.loop = THREE.LoopOnce; a.clampWhenFinished = true; }
  }
  let reach = 0;
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) reach = Math.max(reach, o.geometry.userData.reach ?? 0); if (o.isMesh) meshes.push([o, o.geometry, o.geometry.userData.light ?? o.geometry]); });
  let now = null, struck = 0, stung = 0, blows = 0, fine = true, owed = 0, turn = Math.floor(Math.random() * 3);
  function play(name, fade = 0.18) {
    if (now === name) return;
    const next = actions[name], last = actions[now];
    next.reset().play();
    if (last) { if (fade) next.crossFadeFrom(last, fade, false); else last.stop(); }
    now = name;
  }
  play('idle', 0);
  mixer.update(Math.random() * actions.idle.getClip().duration); /* so a pack never breathes in step */
  return {
    reach, /* how far ahead of its feet a blow goes */
    /** s: {dead, moving, winding, attacked: the time of its last blow, hurt: when yours last reached it} */
    update(dt, s) {
      if (s.dead) play('die', 0.08);
      else {
        if (now === 'die') { mixer.stopAllAction(); now = null; play('idle', 0); }
        const busy = (now === 'attack' || now === 'attack2' || now === 'hurt') && actions[now].isRunning();
        const flinch = s.hurt && s.hurt !== stung;
        if (flinch) stung = s.hurt;
        if (s.attacked && s.attacked !== struck) {
          struck = s.attacked;
          const blow = actions.attack2 && ++blows % 2 === 0 ? 'attack2' : 'attack';
          if (now === blow) now = null;
          play(blow, 0.06);
        }
        else if (s.winding) play('wind', 0.25);
        else if (flinch && actions.hurt && (!busy || now === 'hurt')) { if (now === 'hurt') now = null; play('hurt', 0.05); }
        else if (!busy) play(s.moving ? 'walk' : 'idle');
      }
      /* one that is not in full detail moves its bones every third frame, for all the time since */
      owed += dt;
      if (fine || ++turn % 3 === 0) { mixer.update(owed); owed = 0; }
    },
    /* Full detail for those close to you. The rest are drawn light, throw no boned shadow (it would be
       skinned a second time; the soft patch every figure stands on stays) and move less often. */
    detail(on) {
      if (on === fine) return;
      fine = on;
      for (const [mesh, full, light] of meshes) { mesh.geometry = on ? full : light; mesh.castShadow = on; }
    },
    stop() { mixer.stopAllAction(); mixer.uncacheRoot(root); },
  };
}

/**
 * A monster of a kind that has a model. `standIn` builds the code-made creature (same shape as creature()),
 * shown until the file is here. `changed(r)` is called when the model replaces it.
 */
export function riggedCreature(kind, standIn, changed) {
  const g = new THREE.Group(), r = { g };
  let skin = null, gone = false;
  function put(gltf) {
    if (gone) return;
    const body = THREE.SkeletonUtils.clone(gltf.scene);
    const owner = g.userData.m;
    body.scale.multiplyScalar(ALIAS[kind]?.[1] ?? 1);
    body.traverse((o) => { o.userData.m = owner; if (o.isSkinnedMesh) skin = o.skeleton; });
    for (const k of Object.keys(r)) if (k !== 'g') delete r[k];
    g.clear();
    g.add(body);
    r.rig = animate(body, gltf.animations);
    r.rig.reach *= ALIAS[kind]?.[1] ?? 1;
    r.release = release;
  }
  /* each monster has its own bone texture on the graphics card; the shape and paint are shared */
  function release() { gone = true; r.rig?.stop(); skin?.dispose(); }
  r.release = release;
  if (ready.has(fileOf(kind))) put(ready.get(fileOf(kind)));
  else {
    const { g: temp, ...parts } = standIn();
    Object.assign(r, parts);
    g.add(temp);
    load(kind).then((gltf) => { put(gltf); if (!gone) changed?.(r); }, () => {});
  }
  return r;
}
