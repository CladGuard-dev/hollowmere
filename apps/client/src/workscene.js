// Work as it is seen in the world: where a worker stands to reach the thing, what each blow does to it, how a
// used-up tree or rock goes and comes back. It joins work.js (the figure) to workfx.js (the pieces) and asks the
// game only for what it cannot know itself. The true state of the world is never held up: the game changes its
// objects at once, and only what is drawn lags behind by the length of a blow or a fall.
import { makeWork } from './work.js';
import { makeWorkFx } from './workfx.js';
import { CHOP_AT, MINE_REACH } from './workpose.js';
import { shieldPreview } from './models/gear/index.js';

/**
 * `propAt(i)` gives the standing tree or rock on a tile: {i, n, mesh, geometry, material, matrix, x, y, z}, or
 * null. `hidden` is the set of tiles the game must not draw, and `redraw(i)` asks for one to be drawn again.
 */
export function makeWorkScene({ scene, hW, W, propAt, hidden, redraw, lookOf, sfx, here, quality }) {
  const fx = makeWorkFx({ scene, ground: hW });
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3(), hits = [];
  const probe = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  /** How far along a line the thing's surface is first met, or null. */
  function meet(prop, x, y, z, dx, dy, dz) {
    probe.geometry = prop.geometry;
    probe.matrixWorld.copy(prop.matrix);
    ray.set(from.set(x, y, z), way.set(dx, dy, dz));
    hits.length = 0;
    probe.raycast(ray, hits);
    let best = null;
    for (const h of hits) if (best === null || h.distance < best) best = h.distance;
    return best;
  }

  /** Where someone on `tile` stands to do `info`, the way they face, and the spot the blow is aimed at. */
  function aim(info, tile) {
    const fromX = tile.x + 0.5, fromZ = tile.y + 0.5, gy = hW(fromX, fromZ);
    let tx = info.x + 0.5, tz = info.y + 0.5;
    const tree = info.skill === 'woodcutting', rock = info.skill === 'mining';
    const prop = tree || rock ? propAt(info.y * W + info.x) : null;
    if (prop) { tx = prop.x; tz = prop.z; }
    let dx = tx - fromX, dz = tz - fromZ;
    const d = Math.hypot(dx, dz);
    // a fire being lit is under the worker's own feet: they keep the way they face
    if (d < 0.01) return { x: fromX, z: fromZ, rot: tile.rot, at: { x: 0, y: 0.3, z: 0.45 }, dx: Math.sin(tile.rot), dz: Math.cos(tile.rot) };
    dx /= d; dz /= d;
    const heading = Math.atan2(dx, dz);
    let back = 0, rot = heading, at = { x: 0, y: 1, z: 0.7 }, x = fromX, z = fromZ;
    const stand = (px, pz, dist) => {
      // never far from the tile the server has them on
      const sx = px - dx * dist - fromX, sz = pz - dz * dist - fromZ, k = Math.min(1, 0.75 / (Math.hypot(sx, sz) || 1));
      x = fromX + sx * k; z = fromZ + sz * k;
    };
    if (tree) {
      const reach = Math.hypot(CHOP_AT.x, CHOP_AT.z);
      back = (prop && meet(prop, fromX, gy + CHOP_AT.y, fromZ, dx, 0, dz)) ?? d - 0.17;
      stand(fromX + dx * back, fromZ + dz * back, reach - 0.035);
      rot = heading - Math.atan2(CHOP_AT.x, CHOP_AT.z);
      at = CHOP_AT;
    } else if (rock) {
      const near = (prop && (meet(prop, fromX, hW(tx, tz) + 0.16, fromZ, dx, 0, dz) ?? meet(prop, fromX, hW(tx, tz) + 0.07, fromZ, dx, 0, dz))) ?? d - 0.34;
      const px = fromX + dx * (near + 0.15), pz = fromZ + dz * (near + 0.15), down = prop && meet(prop, px, gy + 3, pz, 0, -1, 0);
      const top = down != null ? 3 - down : 0.45;
      stand(px, pz, MINE_REACH);
      // the point sinks a little way into the stone
      at = { x: 0, y: Math.max(0.18, Math.min(0.8, top - 0.04)), z: MINE_REACH };
    } else if (info.skill === 'forging') {
      // the hammer comes down on the face of the anvil, as a pick comes down on a rock
      stand(tx, tz, MINE_REACH);
      at = { x: 0, y: 0.8, z: MINE_REACH };
    } else {
      const want = info.skill === 'crafting' || info.skill === 'draughtcraft' ? 0.58 : info.skill === 'cooking' ? 0.78 : info.skill === 'smithing' ? 0.92 : 0;
      if (want) stand(tx, tz, want);
      at = { x: 0, y: info.skill === 'crafting' || info.skill === 'draughtcraft' ? 0.3 : info.skill === 'fishing' ? 0 : 0.8, z: info.skill === 'fishing' ? 1.15 : 0.6 };
    }
    return { x, z, rot, at, dx, dz };
  }

  const volume = (f, own) => (own ? 1 : 0.45 * Math.max(0, 1 - Math.hypot(f.g.position.x - here().x, f.g.position.z - here().z) / 12));
  const spot = new THREE.Vector3();
  /** The aimed spot in the world, for the chips and the noise. */
  function mark(f, a) {
    const s = Math.sin(a.rot), c = Math.cos(a.rot);
    return spot.set(a.x + s * a.at.z + c * a.at.x, (f.base?.y ?? f.g.position.y) + a.at.y, a.z + c * a.at.z - s * a.at.x);
  }
  function strike(e, a, info) {
    const f = e.f, own = e.id === 'me', vol = volume(f, own);
    if (info.skill === 'fishing' && (e.on.mesh?.geometry.userData.tool === 'rod')) return; // a line only splashes when it is cast or drawn
    if (vol <= 0) return;
    const q = quality(), p = mark(f, a);
    if (info.skill === 'woodcutting' || info.skill === 'mining') {
      const i = info.y * W + info.x, prop = !hidden.has(i) && propAt(i);
      if (prop && !q.calm) fx.shudder(prop, a.dx, a.dz, info.skill === 'mining' ? 0.028 : 0.022);
    }
    if (info.skill === 'fishing') p.y = hW(p.x, p.z) - 0.05;
    fx.blow(info.skill, p.x, p.y, p.z, a.dx, a.dz, q);
    sfx.work(info.skill, vol);
  }

  const works = makeWork({
    aim, lookOf, strike,
    shield: (worn) => (worn.fam ? shieldPreview(worn.fam, worn.tier, worn.heavy).geometry : null),
  });

  const show = (i) => () => { if (hidden.delete(i)) redraw(i); };
  return {
    works, fx, aim,
    /** An attempt of theirs has paid off. */
    paid(id, f) {
      works.paid(id);
      const info = works.info(id);
      if (info?.skill !== 'fishing' || !f) return;
      const vol = volume(f, id === 'me');
      if (vol <= 0) return;
      const x = info.x + 0.5, z = info.y + 0.5, d = Math.hypot(f.g.position.x - x, f.g.position.z - z) || 1, px = x + (f.g.position.x - x) / d * 0.3, pz = z + (f.g.position.z - z) / d * 0.3;
      fx.blow('fishing', px, hW(px, pz) - 0.05, pz, 0, 0, quality());
      sfx.work('fishing', vol);
    },
    /** The thing on tile `i` is used up: `swap` changes the world at once; what is seen waits for the blow. */
    usedUp(i, kind, swap) {
      fx.cancel(i);
      const x = i % W, y = (i - x) / W, prop = !hidden.has(i) && (kind === 'tree' || kind === 'rock') ? propAt(i) : null;
      const wait = works.spent(x, y, performance.now());
      if (prop && wait !== null) {
        hidden.add(i);
        const q = quality(), p = here(), away = Math.hypot(prop.x - p.x, prop.z - p.z) || 1;
        // it goes over away from the one watching, a little to the side so that the fall is seen
        const dx = (prop.x - p.x) / away, dz = (prop.z - p.z) / away, o = { wait, dx: dx * 0.6 - dz * 0.8, dz: dz * 0.6 + dx * 0.8, low: q.low, calm: q.calm, done: show(i) };
        const vol = Math.max(0, 1 - away / 16);
        o.done = () => { show(i)(); if (vol > 0) sfx.work(kind === 'tree' ? 'fall' : 'crumble', vol); };
        if (kind === 'tree') fx.fall(prop, o); else fx.shatter(prop, o);
      }
      swap();
    },
    /** It has grown back, or the seam shows again. */
    grown(i, swap) {
      fx.cancel(i);
      hidden.delete(i);
      swap();
      redraw(i);
      const prop = propAt(i), p = here();
      if (!prop || Math.hypot(prop.x - p.x, prop.z - p.z) > 30) return;
      hidden.add(i);
      redraw(i);
      fx.grow(prop, { done: show(i), calm: quality().calm });
    },
    update(dt) { fx.update(Math.min(dt, 0.05)); },
    /** The tab was hidden: falls that nobody saw are over, and each swing starts again. */
    resume() { works.restart(); fx.clear(); for (const i of hidden) redraw(i); hidden.clear(); },
    /** A new view of the world: nothing left over from the old one. */
    clear() { works.clear(); fx.clear(); for (const i of hidden) redraw(i); hidden.clear(); },
  };
}
