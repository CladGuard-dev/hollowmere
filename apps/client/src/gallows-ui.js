/**
 * Gallows Run on screen: Hob Crane's board, the moor's hurdles, stones and lanterns, the thumb reins, the
 * gallop and the ghost chased, and the ride's page at the end. The server decides every time; this rides a
 * step ahead of it from the same rules so the reins answer at once, and falls in with whatever it says.
 */
import { GALLOWS_MEDALS, GALLOWS_NPC, raceTime } from '@hollowmere/shared';
import { SPECIES_BY_ID } from '@hollowmere/game-data';
import {
  BOGS, FENCES, GALLOWS, MAIN, MAIN_HALF, REINS, SHORTCUTS, STEP_MS, STONES, inGallows, newRide, placeOf, pointOn, progressOf, replay, wayOf,
} from '@hollowmere/world';

const CSS = `
body.gal #orbs,body.gal #track,body.gal #dwbadge,body.gal #exposure,body.gal #wardbadge,body.gal #emoteslots,body.gal #emotebtn,body.gal #beasthud,body.gal #chat,body.gal #compass{display:none!important}
body.gal #side{display:none!important}
body.gal #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
#gal-pad{position:absolute;inset:0;z-index:3;display:none;touch-action:none;user-select:none;-webkit-user-select:none}
body.gal #gal-pad{display:block}
#gal-reins{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));width:min(300px,78%);height:64px;transform:translateX(-50%);border-radius:34px;pointer-events:none;
  border:2px solid #7a5a32aa;background:#120d0999;box-shadow:inset 0 0 18px #000}
#gal-reins i{position:absolute;top:8px;left:50%;width:46px;height:46px;margin-left:-23px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#e8c98a,#6a4a22 70%,#2a1c0c);border:2px solid #000;transition:transform .08s}
#gal-reins em{position:absolute;left:0;right:0;top:-24px;text-align:center;font:700 12.5px Cinzel,serif;color:#f2e4c6;text-shadow:0 1px 3px #000,0 0 6px #000;font-style:normal}
#gal-reins b{position:absolute;top:50%;margin-top:-10px;font:700 17px/20px Manrope,system-ui,sans-serif;color:#c9a86a}
#gal-reins b.l{left:14px}#gal-reins b.r{right:14px}
#gal-top{position:absolute;left:8px;top:8px;z-index:4;display:none;width:min(230px,calc(100% - 128px));padding:6px 10px 8px;border-radius:10px;pointer-events:none}
body.gal #gal-top{display:block}
#gal-top b{display:block;font:700 24px/1.15 Cinzel,serif;color:#f0cf8e;font-variant-numeric:tabular-nums}
#gal-top .gap{font:800 13px Manrope,system-ui,sans-serif;min-height:18px}
#gal-top .gap.up{color:#7ee0a0}#gal-top .gap.down{color:#ff8a6a}
#gal-bar{position:relative;height:8px;margin-top:6px;border-radius:4px;background:#000a;border:1px solid #000}
#gal-bar i{position:absolute;top:-3px;width:5px;height:14px;margin-left:-2px;border-radius:2px;background:#ffd27a}
#gal-bar i.ghost{background:#9adcf0;opacity:.8}
#gal-quit{position:absolute;right:8px;top:128px;z-index:4;display:none;min-height:36px;padding:3px 12px}
body.gal #gal-quit{display:block}
#gal-call{position:absolute;left:0;right:0;top:27%;z-index:4;display:none;text-align:center;pointer-events:none;font:900 66px/1.1 Cinzel,serif;color:#f0cf8e;text-shadow:0 3px 0 #000,0 0 22px #000}
#gal-call small{display:block;font:700 16px Cinzel,serif;color:#eadfc8;padding:0 20px}
.gal-board{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.gal-board td{padding:4px 2px;border-bottom:1px solid #3a2c1a}.gal-board td:last-child{text-align:right}
.gal-board tr.you td{color:#ffd27a}
.gal-dot{display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:50%;border:1px solid #000}
.gal-picks{display:flex;gap:6px;flex-wrap:wrap}.gal-picks .cru-btn{flex:1;min-width:90px;font-size:12px}
.gal-picks .cru-btn small{display:block;font:600 10.5px Manrope,system-ui,sans-serif;opacity:.8}
`;

const TRAILS = { none: null, embers: '#ff7a24', gravelight: '#3ad88a', witchfire: '#9a62ff' };
const GHOST_TINT = '#9adcf0';

export function createGallowsUI({ THREE, scene, net, view, esc, groundY, creature, streamer, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'gal-css').textContent = CSS;
  const pad = make(view, 'div', 'gal-pad');
  pad.innerHTML = '<div id="gal-reins"><em>Drag to steer · tap to leap</em><b class="l">◀</b><i></i><b class="r">▶</b></div>';
  const top = make(view, 'div', 'gal-top', 'cru-wood');
  top.innerHTML = '<b></b><div class="gap"></div><div id="gal-bar"><i class="ghost" hidden></i><i class="me"></i></div>';
  const call = make(view, 'div', 'gal-call');
  const quit = make(view, 'button', 'gal-quit', 'cru-btn red');
  quit.textContent = 'Give up';
  quit.onclick = () => net.gallows('quit');
  const camp = make(document.body, 'div', 'gal-camp', 'cru-veil');
  const card = make(document.body, 'div', 'gal-end', 'cru-veil');
  const knob = pad.querySelector('i'), hint = pad.querySelector('em');

  let run = null;        // the ride under way
  let campState = null;
  let trail = 'none', chase = 'best';
  let lastReins = '';

  /* ----- the Steward's board ----- */

  function drawCamp() {
    const c = campState;
    if (!c) return;
    const dot = (rank) => { const m = GALLOWS_MEDALS.find((x) => x.rank === rank); return m ? `<i class="gal-dot" style="background:${m.colour}" title="${m.name}"></i>` : ''; };
    const rows = c.board.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${dot(r.medal)}${esc(streamer() && !r.you ? 'A rider' : r.name)}</td><td>${raceTime(r.ms)}</td></tr>`).join('');
    const pick = (group, id, label, sub, on, off) => `<button class="cru-btn${on ? ' on' : ''}" data-${group}="${id}"${off ? ' disabled' : ''}>${label}<small>${sub}</small></button>`;
    const trails = pick('trail', 'none', 'Plain', 'no fire', trail === 'none')
      + [...GALLOWS_MEDALS].reverse().map((m) => pick('trail', m.trail, `${dot(m.rank)}${m.name}`, `under ${raceTime(m.ms)}`, trail === m.trail, c.medal < m.rank)).join('');
    const mount = SPECIES_BY_ID.get(c.mount)?.name ?? 'mount';
    camp.innerHTML = `<div class="cru-card cru-wood" role="dialog" aria-modal="true" aria-label="Gallows Run">
      <h2>Gallows Run</h2><div class="cru-sub">${esc(GALLOWS_NPC.name)}, ${esc(GALLOWS_NPC.title)}</div>
      <p>"Once round the moor. Leap the hurdles, mind the stones, and keep out of the bog. There are two short ways, if your nerve holds."</p>
      <p class="cru-sub">${c.own ? `You ride your own ${esc(mount)}.` : `You have none saddled, so you borrow a ${esc(mount)}.`} Every mount gallops alike here.</p>
      <div class="cru-btns"><button class="cru-btn" data-close>Close</button><button class="cru-btn on" data-go>Ride</button></div>
      <h3>This week's best</h3>
      ${rows ? `<table class="gal-board">${rows}</table>` : '<p class="cru-sub">Nobody has finished this week. Be the first.</p>'}
      <p>${c.mine ? `Your best: <b>${raceTime(c.mine.ms)}</b>, ${c.mine.rank === 1 ? 'first' : `number ${c.mine.rank}`} on the board.` : 'You have no time this week.'}</p>
      <h3>Chase a ghost</h3><div class="gal-picks">${pick('chase', 'best', 'Week\'s best', 'the fastest ride', chase === 'best')}${pick('chase', 'mine', 'Your best', 'beat yourself', chase === 'mine', !c.mine)}${pick('chase', 'none', 'Nobody', 'ride alone', chase === 'none')}</div>
      <h3>Hoof-fire (looks only)</h3><div class="gal-picks">${trails}</div>
    </div>`;
    camp.querySelector('[data-close]').onclick = () => camp.classList.remove('open');
    camp.querySelector('[data-go]').onclick = () => net.gallows('start', { trail, chase });
    camp.querySelectorAll('[data-trail]').forEach((b) => (b.onclick = () => { trail = b.dataset.trail; drawCamp(); }));
    camp.querySelectorAll('[data-chase]').forEach((b) => (b.onclick = () => { chase = b.dataset.chase; drawCamp(); }));
  }

  /* ----- the reins ----- */

  const hand = { id: null, x: 0, y: 0, at: 0, moved: 0, leapt: false, reins: 0 };
  const keys = new Set();
  let leapAsked = false;
  const show = (n) => (knob.style.transform = `translateX(${n * 27}px)`);
  const leap = () => { if (run) leapAsked = true; };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    // a second finger while one holds the reins leaps at once
    if (hand.id !== null) return leap();
    Object.assign(hand, { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: 0, leapt: false, reins: 0 });
    try { pad.setPointerCapture(e.pointerId); } catch { /* a pointer already gone */ }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== hand.id) return;
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
    hand.moved = Math.max(hand.moved, Math.hypot(dx, dy));
    // a flick upwards leaps
    if (dy < -34 && !hand.leapt) { hand.leapt = true; leap(); }
    if (dy > -10) hand.leapt = false;
    if (dy < -34 || dy > 0) hand.y = e.clientY;
    // the reins follow a thumb that has gone past full lock, so turning back is quick
    if (Math.abs(dx) > 56) hand.x = e.clientX - Math.sign(dx) * 56;
    hand.reins = Math.max(-REINS, Math.min(REINS, Math.round((e.clientX - hand.x) / 14)));
    show(hand.reins / REINS);
  });
  const release = (e) => {
    if (e.pointerId !== hand.id) return;
    if (e.type === 'pointerup' && hand.moved < 12 && performance.now() - hand.at < 300) leap();
    hand.id = null;
    hand.reins = 0;
    show(0);
  };
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  const KEYS = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
  addEventListener('keydown', (e) => {
    if (!run || /INPUT|TEXTAREA/.test(e.target?.tagName)) return;
    if (e.key in KEYS) keys.add(e.key);
    else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { if (!e.repeat) leap(); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', (e) => keys.delete(e.key), true);
  const reinsNow = () => {
    const k = [...keys].reduce((n, key) => n + KEYS[key], 0);
    return k ? Math.sign(k) * REINS : hand.reins;
  };

  /* ----- the moor ----- */

  const col = (c) => new THREE.Color(c).convertSRGBToLinear();
  const solid = (c, rough = 0.9, metal = 0) => new THREE.MeshStandardMaterial({ color: col(c), roughness: rough, metalness: metal });
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(k) });
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n);
  const part = (g, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const MAT = {
    oak: solid('#2a1c12'), pale: solid('#5a4630'), iron: solid('#1e1e22', 0.45, 0.7), stone: solid('#55534f', 0.98), dark: solid('#2e2c29', 0.98), rope: solid('#6a5a3a'), bone: solid('#b8ac90'),
    lamp: lit('#ff9a2a', 2.6), wisp: lit('#6ae0a8', 1.8),
  };
  const water = new THREE.MeshStandardMaterial({ color: col('#0c100c'), roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.9 });
  const scum = new THREE.MeshBasicMaterial({ color: col('#2a3a1c'), transparent: true, opacity: 0.75 });

  let moor = null;   // the course's own things, once it has been near
  const wisps = [];
  /** A group standing on the course, `u` across, turned to face the way. */
  function stand(br, s, u = 0) {
    const way = wayOf(br), p = pointOn(way, s, u), x = GALLOWS.x0 + p.x, y = GALLOWS.y0 + p.y;
    const g = new THREE.Group();
    g.position.set(x, groundY(x, y), y);
    g.rotation.y = Math.atan2(p.tx, p.ty);
    moor.add(g);
    return g;
  }
  /** The track itself: black peat churned by hooves, two ruts down it and moss creeping in from the edges. */
  const peat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  function ribbon(br, lift) {
    const way = wayOf(br), half = way.half + 0.35, pos = [], rgb = [], idx = [];
    const across = 12, steps = Math.ceil(way.length / 0.5);
    const base = col('#33261a'), rut = col('#17100a'), moss = col('#232716'), shade = new THREE.Color();
    const rough = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
    for (let i = 0; i <= steps; i++) {
      const s = Math.min(way.length, i * 0.5);
      for (let j = 0; j <= across; j++) {
        const ragged = j === 0 || j === across ? (rough(i, j) - 0.5) * 0.7 : 0;
        const u = -half + (2 * half * j) / across + ragged;
        const p = pointOn(way, s, u), x = GALLOWS.x0 + p.x, y = GALLOWS.y0 + p.y;
        pos.push(x, groundY(x, y) + lift, y);
        shade.copy(base);
        if (Math.abs(Math.abs(u) - way.half * 0.36) < 0.3) shade.lerp(rut, 0.8);
        shade.lerp(moss, Math.max(0, Math.min(1, (Math.abs(u) - way.half + 0.9) / 0.9)));
        const k = 0.72 + rough(i * 0.37, j * 1.91) * 0.55;
        rgb.push(shade.r * k, shade.g * k, shade.b * k);
      }
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < across; j++) {
      const k = i * (across + 1) + j;
      idx.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, peat);
    m.receiveShadow = true;
    moor.add(m);
    // stones and puddles trodden into it
    const flint = solid('#4a4640', 0.95);
    for (let i = 0; i < way.length * 0.8; i++) {
      const g = stand(br, (i * 1.618 * 3.1) % way.length, (rough(i, 9) - 0.5) * 2 * way.half);
      if (i % 9) part(g, new THREE.DodecahedronGeometry(0.04 + rough(i, 3) * 0.08), flint, 0, lift + 0.02, 0).rotation.set(i, i * 2, 0);
      else {
        const pool = part(g, new THREE.CircleGeometry(0.25 + rough(i, 4) * 0.35, 9), water, 0, lift + 0.02, 0);
        pool.rotation.x = -Math.PI / 2;
        pool.scale.y = 1.6;
        pool.castShadow = false;
      }
    }
  }
  function hurdle(f) {
    const half = wayOf(f.br).half + 0.3, a = Math.max(-half, f.u0), b = Math.min(half, f.u1), width = b - a;
    const g = stand(f.br, f.s, (a + b) / 2);
    const posts = Math.max(2, Math.round(width / 1.1) + 1);
    for (let i = 0; i < posts; i++) {
      const x = -width / 2 + (width * i) / (posts - 1);
      part(g, Cyl(0.08, 0.11, 0.95), MAT.oak, x, 0.45, 0).rotation.z = ((i % 3) - 1) * 0.07;
      part(g, new THREE.ConeGeometry(0.09, 0.2, 6), MAT.iron, x, 1.0, 0);
    }
    for (const [h, t] of [[0.3, 0.02], [0.54, -0.025], [0.76, 0.015]]) part(g, Box(width, 0.09, 0.09), h > 0.7 ? MAT.pale : MAT.oak, 0, h, 0).rotation.z = t / Math.max(1, width / 3);
    // a pale rag on top, so it shows against the dusk
    for (let i = 0; i < width * 1.4; i++) part(g, Box(0.14, 0.2, 0.03), MAT.bone, -width / 2 + 0.3 + i * 0.72, 0.68, 0.07).rotation.z = ((i % 5) - 2) * 0.12;
  }
  function stoneAt(o) {
    const g = stand(o.br, o.s, o.u);
    part(g, Box(0.82, 1.35, 0.42), MAT.stone, 0, 0.6, 0).rotation.z = 0.08;
    part(g, Cyl(0.41, 0.41, 0.42, 10), MAT.stone, -0.055, 1.27, 0).rotation.x = Math.PI / 2;
    part(g, Box(0.14, 0.56, 0.05), MAT.dark, 0, 0.85, -0.23);
    part(g, Box(0.4, 0.13, 0.05), MAT.dark, 0, 0.98, -0.23);
    part(g, new THREE.SphereGeometry(0.13, 8, 6), MAT.bone, 0.5, 0.1, -0.2);
  }
  function bog(b) {
    const half = wayOf(b.br).half + 0.3, a = Math.max(-half, b.u0), c = Math.min(half, b.u1), pos = [], idx = [];
    const steps = Math.max(2, Math.ceil((b.s1 - b.s0) / 0.5)), across = 6;
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
      // ragged at the edges, so it does not look ruled
      const wob = Math.sin(i * 2.3 + j * 1.7) * 0.18, edge = i === 0 || i === steps ? wob : 0;
      const p = pointOn(wayOf(b.br), b.s0 + ((b.s1 - b.s0) * i) / steps + edge, a + ((c - a) * j) / across + (j === 0 || j === across ? wob : 0));
      const x = GALLOWS.x0 + p.x, y = GALLOWS.y0 + p.y;
      pos.push(x, groundY(x, y) + 0.09, y);
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < across; j++) {
      const k = i * (across + 1) + j;
      idx.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, water);
    m.material.side = THREE.DoubleSide;
    moor.add(m);
    for (let i = 0; i < (b.s1 - b.s0) * 2.2; i++) {
      const s = b.s0 + ((i * 0.618) % 1) * (b.s1 - b.s0), u = a + ((i * 0.387) % 1) * (c - a);
      const g = stand(b.br, s, u);
      if (i % 3) part(g, new THREE.CircleGeometry(0.16 + (i % 4) * 0.05, 7), scum, 0, 0.07, 0).rotation.x = -Math.PI / 2;
      else for (let k = 0; k < 4; k++) part(g, Box(0.025, 0.4 + k * 0.08, 0.025), MAT.rope, (k - 1.5) * 0.07, 0.2, ((k * 7) % 3) * 0.05).rotation.z = (k - 1.5) * 0.18;
    }
    const w = part(stand(b.br, (b.s0 + b.s1) / 2, (a + c) / 2), new THREE.OctahedronGeometry(0.09), MAT.wisp, 0, 0.8, 0);
    wisps.push(w);
  }
  function lantern(g, x, y, z) {
    part(g, Box(0.2, 0.05, 0.2), MAT.iron, x, y + 0.15, z);
    part(g, Box(0.13, 0.2, 0.13), MAT.lamp, x, y, z);
    part(g, Box(0.2, 0.05, 0.2), MAT.iron, x, y - 0.14, z);
  }
  /** The great gibbet the ride starts and ends under. */
  function arch() {
    const g = stand(-1, 0.01);
    const w = MAIN_HALF + 0.9;
    for (const s of [-1, 1]) {
      part(g, Box(0.38, 4.4, 0.38), MAT.oak, s * w, 2.2, 0);
      part(g, Box(0.8, 0.4, 0.8), MAT.dark, s * w, 0.2, 0);
      part(g, Box(0.18, 1.3, 0.18), MAT.oak, s * (w - 0.5), 3.85, 0).rotation.z = s * 0.75;
      lantern(g, s * (w - 0.45), 2.6, 0);
    }
    part(g, Box(w * 2 + 0.9, 0.34, 0.34), MAT.oak, 0, 4.4, 0);
    // an iron cage swinging from the beam, long empty
    for (const x of [-1.1, 1.3]) {
      part(g, Box(0.05, 0.6, 0.05), MAT.iron, x, 3.95, 0);
      for (let k = 0; k < 6; k++) part(g, Box(0.04, 0.8, 0.04), MAT.iron, x + Math.cos(k * 1.047) * 0.24, 3.25, Math.sin(k * 1.047) * 0.24);
      for (const h of [2.86, 3.25, 3.66]) part(g, Cyl(0.27, 0.27, 0.04, 8), MAT.iron, x, h, 0).visible = h !== 3.25;
      part(g, new THREE.SphereGeometry(0.12, 8, 6), MAT.bone, x, 3.0, 0);
    }
  }
  function edges(br) {
    const way = wayOf(br), side = way.half + (br < 0 ? 0.55 : 0.35);
    for (let s = br < 0 ? 6 : 3, i = 0; s < way.length - 2; s += br < 0 ? 4.5 : 2.4, i++) for (const u of [-side, side]) {
      const g = stand(br, s, u);
      // short ways are walled in close; the open track has leaning stakes and a lamp now and then
      if (br >= 0) {
        part(g, Box(0.42, 0.55 + ((i * 7) % 4) * 0.12, 2.3), i % 2 ? MAT.stone : MAT.dark, 0, 0.3, 0);
        if (i % 4 === 0) lantern(g, 0, 1.15, 0);
      } else if (i % 5 === (u < 0 ? 0 : 2)) {
        part(g, Cyl(0.05, 0.08, 1.7), MAT.oak, 0, 0.85, 0);
        lantern(g, 0, 1.8, 0);
      } else part(g, Cyl(0.04, 0.07, 0.75), MAT.oak, 0, 0.36, 0).rotation.z = (((i * 5) % 7) - 3) * 0.05;
    }
  }
  /** A board at each fork, pointing the short way. */
  function signs() {
    for (const c of SHORTCUTS) {
      const g = stand(-1, c.a - 5, c.side * (MAIN_HALF - 0.2));
      part(g, Cyl(0.07, 0.09, 2.1), MAT.oak, 0, 1.05, 0);
      // the camera looks along +z of the group, so its right hand is -x
      const board = part(g, Box(1.1, 0.42, 0.08), MAT.pale, -c.side * 0.35, 1.8, 0);
      board.rotation.z = -c.side * 0.12;
      part(g, new THREE.ConeGeometry(0.3, 0.4, 3), MAT.pale, -c.side * 1.05, 1.88, 0).rotation.z = c.side * Math.PI / 2;
      part(g, new THREE.SphereGeometry(0.15, 8, 6), MAT.bone, 0, 2.25, 0);
      lantern(g, c.side * 0.35, 1.4, 0);
    }
  }
  function build() {
    moor = new THREE.Group();
    scene.add(moor);
    ribbon(-1, 0.04);
    SHORTCUTS.forEach((c, i) => ribbon(i, 0.055));
    FENCES.forEach(hurdle);
    STONES.forEach(stoneAt);
    BOGS.forEach(bog);
    arch();
    edges(-1);
    edges(0);
    edges(1);
    signs();
  }

  /* ----- the ghost and the hoof-fire ----- */

  let ghost = null;   // { g, legs, model, ride, reins, name, ms }
  function makeGhost(info) {
    const species = SPECIES_BY_ID.get(info.mount);
    const model = creature(species?.npcKey ?? info.mount);
    const wraith = new THREE.MeshBasicMaterial({ color: col(GHOST_TINT), transparent: true, opacity: 0.34, depthWrite: false });
    model.g.traverse((o) => { if (o.isMesh) { o.material = wraith; o.castShadow = false; o.raycast = () => {}; } });
    const g = new THREE.Group();
    g.add(model.g);
    // a hooded shape sat on its back
    const at = 1.15 * Math.max(0.8, model.g.scale.y);
    for (const [geo, y] of [[new THREE.ConeGeometry(0.3, 0.8, 8), at + 0.3], [new THREE.SphereGeometry(0.17, 8, 6), at + 0.78]]) part(g, geo, wraith, 0, y, -0.1).castShadow = false;
    scene.add(g);
    return { g, model, ride: newRide(), reins: info.reins, name: info.name, ms: info.ms, trail: info.trail };
  }
  const sparkGeo = new THREE.OctahedronGeometry(0.09);
  const sparks = Array.from({ length: 70 }, () => {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.visible = false;
    scene.add(m);
    return { m, age: 1 };
  });
  let spark = 0;
  function trailAt(x, y, z, colour) {
    const s = sparks[(spark = (spark + 1) % sparks.length)];
    s.age = 0;
    s.m.visible = true;
    s.m.material.color.set(colour).convertSRGBToLinear().multiplyScalar(2);
    s.m.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.1, z + (Math.random() - 0.5) * 0.5);
  }

  /* ----- the ride ----- */

  function begin(p) {
    if (run) end();
    if (!moor) build();
    camp.classList.remove('open');
    card.classList.remove('open');
    keys.clear();
    hand.id = null;
    hand.reins = 0;
    show(0);
    leapAsked = false;
    run = { goAt: performance.now() + p.countdown, ride: newRide(), reins: [], trail: p.trail, sent: 0, sentAt: 0, trace: [], heading: null, x: 0, y: 0, lift: 0, doneAt: 0, falls: 0, leaps: 0 };
    if (ghost) scene.remove(ghost.g);
    ghost = p.ghost ? makeGhost(p.ghost) : null;
    const at = placeOf(run.ride);
    run.x = at.x;
    run.y = at.y;
    hint.style.opacity = 1;
    document.body.classList.add('gal');
    top.querySelector('.ghost').hidden = !ghost;
    onEnter();
  }
  function end() {
    if (!run) return;
    run = null;
    document.body.classList.remove('gal');
    call.style.display = 'none';
    if (ghost) scene.remove(ghost.g), (ghost = null);
    for (const s of sparks) (s.m.visible = false), (s.age = 1);
    onLeave();
  }

  /** The server's word on where the ride is: fall in with it if the guess has strayed. */
  function sync(truth) {
    const guess = run.trace[truth.n];
    if (!guess || (guess.br === truth.br && Math.abs(guess.s - truth.s) < 0.25 && Math.abs(guess.u - truth.u) < 0.25)) return;
    const to = run.ride.n;
    run.ride = { ...truth };
    run.trace[truth.n] = { br: truth.br, s: truth.s, u: truth.u };
    advance(Math.max(to, truth.n));
  }
  function advance(to) {
    const r = run.ride;
    while (r.n < to && !r.ms) {
      replay(run.reins, r.n + 1, r);
      run.trace[r.n] = { br: r.br, s: r.s, u: r.u, t: r.n };
    }
  }
  /** Sends a change of rein, dated to the next step, and rides by it from there. */
  function steer(now) {
    const reins = reinsNow();
    if (!leapAsked && (reins === run.sent || now - run.sentAt < 110)) return;
    if (leapAsked && now - run.sentAt < 45) return;
    const n = run.ride.n + 1, j = leapAsked ? 1 : 0;
    leapAsked = false;
    run.sent = reins;
    run.sentAt = now;
    run.reins.push([n, reins, j]);
    net.gallows('rein', { n, r: reins, ...(j ? { j: true } : {}) });
  }

  /** How long the ghost took to reach the ground the rider is on now. */
  function ghostTimeAt(progress) {
    if (!ghost.times) {
      ghost.times = [];
      const g = newRide();
      let done = 0;
      while (!g.ms && g.n < 4000) {
        replay(ghost.reins, g.n + 1, g);
        for (const p = Math.floor(progressOf(g) * 200); done <= p; done++) ghost.times[done] = g.n * STEP_MS;
      }
    }
    return ghost.times[Math.floor(progress * 200)];
  }

  function drawTop(now) {
    const r = run.ride, t = r.ms || Math.max(0, r.n * STEP_MS), done = progressOf(r);
    const words = raceTime(t);
    if (top.firstChild.textContent !== words) top.firstChild.textContent = words;
    top.querySelector('.me').style.left = `${done * 100}%`;
    const gap = top.querySelector('.gap');
    if (ghost) {
      top.querySelector('.ghost').style.left = `${progressOf(ghost.ride) * 100}%`;
      const who = streamer() ? 'the ghost' : ghost.name, then = ghostTimeAt(done);
      const d = then === undefined ? 0 : t - then;
      gap.textContent = r.n < 20 || then === undefined ? `Chasing ${who} ${raceTime(ghost.ms)}` : `${d <= 0 ? 'Ahead' : 'Behind'} ${(Math.abs(d) / 1000).toFixed(1)}s`;
      gap.className = `gap ${r.n < 20 ? '' : d <= 0 ? 'up' : 'down'}`;
    } else gap.textContent = r.br >= 0 ? SHORTCUTS[r.br].name : '';
    const left = run.goAt - now;
    const word = left > 0 ? String(Math.ceil(left / 1000)) : left > -700 ? 'RIDE!' : r.ms ? 'DONE' : '';
    call.style.display = word ? 'block' : 'none';
    if (word && call.dataset.w !== word) (call.dataset.w = word), (call.innerHTML = `${word}${left > 0 ? '<small>Drag to steer. Tap or flick up to leap.</small>' : ''}`);
    if (r.n > 120) hint.style.opacity = 0;
  }

  /** Each frame while riding: where the rider is, which way to look, and how high off the ground. */
  function pose(now, dt) {
    if (!run) return null;
    const since = now - run.goAt;
    if (since >= 0) {
      advance(Math.floor(since / STEP_MS));
      steer(now);
      advance(Math.floor(since / STEP_MS));
    } else leapAsked = false;
    const r = run.ride;
    // between one step and the next, carried on by the speed
    const ahead = since > 0 && !r.ms ? ((since % STEP_MS) / 1000) * r.v : 0;
    const at = placeOf({ br: r.br, s: Math.min(wayOf(r.br).length, r.s + ahead), u: r.u });
    const k = Math.min(1, dt * 18);
    run.x = Math.hypot(at.x - run.x, at.y - run.y) > 6 ? at.x : run.x + (at.x - run.x) * k;
    run.y = Math.hypot(at.x - run.x, at.y - run.y) > 6 ? at.y : run.y + (at.y - run.y) * k;
    const heading = Math.atan2(at.tx, at.ty);
    if (run.heading === null) run.heading = heading;
    run.heading += Math.atan2(Math.sin(heading - run.heading), Math.cos(heading - run.heading)) * Math.min(1, dt * 4.5);
    const t = r.air ? Math.min(1, (12 - r.air + (since % STEP_MS) / STEP_MS) / 12) : 0;
    run.lift = r.air ? Math.sin(Math.PI * t) * 1.15 : run.lift * Math.max(0, 1 - dt * 14);
    drawTop(now);
    // hooves: mud, sparks and whatever fire has been earned
    if (r.v > 2 && !r.air) {
      const colour = TRAILS[run.trail] ?? (r.trip ? '#6a3018' : null);
      if (colour) trailAt(run.x, groundY(run.x, run.y), run.y, colour);
    }
    // a game position is the corner of its square
    return { x: run.x - 0.5, y: run.y - 0.5, face: Math.atan2(at.tx, at.ty) + (hand.reins / REINS) * -0.18, yaw: run.heading + Math.PI, fx: at.tx, fy: at.ty, lift: run.lift, speed: r.v, riding: since >= 0 };
  }

  function frame(now, dt) {
    if (moor) wisps.forEach((w, i) => { w.position.y = 0.8 + Math.sin(now / 520 + i * 2) * 0.22; w.rotation.y = now / 700; });
    for (const s of sparks) if (s.m.visible) {
      s.age += dt * 2.2;
      s.m.material.opacity = Math.max(0, 0.9 - s.age);
      s.m.position.y += dt * 0.7;
      if (s.age >= 0.9) s.m.visible = false;
    }
    if (!run || !ghost) return;
    const g = ghost.ride, since = now - run.goAt;
    replay(ghost.reins, Math.max(0, Math.floor(since / STEP_MS)), g);
    const ahead = since > 0 && !g.ms ? ((since % STEP_MS) / 1000) * g.v : 0;
    const at = placeOf({ br: g.br, s: Math.min(wayOf(g.br).length, g.s + ahead), u: g.u });
    const t = g.air ? (12 - g.air) / 12 : 0;
    const ground = groundY(at.x, at.y);
    ghost.g.position.set(at.x, ground + (g.air ? Math.sin(Math.PI * t) * 1.15 : 0), at.y);
    ghost.g.rotation.y = Math.atan2(at.tx, at.ty);
    // galloping legs
    ghost.model.legs?.forEach((l, i) => (l.rotation.x = g.ms ? 0 : Math.sin(now / 70 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6));
    // out of the way of the lens if it is right on top of the rider
    ghost.g.visible = since > 600 && Math.hypot(at.x - run.x, at.y - run.y) > 0.9;
    if (ghost.g.visible && g.v > 2 && TRAILS[ghost.trail]) trailAt(at.x, ground, at.y, TRAILS[ghost.trail]);
  }

  /* ----- the page at the end ----- */

  function showEnd(p) {
    const medal = GALLOWS_MEDALS.find((m) => m.rank === p.medal);
    const next = [...GALLOWS_MEDALS].reverse().find((m) => m.rank > p.medal);
    const rows = [['Time', raceTime(p.ms)], ['Your best this week', raceTime(p.best)], ['Leaps cleared', p.leaps], ['Stumbles', p.falls], ['Medal', medal ? medal.name : 'None']];
    card.innerHTML = `<div class="cru-page" role="dialog" aria-modal="true" aria-label="Your ride">
      <div class="over">CHRONICLE OF THE GALLOWS RUN</div>
      <h2><small>${p.newBest ? 'NEW BEST' : 'FINISHED'}</small>${p.rank === 1 ? 'First this week' : `Number ${p.rank} this week`}</h2>
      <div class="of">${p.newMedal && medal ? `${esc(medal.name)} earned: its hoof-fire is yours.` : next ? `${esc(next.name)} wants under ${raceTime(next.ms)}.` : 'There is no finer medal.'}</div>
      ${rows.map(([k, v]) => `<div class="row"><span>${k}</span><i class="dots"></i><b>${v}</b></div>`).join('')}
      <button class="cru-btn on" data-again>Ride again</button><button class="cru-btn" data-close>Done</button></div>`;
    card.querySelector('[data-again]').onclick = () => { card.classList.remove('open'); net.gallows('start', { trail, chase }); };
    card.querySelector('[data-close]').onclick = () => card.classList.remove('open');
    card.classList.add('open');
  }

  return {
    get on() { return !!run; },
    /** For the browser check. */
    get state() { return run && { asked: run.reins.filter((r) => r[2]).length, ride: { ...run.ride }, ghost: ghost && { ...ghost.ride }, goIn: run.goAt - performance.now() }; },
    talk() {
      net.gallows('open');
      camp.classList.add('open');
      drawCamp();
    },
    /** The gibbet beside the Steward. */
    thing(o, g) {
      const oak = MAT.oak;
      part(g, Box(0.22, 3, 0.22), oak, -0.5, 1.5, 0);
      part(g, Box(0.7, 0.2, 0.7), MAT.dark, -0.5, 0.1, 0);
      part(g, Box(1.3, 0.18, 0.18), oak, 0.05, 2.95, 0);
      part(g, Box(0.14, 0.8, 0.14), oak, -0.26, 2.65, 0).rotation.z = -0.75;
      part(g, Box(0.03, 0.55, 0.03), MAT.iron, 0.55, 2.62, 0);
      lantern(g, 0.55, 2.2, 0);
    },
    packet(p) {
      if (p.t === 'galcamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'galgo') return begin(p), true;
      if (p.t === 'galsync') return run && sync(p.ride), true;
      if (p.t === 'galoff') return end(), true;
      if (p.t === 'galend') {
        end();
        if (p.how === 'finish' && p.ms) showEnd(p);
        return true;
      }
      return false;
    },
    pose,
    frame,
    /** Builds the course for anyone who comes to look (a spectator, or staff). */
    near(x, y) { if (!moor && inGallows(x, y)) build(); },
    /** The little map: the line of the course, and the ghost. */
    mini(mg, px, py) {
      if (!inGallows(px, py)) return;
      const line = (path, colour, width) => {
        mg.beginPath();
        for (let s = 0; s <= path.length; s += 3) { const q = pointOn(path, s); mg[s ? 'lineTo' : 'moveTo'](GALLOWS.x0 + q.x, GALLOWS.y0 + q.y); }
        mg.strokeStyle = colour;
        mg.lineWidth = width;
        mg.stroke();
      };
      line(MAIN, '#e8c070', 1.2);
      for (const c of SHORTCUTS) line(c.path, '#c87a50', 0.9);
      if (ghost) { const at = placeOf(ghost.ride); mg.fillStyle = GHOST_TINT; mg.fillRect(at.x - 1, at.y - 1, 2, 2); }
    },
    reset() {
      end();
      camp.classList.remove('open');
      card.classList.remove('open');
      campState = null;
    },
  };
}
