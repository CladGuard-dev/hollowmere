/**
 * The Drowned Vault on screen: the tomb as it is laid this time, the water standing in every hall, what lies
 * about, and the counters worn below. The server decides everything; this only shows what it says and asks.
 */
import { VAULT_BREATH_S, VAULT_FINDS, VAULT_LOAD, VAULT_SECONDS, waterDepth, wading } from '@hollowmere/shared';
import { DROWNED_COLS, DROWNED_H, DROWNED_HALL, DROWNED_ROWS, DROWNED_W, hallAt, planDrowned, rowOf, stairAt, tombX, DROWNED } from '@hollowmere/world';
import { createVaultArt } from './vault-art.js';

const CSS = `
body.vlt #orbs,body.vlt #track,body.vlt #dwbadge,body.vlt #exposure,body.vlt #wardbadge,body.vlt #emoteslots,body.vlt #emotebtn,body.vlt #side{display:none!important}
body.vlt #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.vlt #mini,body.vlt #compass,body.vlt #chat{z-index:3}
#vlt-top,#vlt-bar,#vlt-quit,#vlt-gauge{display:none;position:absolute;z-index:4}
body.vlt #vlt-top,body.vlt #vlt-quit,body.vlt #vlt-gauge{display:block}
body.vlt #vlt-bar{display:flex}
#vlt-top{left:8px;top:8px;min-width:188px;max-width:calc(100% - 128px);box-sizing:border-box;padding:7px 10px 8px;border-radius:10px;pointer-events:none}
#vlt-top b{display:block;font:700 16px/1.25 Cinzel,serif;color:#8ff0cc;font-variant-numeric:tabular-nums}
#vlt-top b.late{color:#ff7a5c}
#vlt-top div{font-weight:800;font-variant-numeric:tabular-nums}
#vlt-top .sub{font-weight:700;font-size:12.5px;color:#c8bda4}
#vlt-top .warn{margin-top:3px;color:#ff7a5c;font-size:12.5px;letter-spacing:.04em}
#vlt-gauge{left:10px;top:112px;width:30px;height:150px;border-radius:8px;border:2px solid #7a5a32;box-shadow:0 0 0 2px #000;background:#0d0b09;overflow:hidden;pointer-events:none}
#vlt-gauge i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#5fd8b4,#0d4a44 40%,#062622);transition:height .6s linear}
#vlt-gauge i::before{content:"";position:absolute;left:0;right:0;top:-1px;height:3px;background:#d8fff0}
#vlt-gauge u{position:absolute;left:0;right:0;border-top:1px dashed #eadfc877}
#vlt-gauge em{position:absolute;left:0;right:0;top:3px;text-align:center;font:800 9px/1 Manrope,system-ui,sans-serif;color:#eadfc8}
#vlt-bar{right:6px;bottom:10px;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100% - 12px)}
#vlt-bar button{min-width:92px;min-height:48px}
#vlt-quit{right:8px;top:128px;min-height:34px;padding:3px 10px;font-size:12px}
/* the flood at the edges of sight: it climbs the screen as it climbs you */
#vlt-flood{position:absolute;left:0;right:0;bottom:0;height:0;pointer-events:none;z-index:2;transition:height .6s linear,opacity .6s;background:linear-gradient(#5fd8b400,#1a6a5c38 26px,#06302ab0);border-top:2px solid #9ff0d455}
#vlt-dark{position:absolute;inset:0;pointer-events:none;z-index:1;display:none;background:radial-gradient(circle at 50% 50%,#0000 34%,#020807b8 74%,#010403ee)}
body.vlt #vlt-dark{display:block}
#vlt-note{position:absolute;left:0;right:0;top:27%;z-index:3;padding:8px 12px;text-align:center;pointer-events:none;display:none;background:linear-gradient(90deg,#0000,#04201cee 16%,#04201cee 84%,#0000);font:700 17px/1.3 Cinzel,serif;color:#bff5e2;text-shadow:0 2px 3px #000}
`;

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const WORDS = { dry: 'Dry footing', ankle: 'Ankle deep', knee: 'Knee deep: no running', waist: 'Waist deep: wading', chest: 'Chest deep: barely moving', under: 'OVER YOUR HEAD' };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export function createVaultUI({ THREE, scene, net, view, groundY, me, width, block, walkTo, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'vlt-css').textContent = CSS;
  const art = createVaultArt(THREE);
  make(view, 'div', 'vlt-dark');
  const flood = make(view, 'div', 'vlt-flood');
  const top = make(view, 'div', 'vlt-top', 'cru-wood');
  const gauge = make(view, 'div', 'vlt-gauge');
  const bar = make(view, 'div', 'vlt-bar');
  const note = make(view, 'div', 'vlt-note');
  const quit = make(view, 'button', 'vlt-quit', 'cru-btn red');
  quit.textContent = 'Give up';
  const sure = make(document.body, 'div', 'vlt-sure', 'cru-veil');
  sure.innerHTML = `<div class="cru-card cru-wood" role="alertdialog" aria-modal="true"><h2>Give up the descent?</h2>
    <p>You are hauled out with your own things. Everything you found stays below.</p>
    <div class="cru-btns"><button class="cru-btn" data-no>Stay down</button><button class="cru-btn red" data-yes>Give up</button></div></div>`;
  quit.onclick = () => sure.classList.add('open');
  sure.querySelector('[data-no]').onclick = () => sure.classList.remove('open');
  sure.querySelector('[data-yes]').onclick = () => { sure.classList.remove('open'); net.vault('flee'); };

  let state = null, map = null, barKey = '', noteUntil = 0, was = '';
  const stage = new THREE.Group();
  scene.add(stage);
  const finds = new Map();
  let wheel = null, water = [], spin = 0, shown = 0;

  /* ----- the water: one sheet for each hall and doorway, all sharing one rippled skin ----- */
  const skin = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#1d6a5c';
    x.fillRect(0, 0, 128, 128);
    x.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const px = (i * 47) % 128, py = (i * 83) % 128, r = 5 + ((i * 29) % 14);
      x.strokeStyle = i % 3 ? '#0f453c' : '#7fdcc0';
      x.lineWidth = i % 3 ? 4 : 1.4;
      for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) { x.beginPath(); x.arc(px + dx, py + dy, r, 0.3, 2.3); x.stroke(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const waterMat = new THREE.MeshBasicMaterial({ map: skin, transparent: true, opacity: 0.5, depthWrite: false });
  function sheet(x0, z0, w, h, row) {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / 4, (z0 + uv.getY(i) * h) / 4);
    const m = new THREE.Mesh(geo, waterMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x0 + w / 2, 0, z0 + h / 2);
    m.raycast = () => {};
    m.renderOrder = 3;
    m.visible = false;
    stage.add(m);
    water.push({ m, row });
  }

  function clear() {
    for (const c of [...stage.children]) stage.remove(c);
    finds.clear();
    water = [];
    wheel = null;
    if (map) block(map.shut, false);
    map = null;
  }
  /** Raises the tomb the server has laid: walls, fallen doorways, wheel and water. */
  function build(p) {
    clear();
    map = p;
    const tomb = p.tomb, x0 = tombX(tomb), plan = planDrowned();
    const shut = new Set(p.shut);
    const wall = (x, y) => plan.tiles[(y - DROWNED.y0) * DROWNED.w + (x - DROWNED.x0)] === 5;
    const stones = [];
    for (let y = DROWNED.y0; y < DROWNED.y0 + DROWNED_H; y++) for (let x = x0; x < x0 + DROWNED_W; x++)
      if (wall(x, y)) stones.push([x, y, (x - x0) % (DROWNED_HALL + 1) === 0 && (y - DROWNED.y0) % (DROWNED_HALL + 1) === 0]);
    stage.add(art.walls(stones));
    for (let i = 0; i < p.shut.length; i += 3) stage.add(art.rubble(p.shut.slice(i, i + 3).map((t) => [t % width, Math.floor(t / width)]), p.shut[i]));
    block(p.shut, true);
    for (let row = 0; row < DROWNED_ROWS; row++) for (let col = 0; col < DROWNED_COLS; col++) {
      const h = hallAt(tomb, col, row);
      sheet(h.x, h.y, DROWNED_HALL, DROWNED_HALL, row);
      // the open doorways carry the water of the hall to their south or west
      const east = h.x + DROWNED_HALL, north = h.y - 1;
      if (col + 1 < DROWNED_COLS && !shut.has((h.y + 3) * width + east)) sheet(east, h.y + 2, 1, 3, row);
      if (row + 1 < DROWNED_ROWS && !shut.has(north * width + h.x + 3)) sheet(h.x + 2, north, 3, 1, row);
    }
    const w = p.wheel;
    wheel = art.wheel();
    wheel.position.set((w % width) + 0.5, 0, Math.floor(w / width) + 0.5);
    stage.add(wheel);
  }
  function place(p) {
    const want = new Set(p.finds.map(([n]) => n));
    for (const [n, f] of finds) if (!want.has(n)) stage.remove(f.g), finds.delete(n);
    for (const [n, tile, k] of p.finds) {
      if (finds.has(n)) continue;
      const g = art.find(k), x = (tile % width) + 0.5, z = Math.floor(tile / width) + 0.5;
      g.position.set(x, 0, z);
      // a mote over each, so that it can be picked out through the water
      const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: VAULT_FINDS[k].marks >= 9 ? 0xffd36a : 0xbff5e2, transparent: true, opacity: 0.95, depthTest: false }));
      mote.position.y = 0.8;
      mote.renderOrder = 5;
      mote.raycast = () => {};
      g.add(mote);
      stage.add(g);
      finds.set(n, { g, tile, k, mote });
    }
  }

  function say(text, ms = 3500) {
    note.textContent = text;
    note.style.display = 'block';
    noteUntil = performance.now() + ms;
  }
  function draw() {
    const s = state, p = me(), row = rowOf(p.y), depth = waterDepth(s.level, row), how = wading(depth);
    const late = s.secs <= 60;
    top.innerHTML = `<b class="${late ? 'late' : ''}">${s.held ? `SLUICE HOLDS ${s.held}s` : `ROOF IN ${clock(s.secs)}`}</b>
      <div>Haul: ${s.marks} Salt Marks</div><div class="sub">Weight ${s.load}/${VAULT_LOAD.max}${s.load > VAULT_LOAD.slow ? ' • dragging you' : s.load > VAULT_LOAD.noRun ? ' • too heavy to run' : ''}</div>
      <div class="sub">${WORDS[how]}</div>
      ${how === 'under' ? `<div class="warn">AIR ${Math.ceil(s.breath)}s</div>` : ''}`;
    const tall = 2.4;
    gauge.innerHTML = `<i style="height:${Math.min(100, (depth / tall) * 100)}%"></i><u style="bottom:${(1 / tall) * 100}%"></u><u style="bottom:${(1.7 / tall) * 100}%"></u><em>TIDE</em>`;
    flood.style.height = `${Math.min(100, (depth / tall) * 62)}%`;
    if (how !== was) {
      const rank = ['dry', 'ankle', 'knee', 'waist', 'chest', 'under'];
      if (was && rank.indexOf(how) > rank.indexOf(was) && how !== 'ankle') say(how === 'under' ? `The water is over your head. ${VAULT_BREATH_S} seconds of air!` : how === 'chest' ? 'Chest deep. Get out!' : how === 'waist' ? 'Waist deep. Every step drags.' : 'Knee deep. You cannot run.');
      was = how;
    }
    const stair = stairAt(map.tomb), wx = map.wheel % width, wy = Math.floor(map.wheel / width);
    const atStair = cheb(p.x, p.y, stair.x, stair.y) <= 1, atWheel = !s.wheelTurned && cheb(p.x, p.y, wx, wy) <= 1;
    const key = `${atStair}|${atWheel}|${s.haul.join()}`;
    if (key === barKey) return;
    barKey = key;
    bar.innerHTML = `${s.haul.length ? '<button class="cru-btn" data-act="drop">Cut loose</button>' : ''}
      ${atWheel ? '<button class="cru-btn on" data-act="wheel">Turn wheel</button>' : ''}
      <button class="cru-btn ${atStair ? 'on' : ''}" data-act="up">${atStair ? 'Climb out' : 'To the stair'}</button>`;
  }
  // one listener for the whole bar: its buttons are redrawn often, and a press must not fall between two
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || !map) return;
    e.preventDefault();
    const act = b.dataset.act;
    if (act !== 'up') return net.vault(act);
    const s = stairAt(map.tomb), p = me();
    if (cheb(p.x, p.y, s.x, s.y) <= 1) net.vault('climb');
    else walkTo(s.x, s.y - 1);
  });

  function leave() {
    if (!state && !map) return;
    state = null;
    barKey = was = '';
    document.body.classList.remove('vlt');
    sure.classList.remove('open');
    note.style.display = 'none';
    flood.style.height = '0';
    clear();
    onLeave();
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    get map() { return map; },
    /** True if the packet was the Vault's alone. */
    packet(p) {
      if (p.t === 'vlt') {
        if (!p.on) return leave(), true;
        const first = !state;
        state = p;
        if (first) {
          document.body.classList.add('vlt');
          shown = p.level;
          onEnter();
          say('Grab what you can. Be back up the stair before the water meets the roof.', 6000);
        }
        if (map) draw();
        return true;
      }
      if (p.t === 'vltmap') {
        if (!map || map.tomb !== p.tomb || map.shut.join() !== p.shut.join()) build(p);
        map.finds = p.finds;
        map.wheelTurned = p.wheelTurned;
        place(p);
        if (state) draw();
        return true;
      }
      return false;
    },
    /** Builds the Vault's standing things (object type 'vault') into the group `g`. */
    thing(o, g) {
      if (o.k === 'stair') art.stair(g);
      else if (o.k === 'mouth') art.mouth(g);
    },
    /** A press on a tile while below. True if something of ours was there. */
    tap(tile) {
      if (!map) return false;
      for (const [n, f] of finds) if (f.tile === tile) return net.vault('loot', { n }), true;
      if (tile === map.wheel) return net.vault('wheel'), true;
      return false;
    },
    /** Each frame. */
    frame(dt) {
      if (noteUntil && performance.now() > noteUntil) note.style.display = 'none', (noteUntil = 0);
      if (!state || !map) return;
      const t = performance.now() / 1000;
      shown += (state.level - shown) * Math.min(1, dt / 500);
      for (const w of water) {
        const d = waterDepth(shown, w.row);
        w.m.visible = d > 0.02;
        // drawn no higher than the walls, so that the tomb can still be read from above
        w.m.position.y = 0.04 + Math.min(d * 0.66, 1.02) + Math.sin(t * 1.7 + w.m.position.x) * 0.018;
      }
      skin.offset.set((t * 0.021) % 1, (t * 0.033) % 1);
      waterMat.opacity = 0.46 + Math.sin(t * 2.3) * 0.04;
      for (const f of finds.values()) f.mote.position.y = 0.95 + Math.sin(t * 3 + f.tile) * 0.1, (f.mote.rotation.y = t * 2);
      if (wheel && map.wheelTurned && spin < 6) spin += dt / 400, (wheel.userData.turn.rotation.z = spin);
      for (const c of stage.children) if (c === wheel) c.position.y = groundY(c.position.x - 0.5, c.position.z - 0.5);
    },
    reset() {
      leave();
    },
  };
}
