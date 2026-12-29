// Who is at work, and what that does to their figure: the tool taken in the hand, the worn weapon put on the back,
// the pose (workpose.js) and a clean end to all of it. The server says who is working (offline, the game's own
// action does); this never decides anything, it only shows it.
import { modelMat } from './models/kit.js';
import { HAND } from './models/gear/grip.js';
import { ELBOW } from './models/figure.js';
import { toolGeo, toolLook } from './models/gear/tools.js';
import { sling } from './models/gear/stance.js';
import { letGo } from './models/gear/twohand.js';
import { newWork, stepWork, paid, untilStrike, poseWork, twoHanded } from './workpose.js';

let qL, qR, lineGeo, lineMat;
const tipAt = [], UP = [];
/* the fishing line: from the tip of the rod, wherever the pose has put it, down to the water */
function layLine(f, rod, line) {
  const v = tipAt[0] || (tipAt[0] = new THREE.Vector3()), foot = tipAt[1] || (tipAt[1] = new THREE.Vector3()), up = UP[0] || (UP[0] = new THREE.Vector3(0, 1, 0));
  const [x, y] = rod.geometry.userData.tip, arm = f.arms[1];
  v.set(x, y, 0).applyQuaternion(rod.quaternion);
  v.y += HAND.y; v.z += HAND.z;
  v.applyQuaternion(qEl.setFromAxisAngle(side, arm.el.rotation.x));
  v.y -= ELBOW;
  v.applyQuaternion(arm.sh.quaternion).add(arm.sh.position);
  foot.set(v.x, -0.08, v.z + 0.16);
  line.position.set((v.x + foot.x) / 2, (v.y + foot.y) / 2, (v.z + foot.z) / 2);
  v.sub(foot);
  line.scale.set(1, v.length(), 1);
  line.quaternion.setFromUnitVectors(up, v.normalize());
}
let qEl, side;
const same = (a, b) => a && b && a.skill === b.skill && a.tool === b.tool && a.x === b.x && a.y === b.y;
// where a one-handed weapon rides while its owner works: [x, y, z (further behind a cloak), turned about z]
const BACK = [0.1, 1.24, -0.19, 2.55];

/**
 * `aim(info, tile)` says where a worker stands and what they strike: {x, z, rot, at}. `lookOf(key)` gives an
 * item's look, `shield(worn)` a shield's geometry to hang on the back, `strike(entry)` is told of every blow.
 */
export function makeWork({ aim, lookOf, shield, strike }) {
  const all = new Map(), shields = new Map();
  const entry = (id) => { let e = all.get(id); if (!e) all.set(id, (e = { id, info: null, st: null, on: null, f: null, linger: 0, lingerInfo: null, seen: null, seenAt: -1e9, w: 0 })); return e; };

  /* everything the work changed, put back */
  function release(e) {
    const on = e.on, f = e.f;
    e.on = null;
    if (!on || !f) return;
    if (on.own) on.mesh.rotation.set(on.mesh.userData.rest ?? 0, on.mesh.userData.roll ?? 0, 0);
    else on.mesh?.parent?.remove(on.mesh); // its geometry is shared by every tool of that kind: nothing to free
    on.line?.parent?.remove(on.line);
    const s = on.stow;
    if (s?.whip) { s.weapon.visible = true; if (f.whip) f.whip.mesh.visible = true; }
    else if (s?.slung) sling(f, false);
    else if (s) { s.home.add(s.weapon); s.weapon.position.set(0, HAND.y, HAND.z); s.weapon.rotation.set(s.weapon.userData.rest ?? 0, s.weapon.userData.roll ?? 0, 0); }
    if (on.shield) { on.shield.parent?.remove(on.shield); f.dress(f.wearing); }
    f.slung = false;
    letGo(f);
    f.head.rotation.set(0, 0, 0);
  }

  /* the tool into the hand, the weapon and shield out of the way */
  function take(e, f, info) {
    const on = { info, mesh: null, own: false, stow: null, shield: null, line: null, aim: null };
    const tool = info.tool && toolLook(info.tool, lookOf(info.tool));
    if (tool && f.weapon && f.weaponKey === info.tool) { on.mesh = f.weapon; on.own = true; }
    else if (tool) {
      on.mesh = new THREE.Mesh(toolGeo(tool.piece, tool.tier), modelMat());
      on.mesh.position.set(0, HAND.y, HAND.z);
      on.mesh.castShadow = on.mesh.receiveShadow = true;
      f.arms[1].el.add(on.mesh);
      if (tool.piece === 'rod' && THREE.BoxGeometry) {
        lineGeo ??= new THREE.BoxGeometry(0.007, 1, 0.007);
        lineMat ??= new THREE.MeshBasicMaterial({ color: 0x8f897a });
        qEl ??= new THREE.Quaternion();
        side ??= new THREE.Vector3(1, 0, 0);
        on.line = new THREE.Mesh(lineGeo, lineMat);
        f.g.add(on.line);
      }
    }
    const w = f.weapon;
    if (w && !on.own) {
      if (f.whip) { w.visible = false; f.whip.mesh.visible = false; on.stow = { whip: true, weapon: w }; }
      else if (f.two || f.bow) { sling(f, true); on.stow = { slung: true }; }
      else {
        on.stow = { home: w.parent, weapon: w };
        f.g.add(w);
        w.position.set(BACK[0], BACK[1], BACK[2] - (f.cape ? 0.11 : 0));
        w.rotation.set(0, 0, BACK[3]);
        f.slung = true;
      }
    }
    const off = f.wearing?.offhand;
    if (off && twoHanded(info.skill)) {
      const key = JSON.stringify(off);
      let geo = shields.get(key);
      if (geo === undefined) shields.set(key, (geo = shield(off)));
      const bare = { ...f.wearing };
      delete bare.offhand;
      f.dress(bare);
      if (geo) {
        on.shield = new THREE.Mesh(geo, modelMat());
        on.shield.position.set(0, 1.2, f.cape ? -0.27 : -0.17);
        on.shield.rotation.set(0, -Math.PI / 2, 0);
        on.shield.castShadow = true;
        f.g.add(on.shield);
      } else on.shield = new THREE.Group();
    }
    return on;
  }

  return {
    /** The word on what someone is doing: {skill, tool, x, y}, or null when they stop. */
    tell(id, info) {
      const e = entry(id);
      if (same(e.info, info)) return;
      e.info = info ? { skill: info.skill, tool: info.tool, x: info.x, y: info.y } : null;
    },
    /** An attempt of theirs has paid off. */
    paid(id) { const e = all.get(id); if (e?.on && e.st) paid(e.st); },
    /** What they were last told to be doing. */
    info: (id) => all.get(id)?.info ?? null,
    /**
     * Once a frame, after the figure has been walked into place. `tile` is where they stand, `still` that they are
     * not walking, `busy` that fighting or the like has their hands. True if the figure is now posed at work.
     */
    update(id, f, { now, dt, tile, still, busy, calm }) {
      const e = all.get(id);
      if (!e) return false;
      if (e.f !== f) { release(e); e.f = f; }
      const info = e.info ?? (now < e.linger ? e.lingerInfo : null);
      const near = info && Math.max(Math.abs(info.x - tile.x), Math.abs(info.y - tile.y)) <= 1;
      if (!info || !near || !still || busy) {
        release(e);
        if (!still || busy) e.linger = 0;
        return false;
      }
      if (!e.on || !same(e.on.info, info)) {
        release(e);
        e.on = take(e, f, info);
        e.on.aim = aim(info, tile);
        e.st = newWork(info.skill);
        e.w = 0;
      }
      if (e.info) { e.seen = e.on.info; e.seenAt = now; } // not while only finishing a blow: that one is spent
      const hit = stepWork(e.st, Math.min(dt, 0.05)), a = e.on.aim;
      e.w = Math.min(1, e.w + dt * 4);
      const w = e.w * e.w * (3 - 2 * e.w);
      if (f.base) { f.base.x += (a.x - f.base.x) * w; f.base.z += (a.z - f.base.z) * w; }
      f.g.rotation.y = a.rot;
      const [L, R] = f.arms, ease = w < 1 && L.sh.quaternion.slerp;
      if (ease) { qL ??= new THREE.Quaternion(); qR ??= new THREE.Quaternion(); qL.copy(L.sh.quaternion); qR.copy(R.sh.quaternion); }
      poseWork(f, e.st, e.on.mesh, a.at, a.rot, calm);
      if (ease) { L.sh.quaternion.slerp(qL, 1 - w); R.sh.quaternion.slerp(qR, 1 - w); }
      if (e.on.line) layLine(f, e.on.mesh, e.on.line);
      if (hit) strike(e, a, info);
      return true;
    },
    /** How far round its swing their work is, or null. */
    state: (id) => (all.get(id)?.on ? all.get(id).st : null),
    /** True while their figure is posed at work. */
    working: (id) => !!all.get(id)?.on,
    /**
     * The thing at x, y is used up. If somebody was working it, the seconds until their blow lands (they are held
     * at it until then); null if nobody was.
     */
    spent(x, y, now) {
      let wait = null;
      for (const e of all.values()) {
        const at = e.seen;
        if (!at || at.x !== x || at.y !== y || now - e.seenAt > 1500) continue;
        const due = e.on && e.st && (at.skill === 'woodcutting' || at.skill === 'mining' || at.skill === 'crafting' || at.skill === 'draughtcraft') ? Math.min(0.8, untilStrike(e.st)) : 0;
        e.linger = now + (due + 0.14) * 1000;
        e.lingerInfo = at;
        e.seen = null;
        wait = Math.max(wait ?? 0, due);
      }
      return wait;
    },
    /** Back from a hidden tab: every swing is taken up afresh, and nothing is held over from before. */
    restart() { for (const e of all.values()) { e.linger = 0; e.seen = null; if (e.on) { e.st = newWork(e.st.skill); e.w = 0; } } },
    /** Puts a figure back as it was, before it is dressed afresh or thrown away. */
    reset(f) { for (const e of all.values()) if (e.f === f) release(e); },
    drop(id) { const e = all.get(id); if (e) { release(e); all.delete(id); } },
    clear() { for (const e of all.values()) release(e); all.clear(); },
  };
}
