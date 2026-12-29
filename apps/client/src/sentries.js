/* The border sentries on screen: one at each post within sight, and one who steps out wherever the server says
   somebody has just been turned back, since a border is crossed off the road too. */
import { borderAreas, sentryPosts } from './sentry-posts.js';

const SIGHT = 30, STEPPED_OUT_MS = 6000;
const LOOK = { outfit: 'captain', tunic: 0x2b2624, hair: 0x241a14, legs: 0x1c1a18, skin: 0xc98d6c, beard: 0x241a14, mailSleeve: 1, helm: 1, tabard: 0x4a1612 };

export function makeSentries({ THREE, world, figure, equip, scene, ground }) {
  const areas = borderAreas(world).map((box) => ({ box, posts: null }));
  const shown = new Map(); // key -> { x, y, fig, g }
  let stepped = null, near = [], checked = null;

  const pole = new THREE.CylinderGeometry(0.035, 0.045, 2.6, 6).translate(0, 1.3, 0);
  const cloth = new THREE.PlaneGeometry(0.55, 0.8).translate(0.3, 2.1, 0);
  const wood = new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 0.9 });
  const red = new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: 0.95, side: THREE.DoubleSide });

  function put(key, post, banner) {
    const fig = figure(LOOK);
    equip(fig);
    const g = new THREE.Group();
    g.position.set(post.x + 0.5, ground(post.x, post.y), post.y + 0.5);
    g.rotation.y = Math.atan2(post.dx, post.dy);
    g.add(fig.g);
    if (banner) {
      const flag = new THREE.Group();
      flag.add(new THREE.Mesh(pole, wood), new THREE.Mesh(cloth, red));
      flag.position.set(-0.5, 0, -0.15);
      for (const m of flag.children) m.castShadow = true;
      g.add(flag);
    }
    scene.add(g);
    shown.set(key, { x: post.x, y: post.y, fig, g });
  }
  function drop(key) {
    const s = shown.get(key);
    scene.remove(s.g);
    s.fig.release();
    shown.delete(key);
  }

  return {
    /** Somebody was turned back from (x, y): a sentry stands there for a moment, facing them. */
    halt(x, y, from, now) {
      if (shown.has('stepped')) drop('stepped');
      stepped = null;
      if (near.some((p) => Math.hypot(p.x - x, p.y - y) <= 3)) return; // one is already in view beside them
      stepped = now + STEPPED_OUT_MS;
      put('stepped', { x, y, dx: Math.sign(from.x - x), dy: Math.sign(from.y - y) }, false);
    },
    update(me, now) {
      const at = `${me.x},${me.y}`;
      if (at !== checked) {
        checked = at;
        near = [];
        for (const a of areas) {
          const [x0, y0, x1, y1] = a.box;
          if (me.x < x0 - SIGHT || me.x > x1 + SIGHT || me.y < y0 - SIGHT || me.y > y1 + SIGHT) continue;
          a.posts ??= sentryPosts(world, [a.box]);
          for (const p of a.posts) if (Math.max(Math.abs(p.x - me.x), Math.abs(p.y - me.y)) <= SIGHT) near.push(p);
        }
        const keep = new Set(near.map((p) => `${p.x},${p.y}`));
        for (const key of shown.keys()) if (key !== 'stepped' && !keep.has(key)) drop(key);
        for (const p of near) if (!shown.has(`${p.x},${p.y}`)) put(`${p.x},${p.y}`, p, true);
      }
      if (stepped !== null && now > stepped) { stepped = null; if (shown.has('stepped')) drop('stepped'); }
      for (const s of shown.values()) {
        s.fig.head.rotation.y = Math.sin(now / 2300 + s.x) * 0.3;
        s.fig.torso.scale.y = 1 + Math.sin(now / 650 + s.y) * 0.012;
      }
    },
    /** Where a sentry is standing, for their names. */
    list: () => [...shown.values()],
  };
}
