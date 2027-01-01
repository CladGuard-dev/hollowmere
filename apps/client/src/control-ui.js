/**
 * Deepwild control on screen: each site's ring and standard, the panel while you stand in one, and the
 * supply wagon with its mark on the minimap. The server decides everything; this shows it and asks.
 */
import { CONTROL_RADIUS, CONTROL_SITES } from '@hollowmere/shared';
import { makeTransit } from './models/transit.js';

const NAMES = { mine: 'Abandoned Mine', forge: 'Blood-Iron Forge', shrine: 'Runestone Shrine' };
const BONUS = { mining: 'Mining', woodcutting: 'Woodcutting', fishing: 'Fishing' };
const ITEMS = { marrowstone: 'marrowstone', ember_pitch: 'ember pitch', herb_wightsbane: 'wightsbane' };
const NONE = '#8a8076', OURS = '#5fbf6a', THEIRS = '#d0452e', WAGON = '#f0b441';
/* the cloth is duller than the marks: weathered, not painted */
const CLOTH = { [NONE]: '#4a443e', [OURS]: '#24472b', [THEIRS]: '#5a1a12' };

const CSS = `
#ctl-panel,#ctl-wagon{position:absolute;z-index:4;display:none;box-sizing:border-box}
#ctl-panel{left:8px;top:234px;width:188px;padding:5px 8px 7px;border-radius:10px}
@media (orientation:landscape){#ctl-panel{top:128px}}
#ctl-panel b{display:block;font:700 13px/1.25 Cinzel,serif;color:#f0cf8e}
#ctl-panel .sub{font:700 11px/1.35 Manrope,system-ui,sans-serif}
#ctl-panel .cru-meter{position:relative;height:16px;margin-top:4px;border-radius:5px;border:1px solid #000;background:#140c08;overflow:hidden}
#ctl-panel .cru-meter i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#c8902e,#6a4210)}
#ctl-panel .cru-meter em{position:relative;display:block;text-align:center;font:800 11px/16px Manrope,system-ui,sans-serif;font-style:normal;text-shadow:0 1px 2px #000}
#ctl-panel button{width:100%;min-height:44px;margin-top:6px;font-size:12px}
#ctl-wagon{left:8px;top:6px;max-width:calc(100% - 16px);white-space:nowrap;padding:4px 10px;border-radius:8px;border:1px solid #8a6a3a;background:#160f0aee;box-shadow:0 2px 6px #0009;font:800 12px/1.3 Manrope,system-ui,sans-serif;color:#ffd48a;pointer-events:none}
#ctl-wagon i{display:inline-block;font-style:normal;margin-right:6px}
`;

export function createControlUI({ THREE, scene, net, view, esc, std, glow, halo, beast, groundY, me, sound }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'ctl-css').textContent = CSS;
  const panel = make(view, 'div', 'ctl-panel', 'cru-wood'), chip = make(view, 'div', 'ctl-wagon');
  let sites = [], wagon = null, panelKey = '', chipKey = '';
  const marks = new Map();
  const transit = makeTransit({ THREE, std, glow, halo, beast });
  const colour = (s) => (s[8] ? OURS : s[3] ? THEIRS : NONE);

  /** A ring on the ground and a tattered standard in the middle, in the holder's colour. */
  function mark(key, x, y) {
    const g = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: NONE, roughness: 0.9, side: THREE.DoubleSide });
    const line = new THREE.MeshBasicMaterial({ color: NONE, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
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
    /* the ring is laid stone by stone, each to the lie of the ground; its edge is where the server counts you */
    const base = groundY(x, y), r = CONTROL_RADIUS + 0.4;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, side = (v) => Math.max(-r, Math.min(r, v * r * 1.41));
      const px = side(Math.cos(a)), pz = side(Math.sin(a));
      const dash = put(new THREE.PlaneGeometry(0.5, 0.14), line, px, groundY(Math.floor(x + 0.5 + px), Math.floor(y + 0.5 + pz)) - base + 0.08, pz);
      dash.castShadow = false;
      dash.rotation.set(-Math.PI / 2, 0, Math.abs(px) >= r - 0.01 ? Math.PI / 2 : 0);
    }
    g.position.set(x + 0.5, base, y + 0.5);
    g.traverse((o) => (o.raycast = () => {}));
    scene.add(g);
    const made = { g, cloth, line };
    marks.set(key, made);
    return made;
  }

  /** The site whose ring you stand in: the server counts a square, so this does too. */
  const here = () => {
    const p = me();
    return sites.find((s) => Math.max(Math.abs(p.x - s[1]), Math.abs(p.y - s[2])) <= CONTROL_RADIUS);
  };

  function drawPanel() {
    const s = here();
    if (!s) {
      panel.style.display = 'none';
      panelKey = '';
      return;
    }
    const key = JSON.stringify(s);
    panel.style.display = 'block';
    if (key === panelKey) return;
    panelKey = key;
    const [k, , , holder, progress, taker, contested, vault, mine] = s;
    const def = CONTROL_SITES.find((d) => d.key === k);
    const state = contested ? 'Fought over' : progress ? `${esc(taker)} is taking it` : holder ? (mine ? 'Your side holds it' : `Held by ${esc(holder)}`) : 'Nobody holds it';
    panel.innerHTML = `<b>${NAMES[k]}</b><div class="sub" style="color:${contested ? '#ff9a7a' : mine ? '#a8e6a0' : '#e8dcc8'}">${state}</div>
      ${progress ? `<div class="cru-meter"><i style="width:${progress}%"></i><em>${progress}%</em></div>` : ''}
      <div class="sub">+10% ${BONUS[def.skill]} XP to holders</div><div class="sub">Vault ${vault}/${def.cap} ${ITEMS[def.item]}</div>
      ${mine && vault && !contested ? '<button class="cru-btn on">Empty the vault</button>' : ''}`;
  }
  panel.addEventListener('pointerdown', (e) => {
    const s = here();
    if (!e.target.closest('button') || !s) return;
    e.preventDefault();
    net.claim(s[0]);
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
    frame(yaw) {
      const p = me();
      for (const s of sites) {
        const [key, x, y] = s, far = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
        let m = marks.get(key);
        if (!m && far > 60) continue;
        m ??= mark(key, x, y);
        m.g.visible = far <= 60;
        const c = colour(s);
        if (m.c !== c) (m.c = c), m.cloth.color.set(CLOTH[c]).convertSRGBToLinear(), m.line.color.set(c);
      }
      if (!sites.length) for (const m of marks.values()) m.g.visible = false;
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
    },
  };
}
