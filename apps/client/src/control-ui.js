/**
 * Deepwild control on screen: each site's ring and standard, the panel while you stand in one, and the
 * supply wagon with its mark on the minimap. The server decides everything; this shows it and asks.
 */
import { CONTROL_RADIUS, CONTROL_SITES } from '@hollowmere/shared';
import { createControlArt, RING } from './control-art.js';
import { makeTransit } from './models/transit.js';

const NAMES = { mine: 'Abandoned Mine', forge: 'Blood-Iron Forge', shrine: 'Runestone Shrine' };
const BONUS = { mining: 'Mining', woodcutting: 'Woodcutting', fishing: 'Fishing' };
const ITEMS = { marrowstone: 'marrowstone', ember_pitch: 'ember pitch', herb_wightsbane: 'wightsbane' };
const WAGON = '#f0b441';
/* the cloth is duller than the marks: weathered, not painted */
const CLOTH = { none: '#4a443e', taking: '#6a4a14', fight: '#6a2a10', ours: '#24472b', theirs: '#5a1a12' };

/** What is happening at a site, from what the server says of it. */
const stateOf = (s) => (s[6] ? 'fight' : s[4] ? 'taking' : s[3] ? (s[8] ? 'ours' : 'theirs') : 'none');

const CSS = `
#ctl-panel,#ctl-wagon{position:absolute;z-index:4;display:none;box-sizing:border-box}
#ctl-panel{left:8px;top:234px;width:180px;padding:1px 8px 3px;border-radius:8px;border:1px solid #8a6a3a;background:#160f0ae6;box-shadow:0 2px 6px #0009}
@media (orientation:landscape){#ctl-panel{top:206px}}
#ctl-panel .bar{display:block;width:100%;min-height:34px;padding:0;border:0;background:none;text-align:left;cursor:pointer}
#ctl-panel b{display:block;font:700 12px/1.3 Cinzel,serif;color:#f0cf8e;white-space:nowrap}
#ctl-panel .sub{display:block;font:700 11px/1.35 Manrope,system-ui,sans-serif;color:#e8dcc8}
#ctl-panel .line{position:relative;display:block;height:4px;margin-top:2px;border-radius:2px;background:#000a;overflow:hidden}
#ctl-panel .line i{position:absolute;left:0;top:0;bottom:0}
#ctl-panel .more{border-top:1px solid #0008;margin-top:4px;padding-top:3px}
#ctl-panel .cru-btn{width:100%;min-height:40px;margin-top:5px;font-size:12px}
#ctl-wagon{left:8px;top:6px;max-width:calc(100% - 16px);white-space:nowrap;padding:4px 10px;border-radius:8px;border:1px solid #8a6a3a;background:#160f0aee;box-shadow:0 2px 6px #0009;font:800 12px/1.3 Manrope,system-ui,sans-serif;color:#ffd48a;pointer-events:none}
#ctl-wagon i{display:inline-block;font-style:normal;margin-right:6px}
`;

export function createControlUI({ THREE, scene, net, view, esc, std, glow, halo, cut, fire, animate, beast, groundY, me, sound }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'ctl-css').textContent = CSS;
  const panel = make(view, 'div', 'ctl-panel'), chip = make(view, 'div', 'ctl-wagon');
  let sites = [], wagon = null, panelKey = '', chipKey = '', open = false;
  const marks = new Map();
  const transit = makeTransit({ THREE, std, glow, halo, beast });
  const art = createControlArt({ THREE, std, cut, halo, fire, groundY });
  const colour = (s) => RING[stateOf(s)];

  /** A site as it stands in the world: its landmark, its ring and a tattered standard in the middle. */
  function mark(key, x, y) {
    const made = art.build(key, x, y), g = made.g;
    const cloth = new THREE.MeshStandardMaterial({ color: CLOTH.none, roughness: 0.9, side: THREE.DoubleSide });
    const wood = std(0x2b1c10, 0.95), stone = std(0x34322f, 0.97);
    const put = (geo, mat, px, py, pz) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    put(new THREE.CylinderGeometry(0.06, 0.08, 3, 6), wood, 0, 1.5, 0);
    put(new THREE.BoxGeometry(0.9, 0.06, 0.06), wood, 0, 2.86, 0);
    /* torn into two tails */
    const torn = new THREE.Shape();
    [[-0.36, 0], [0.36, 0], [0.36, -1.1], [0.16, -0.82], [0.02, -1.0], [-0.14, -0.74], [-0.36, -0.98]].forEach(([px, py], i) => torn[i ? 'lineTo' : 'moveTo'](px, py));
    put(new THREE.ShapeGeometry(torn), cloth, 0, 2.83, 0.05);
    for (let i = 0; i < 6; i++) put(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0), stone, Math.cos(i * 1.05) * 0.42, 0.1, Math.sin(i * 1.05) * 0.42);
    g.traverse((o) => (o.raycast = () => {}));
    scene.add(g);
    for (const f of made.fires) scene.add(f), animate(f, true);
    made.cloth = cloth;
    marks.set(key, made);
    return made;
  }

  /** The site whose ring you stand in: the server counts a square, so this does too. */
  const here = () => {
    const p = me();
    return sites.find((s) => Math.max(Math.abs(p.x - s[1]), Math.abs(p.y - s[2])) <= CONTROL_RADIUS);
  };

  /* one slim line over the fight; the bonus and the vault open under it on a tap */
  function drawPanel() {
    const s = here();
    if (!s) {
      panel.style.display = 'none';
      panelKey = '';
      open = false;
      return;
    }
    const key = JSON.stringify(s) + open;
    panel.style.display = 'block';
    if (key === panelKey) return;
    panelKey = key;
    const [k, , , holder, progress, taker, contested, vault, mine] = s;
    const def = CONTROL_SITES.find((d) => d.key === k);
    const state = contested ? 'Fought over' : progress ? `${mine ? 'Draining' : `${esc(taker)} taking`} ${progress}%` : holder ? (mine ? 'Yours' : `Held by ${esc(holder)}`) : 'Unheld';
    const tone = contested ? '#ff9a7a' : colour(s);
    panel.innerHTML = `<button class="bar" aria-expanded="${open}"><b>${NAMES[k]}</b><span class="sub" style="color:${tone}">${state}${mine && vault && !open ? ` • vault ${vault}` : ''} ${open ? '▴' : '▾'}</span>
      ${progress ? `<span class="line"><i style="width:${progress}%;background:${RING.taking}"></i></span>` : ''}</button>
      ${open ? `<div class="more"><span class="sub">+10% ${BONUS[def.skill]} XP to holders</span><span class="sub">Vault ${vault}/${def.cap} ${ITEMS[def.item]}</span>
      ${mine && vault && !contested ? '<button class="cru-btn on take">Empty the vault</button>' : ''}</div>` : ''}`;
  }
  panel.addEventListener('pointerdown', (e) => {
    const s = here(), b = e.target.closest('button');
    if (!b || !s) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.classList.contains('take')) return net.claim(s[0]);
    open = !open;
    drawPanel();
  });

  const bearing = (dx, dy) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  function drawChip(turn) {
    if (!wagon) {
      chip.style.display = 'none';
      chipKey = '';
      return;
    }
    const p = me(), dx = wagon[0] - p.x, dy = wagon[1] - p.y, paces = Math.max(Math.abs(dx), Math.abs(dy));
    /* the arrow turns with the camera, so that it points where you would walk */
    const angle = Math.round(((Math.atan2(dy, dx) + turn) * 180) / Math.PI);
    const key = `${angle},${paces},${wagon[2]},${bearing(dx, dy)}`;
    chip.style.display = 'block';
    if (key === chipKey) return;
    chipKey = key;
    chip.innerHTML = `<i style="transform:rotate(${angle}deg)">➤</i>Supply wagon ${paces > 2 ? `${bearing(dx, dy)}, ${paces} paces` : 'here'}${wagon[2] < 100 ? ` • ${wagon[2]}%` : ''}`;
  }

  return {
    get state() { return { sites, wagon }; },
    /** The wagon's figure, for the creature the server puts on the road. */
    model() {
      const g = new THREE.Group(), body = new THREE.Group(), wheels = [];
      transit.wagon(body, wheels);
      g.add(body);
      return { g, high: 2.6 };
    },
    frame(yaw, now = performance.now()) {
      const p = me();
      for (const s of sites) {
        const [key, x, y] = s, far = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
        let m = marks.get(key);
        if (!m && far > 70) continue;
        m ??= mark(key, x, y);
        m.g.visible = far <= 70;
        for (const f of m.fires) (f.visible = m.g.visible), animate(f, m.g.visible);
        if (!m.g.visible) continue;
        const state = stateOf(s);
        if (m.state !== state) (m.state = state), m.cloth.color.set(CLOTH[state]).convertSRGBToLinear();
        m.band.set(state, s[4], now);
        m.frame(now);
      }
      if (!sites.length) for (const m of marks.values()) (m.g.visible = false), m.fires.forEach((f) => ((f.visible = false), animate(f, false)));
      drawPanel();
      drawChip(yaw);
    },
    /** Drawn inside the minimap, whose space is the map's own squares. Far things sit on its rim. */
    mini(g) {
      const p = me();
      const dot = (x, y, fill, size) => {
        const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), k = d > 17 ? 17 / d : 1;
        g.fillStyle = '#000';
        g.beginPath();
        g.arc(p.x + 0.5 + dx * k, p.y + 0.5 + dy * k, size + 0.6, 0, 7);
        g.fill();
        g.fillStyle = fill;
        g.beginPath();
        g.arc(p.x + 0.5 + dx * k, p.y + 0.5 + dy * k, size, 0, 7);
        g.fill();
      };
      for (const s of sites) if (Math.hypot(s[1] - p.x, s[2] - p.y) < 90) dot(s[1], s[2], colour(s), 1.6);
      if (wagon) dot(wagon[0], wagon[1], WAGON, 2.4);
    },
    /** True if the packet was this feature's alone. */
    packet(p) {
      if (p.t !== 'ctl') return false;
      if (p.wagon && !wagon) sound();
      sites = p.sites;
      wagon = p.wagon ?? null;
      return true;
    },
    reset() {
      sites = [];
      wagon = null;
      panel.style.display = chip.style.display = 'none';
      panelKey = chipKey = '';
      open = false;
      for (const m of marks.values()) (m.g.visible = false), m.fires.forEach((f) => ((f.visible = false), animate(f, false)));
    },
  };
}
