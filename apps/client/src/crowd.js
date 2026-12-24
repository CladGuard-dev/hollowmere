/* Crowds. A player is a dozen separate pieces so that they can walk and fight, and each piece is a draw of its
   own (and another for its shadow). Past the nearest few, someone who is standing still is drawn joined up
   instead: the same shapes in the same places, only no longer breathing. Players who dress and stand alike
   share one. The separate pieces stay where they are, unseen, ready for the moment they move. */
const UNSEEN = 1, ATTRS = ['position', 'normal', 'color', 'surf'];

export function makeCrowd({ THREE, join, material }) {
  const made = new Map();
  const plain = (m) => m.isMesh && m.material === material() && m.layers.mask === 1 && !m.geometry.index &&
    ATTRS.every((k) => m.geometry.attributes[k] && !m.geometry.attributes[k].normalized);
  function merge(f) {
    const parts = [];
    f.g.traverseVisible((m) => { if (plain(m)) parts.push(m); });
    if (parts.length < 3) return false;
    const meshes = [], shapes = [];
    let built = false;
    // Some pieces of another player cast no shadow (arms, shins, cape), so they are joined apart from those that do.
    for (const casts of [true, false]) {
      const some = parts.filter((m) => m.castShadow === casts);
      if (!some.length) continue;
      const key = some.map((m) => m.geometry.id).join() + (f.slung ? 's' : '');
      let e = made.get(key);
      if (!e) { e = { key, geo: join(f.g, some), n: 0 }; made.set(key, e); built = true; }
      e.n++;
      const mesh = new THREE.Mesh(e.geo, material());
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      f.g.add(mesh);
      meshes.push(mesh);
      shapes.push(e);
    }
    for (const m of parts) m.layers.set(UNSEEN);
    f.lump = { meshes, parts, shapes };
    return built; // only a new shape costs anything worth rationing
  }
  function restore(f) {
    const l = f.lump;
    if (!l) return;
    for (const m of l.parts) m.layers.set(0);
    for (const m of l.meshes) f.g.remove(m);
    for (const e of l.shapes) if (--e.n === 0) { e.geo.dispose(); made.delete(e.key); }
    f.lump = null;
  }
  return { merge, restore, count: () => made.size };
}
