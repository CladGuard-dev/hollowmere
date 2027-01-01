/**
 * The Bastion on screen: the yard (walls, rocks, the Wyrdstone Core), the barricade across the gate, what is
 * worn through the defence and the page that closes it. The warband is drawn by warband-ui.js. The server
 * decides everything; this only shows what it says and asks.
 */
import { BASTION_CORE_HP, BASTION_HP, BASTION_NPC, BUILDABLES } from '@hollowmere/shared';
import { BASTION, planBastion } from '@hollowmere/world';
import { showCamp, showResult, veil } from './minigame-ui.js';

const SEAL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#1a1420" stroke="#8a6a3a" stroke-width="2"/><path d="M24 7L34 22L28 40H20L14 22Z" fill="#6a4aa0" stroke="#d9b8ff" stroke-width="1.6"/><path d="M24 7V40M14 22H34" stroke="#d9b8ff" stroke-width="1" opacity=".6"/></svg>')}`;

const CSS = `
#bst-top,#bst-bar{display:none;position:absolute;z-index:4}
body.bastion #bst-top{display:block}body.bastion #bst-bar{display:flex}
body.bastion #orbs,body.bastion #track,body.bastion #dwbadge,body.bastion #exposure,body.bastion #wardbadge,body.bastion #emoteslots,body.bastion #emotebtn,body.bastion #side{display:none!important}
body.bastion #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.bastion #mini,body.bastion #compass,body.bastion #chat{z-index:3}
#bst-top{left:8px;top:8px;width:196px;box-sizing:border-box;padding:6px 8px 8px;border-radius:10px}
#bst-top b{display:block;font:700 15px/1.25 Cinzel,serif;color:#f0cf8e}
#bst-top .sub{font:800 12px/1.3 Manrope,system-ui,sans-serif;font-variant-numeric:tabular-nums}
#bst-top .cru-meter{position:relative;height:16px;margin-top:4px;border-radius:5px;border:1px solid #000;background:#140c08;overflow:hidden}
#bst-top .cru-meter i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#b0382e,#5a120c)}
#bst-top .cru-meter.core i{background:linear-gradient(#8a62c8,#3a2060)}
#bst-top .cru-meter em{position:relative;display:block;text-align:center;font:800 11px/16px Manrope,system-ui,sans-serif;font-style:normal;text-shadow:0 1px 2px #000}
#bst-bar{left:8px;top:150px;flex-direction:column;align-items:flex-start;gap:5px}
#bst-bar button{min-width:96px;min-height:44px;padding:3px 8px;font-size:12px}
#bst-bar button small{display:block;font:800 10.5px Manrope,system-ui,sans-serif;color:#ffe9b0}
#bst-note{position:absolute;left:0;right:0;top:34%;z-index:3;padding:8px 12px;text-align:center;pointer-events:none;display:none;background:linear-gradient(90deg,#0000,#140a06ee 16%,#140a06ee 84%,#0000);font:700 17px/1.3 Cinzel,serif;color:#ffb08a;text-shadow:0 2px 3px #000}
`;

export function createBastionUI({ THREE, scene, net, view, stoneMap, height, light, myId, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  const card = veil('bst-end'), camp = veil('bst-camp');
  make(document.head, 'style', 'bst-css').textContent = CSS;
  const top = make(view, 'div', 'bst-top', 'cru-wood');
  const bar = make(view, 'div', 'bst-bar');
  const note = make(view, 'div', 'bst-note');

  let campState = null;
  let state = null, gear = null, wall = null, floor = null, yard = 0, topKey = '', barKey = '';

  const solid = (c, rough = 0.92, metal = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: rough, metalness: metal });
  const rock = (c) => Object.assign(solid(c, 0.97), { map: stoneMap, flatShading: true });
  const M = { stone: rock('#57534d'), dk: rock('#34322f'), oak: solid('#5e4022', 0.85), iron: solid('#26262a', 0.45, 0.7), burnt: solid('#2c2018', 0.95) };
  const part = (g, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  let cut = null;
  /** Dark rock whose cracks and runes alone give off light. */
  function wyrdstone() {
    if (cut) return cut;
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 384, 128);
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let x = (i * 83) % 384, y = (i * 47) % 128;
      g.strokeStyle = i % 3 ? '#5a2e96' : '#a878e0';
      g.lineWidth = i % 3 ? 1.5 : 2.5;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) g.lineTo((x += ((i * 31 + k * 17) % 23) - 11), (y += 9 + ((i + k) % 3) * 3));
      g.stroke();
    }
    g.strokeStyle = '#c9a0ff';
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const x = 30 + i * 64, y = 46 + (i % 2) * 22;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 28);
      g.moveTo(x, y + (i % 3) * 7);
      g.lineTo(x + (i % 2 ? 11 : -11), y + 12);
      g.lineTo(x, y + 20);
      g.stroke();
    }
    cut = Object.assign(rock('#2b2532'), { emissive: new THREE.Color('#ffffff'), emissiveMap: new THREE.CanvasTexture(c), emissiveIntensity: 0.65 });
    return cut;
  }

  /** What an older siege left behind: a wheel, beams, a thrown arm, or a heap with spears in it. */
  function wreck(g, n) {
    const put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => part(g, geo, mat, x, y, z).rotation.set(rx, ry, rz);
    const rubble = (count) => { for (let i = 0; i < count; i++) put(new THREE.DodecahedronGeometry(0.1 + ((i * 7) % 3) * 0.06, 0), i % 2 ? M.stone : M.dk, Math.cos(i * 2.4) * 0.34, 0.08, Math.sin(i * 2.4) * 0.34, i, i * 2, 0); };
    if (n === 0) {
      put(new THREE.TorusGeometry(0.42, 0.06, 6, 14, 5.2), M.oak, 0, 0.3, 0, -1.15, 0, 0.5);
      for (let i = 0; i < 4; i++) put(Box(0.74, 0.05, 0.06), M.oak, 0, 0.3, 0, -1.15, 0, (i * Math.PI) / 4);
      rubble(3);
    } else if (n === 1) {
      put(Box(1.2, 0.13, 0.14), M.burnt, 0, 0.1, 0.12, 0, 0.5, 0);
      put(Box(0.95, 0.12, 0.12), M.oak, 0.05, 0.28, -0.08, 0, -0.7, 0.28);
      put(Box(0.5, 0.1, 0.1), M.burnt, -0.25, 0.2, -0.28, 0, 1.4, -0.35);
      rubble(4);
    } else if (n === 2) {
      put(Box(0.14, 1.35, 0.14), M.burnt, 0.05, 0.32, 0, 0, 0.4, 1.22);
      put(Box(0.3, 0.2, 0.3), M.iron, -0.58, 0.14, 0, 0.3, 0.4, 0.2);
      put(new THREE.SphereGeometry(0.2, 8, 6), M.dk, 0.3, 0.18, 0.32);
      rubble(3);
    } else {
      rubble(7);
      for (const [x, z, lean] of [[0.1, 0.05, 0.45], [-0.2, -0.1, -0.35]]) {
        put(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 5), M.oak, x, 0.45, z, lean * 0.4, 0, lean);
        put(new THREE.ConeGeometry(0.06, 0.2, 5), M.iron, x - Math.sin(lean) * 0.62, 0.45 + Math.cos(lean) * 0.6, z, lean * 0.4, 0, lean);
      }
      put(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 9), M.iron, -0.05, 0.14, 0.34, 0.5, 0, 0.2);
    }
  }

  function pavingMat(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96 });
  }
  const flameMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#e0520a'), toneMapped: false });

  /** Worn flagstones laid over the whole yard: broken, stained, and no two alike. */
  function paving() {
    const W = 21, H = 17, P = 40, c = document.createElement('canvas');
    c.width = W * P;
    c.height = H * P;
    const g = c.getContext('2d');
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
    g.fillStyle = '#16130f';
    g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < c.height;) {
      const h = 34 + rnd() * 22;
      for (let x = -rnd() * 40; x < c.width;) {
        const w = 34 + rnd() * 38, v = 50 + rnd() * 26;
        g.fillStyle = `rgb(${v + 6},${v + 2},${v - 4})`;
        g.beginPath();
        for (const [px, py] of [[2, 3], [w - 3, 2], [w - 2, h - 4], [3, h - 2]]) g.lineTo(x + px + rnd() * 4 - 2, y + py + rnd() * 4 - 2);
        g.fill();
        if (rnd() < 0.18) {
          g.strokeStyle = '#1c1813';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x + rnd() * w, y);
          g.lineTo(x + rnd() * w, y + h * 0.5);
          g.lineTo(x + rnd() * w, y + h);
          g.stroke();
        }
        x += w;
      }
      y += h;
    }
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.28)' : 'rgba(190,175,150,.12)';
      g.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * c.width, y = rnd() * c.height, r = 20 + rnd() * 70, stain = g.createRadialGradient(x, y, 2, x, y, r);
      stain.addColorStop(0, i % 4 ? 'rgba(10,8,5,.45)' : 'rgba(60,12,6,.4)');
      stain.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = stain;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H, W * 3, H * 3), pavingMat(c));
    /* the yard runs from (6,14) to (26,30) of the plot */
    m.position.set(BASTION.x0 + yard * BASTION.stride + 6 + W / 2, 0, BASTION.y0 + 14 + H / 2);
    m.rotation.x = -Math.PI / 2;
    /* laid to the lie of the ground, or the earth shows through in shards */
    const at = m.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, height(m.position.x + at.getX(i) - 0.5, m.position.z - at.getY(i) - 0.5) + 0.04);
    m.geometry.computeVertexNormals();
    m.receiveShadow = true;
    m.raycast = () => {};
    scene.add(m);
    return m;
  }

  /** Builds one of the yard's things (object type 'bst') into the group `g`. */
  function thing(o, x, y, g) {
    const seed = x * 7 + y * 13;
    g.rotation.y = o.face || 0;
    if (o.k === 'wall' || o.k === 'low') {
      const h = o.k === 'low' ? 0.55 : 1.35 + (seed % 3) * 0.08;
      part(g, Box(1.02, h, 0.5), seed % 4 ? M.stone : M.dk, 0, h / 2, 0);
      if (o.k === 'wall' && seed % 2) part(g, Box(0.42, 0.24, 0.52), M.dk, -0.25, h + 0.12, 0);
    } else if (o.k === 'rock') {
      const r = part(g, new THREE.DodecahedronGeometry(0.62 + (o.n || 0) * 0.08, 0), o.n === 1 ? M.stone : M.dk, 0, 0.36, 0);
      r.rotation.set(seed % 3, seed % 5, 0);
    } else if (o.k === 'core') {
      /* a worn, broken plinth of two courses */
      part(g, new THREE.CylinderGeometry(0.72, 0.8, 0.16, 8), M.dk, 0, 0.08, 0);
      part(g, new THREE.CylinderGeometry(0.5, 0.6, 0.22, 7), M.stone, 0, 0.26, 0).rotation.y = 0.4;
      for (let i = 0; i < 5; i++) part(g, new THREE.DodecahedronGeometry(0.1 + (i % 3) * 0.03, 0), i % 2 ? M.stone : M.dk, Math.cos(i * 1.4) * 0.78, 0.07, Math.sin(i * 1.4) * 0.78).rotation.set(i, i * 2, 0);
      /* the Wyrdstone: a dark, cracked shard with runes cut in it, lit dimly from inside */
      const stone = wyrdstone();
      part(g, new THREE.CylinderGeometry(0.27, 0.36, 1.05, 6), stone, 0, 0.9, 0).rotation.z = 0.05;
      part(g, new THREE.CylinderGeometry(0.07, 0.27, 0.42, 6), stone, -0.05, 1.62, 0).rotation.z = 0.12;
      for (const [sx, sz, h] of [[0.34, 0.12, 0.55], [-0.3, -0.2, 0.4], [0.05, -0.36, 0.3]]) part(g, new THREE.ConeGeometry(0.12, h, 5), stone, sx, 0.35 + h / 2, sz).rotation.set(sz * 0.8, 0, -sx * 0.8);
      for (let i = 0; i < 4; i++) part(g, Box(0.08, 0.5, 0.08), M.iron, Math.cos((i * Math.PI) / 2 + 0.8) * 0.5, 0.55, Math.sin((i * Math.PI) / 2 + 0.8) * 0.5);
    } else if (o.k === 'wreck') {
      wreck(g, o.n || 0);
    } else if (o.k === 'brazier') {
      part(g, new THREE.CylinderGeometry(0.32, 0.16, 0.3, 10), M.iron, 0, 0.62, 0);
      part(g, new THREE.CylinderGeometry(0.07, 0.12, 0.5, 8), M.iron, 0, 0.25, 0);
      part(g, new THREE.ConeGeometry(0.2, 0.44, 7), flameMat(), 0, 0.98, 0);
      light(x + 0.5, 1.4, y + 0.5);
    }
  }

  function drawCamp() {
    const c = campState;
    showCamp(camp, {
      name: 'The Bastion', sub: ['EARLY VERSION', `${BASTION_NPC.name}, ${BASTION_NPC.title}`],
      say: 'Something is coming down the lane for my Core. I will lend you arms and three beasts. Hold it.',
      note: `Two waves, one barricade, and your warband to command.${c ? `<br>${c.free ? `<b>${c.free} of ${c.yards} yards</b> stand empty.` : '<b>Every yard is held.</b> Wait a little.'}` : ''}<br>This is an early version: <b>nothing is paid out yet</b>.`,
      under: 'Your pack, gear, bank and coin are never at risk.',
      buttons: [{ label: 'Defend', on: true, press: () => { net.bastion('enter'); camp.classList.remove('open'); } }],
    });
  }

  /** The spikes across the gate, made when first wanted. */
  function barricade() {
    const g = new THREE.Group();
    for (const at of planBastion(yard).gate) {
      const one = new THREE.Group();
      one.position.set(at.x + 0.5, height(at.x, at.y), at.y + 0.5);
      part(one, Box(1.02, 0.14, 0.14), M.oak, 0, 0.34, 0);
      for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
        const stake = part(one, new THREE.ConeGeometry(0.07, 0.95, 6), M.oak, i * 0.2, 0.44, s * 0.16);
        stake.rotation.x = s * 0.75;
      }
      for (let i = -1; i <= 1; i++) part(one, new THREE.ConeGeometry(0.05, 0.22, 5), M.iron, i * 0.36, 0.52, -0.06);
      g.add(one);
    }
    g.traverse((o) => (o.raycast = () => {}));
    scene.add(g);
    return g;
  }

  function draw() {
    const s = state;
    const key = JSON.stringify([s.wave, s.wait, s.left, s.hp, s.core, s.timber]);
    if (key !== topKey) {
      topKey = key;
      const head = s.wait ? (s.wave ? `Wave ${s.wave} held` : 'Make ready') : `Wave ${s.wave} of ${s.waves}`;
      const meter = (cls, v, max, name) => `<div class="cru-meter ${cls}"><i style="width:${(v / max) * 100}%"></i><em>${name} ${v}</em></div>`;
      top.innerHTML = `<b>${head}</b><div class="sub">${s.wait ? `Next wave in ${s.wait}s` : `${s.left} left`} • ${s.timber} timber</div>${meter('', s.hp, BASTION_HP, 'You')}${meter('core', s.core, BASTION_CORE_HP, 'Core')}`;
    }
    const b = BUILDABLES.spike_barricade;
    const now = JSON.stringify([!!s.wait, s.wall, s.timber >= b.timber]);
    if (now === barKey) return;
    barKey = now;
    bar.innerHTML = `<button class="cru-btn" data-bst="build"${s.wall || s.timber < b.timber ? ' disabled' : ''}>Barricade<small>${s.wall ? `${s.wall} of ${b.hp}` : `${b.timber} timber`}</small></button>
      <button class="cru-btn on" data-bst="horn"${s.wait ? '' : ' disabled'}>War horn<small>start now</small></button>
      <button class="cru-btn red" data-bst="leave">Leave<small>tap twice</small></button>`;
  }
  /* one listener: the buttons are redrawn often, and a press must not fall between two */
  let leaveAt = 0;
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    e.preventDefault();
    const a = b.dataset.bst, now = performance.now();
    if (a === 'leave' && now - leaveAt > 3000) return void (leaveAt = now);
    net.bastion(a);
  });

  function leave() {
    if (!state) return;
    state = null;
    gear = null;
    topKey = barKey = '';
    if (wall) wall.visible = false;
    if (floor) floor.visible = false;
    note.style.display = 'none';
    document.body.classList.remove('bastion');
    onLeave();
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    get gear() { return state ? gear : null; },
    thing,
    /** One of each material the yard is made of, so that its shaders are built behind the loading screen (warm.js). */
    samples() {
      return [...Object.values(M), wyrdstone(), pavingMat(document.createElement('canvas')), flameMat()].map((m) => new THREE.Mesh(Box(0.01, 0.01, 0.01), m));
    },
    talk() {
      net.bastion('open');
      camp.classList.add('open');
      drawCamp();
    },
    packet(p) {
      if (p.t === 'gear' && p.id === myId()) {
        gear = p.eq;
        return false; /* the figure is redrawn by whoever handles it next */
      }
      if (p.t === 'bstcamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'bst') {
        if (!p.on) return leave(), true;
        const first = !state;
        state = p;
        if (first) {
          card.classList.remove('open');
          camp.classList.remove('open');
          /* yards lie side by side: the floor and the spikes are laid in whichever is ours */
          const at = Math.round((p.origin[0] - planBastion().core.x) / BASTION.stride);
          if (at !== yard) {
            for (const m of [floor, wall]) if (m) scene.remove(m);
            floor = wall = null;
            yard = at;
          }
          document.body.classList.add('bastion');
          onEnter();
        }
        floor ??= paving();
        floor.visible = true;
        if (p.wall && !wall) wall = barricade();
        if (wall) wall.visible = !!p.wall;
        note.style.display = p.down ? 'block' : 'none';
        note.textContent = p.down ? 'You are down. Hold on.' : '';
        draw();
        return true;
      }
      if (p.t === 'bstend') {
        showResult(card, {
          seal: SEAL, over: 'Chronicle of the Bastion', headline: p.how === 'held' ? 'HELD' : p.how === 'quit' ? 'YOU LEFT' : 'BROKEN',
          title: p.how === 'held' ? 'The Core still burns' : `${p.waves} waves held`, rows: [['Waves held', p.waves], ['Slain', p.kills], ['Core left', p.core]],
          of: 'A practice defence: nothing is paid out yet', button: 'Close',
        });
        return true;
      }
      return false;
    },
    reset() {
      camp.classList.remove('open');
      leave();
      card.classList.remove('open');
    },
  };
}
