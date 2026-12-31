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
import { showCamp, showResult, veil } from './minigame-ui.js';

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
.gal-line{display:flex;gap:8px;padding:3px 0;border-bottom:1px solid #3a2c1a;text-align:left;font-variant-numeric:tabular-nums}
.gal-line span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gal-line.you{color:#ffd27a}
.gal-dot{display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:50%;border:1px solid #000}
`;

const TRAILS = { none: null, iron: '#6c829a', silver: '#c9ced4', gold: '#c8860a' };
const GHOST_TINT = '#9adcf0';
// the gallows pressed in wax at the head of the ride's page
const SEAL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="#5a1410"/><circle cx="32" cy="32" r="24" fill="none" stroke="#c9a86a" stroke-width="2"/><path d="M18 50h28M23 50V15h24M23 26l11-11M43 15v9" fill="none" stroke="#f0dcae" stroke-width="4" stroke-linecap="round"/><rect x="39" y="24" width="8" height="11" rx="2" fill="#ffb24a"/></svg>')}`;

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
  const camp = veil('gal-camp');
  const card = veil('gal-end');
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
    const lines = c.board.map((r, i) => `<span class="gal-line${r.you ? ' you' : ''}">${i + 1}.<span>${dot(r.medal)}${esc(streamer() && !r.you ? 'A rider' : r.name)}</span>${raceTime(r.ms)}</span>`).join('');
    const mine = c.mine ? `Your best: <b>${raceTime(c.mine.ms)}</b>, ${c.mine.rank === 1 ? 'first' : `number ${c.mine.rank}`} on the board.` : 'You have no time this week.';
    const choice = (name, line, on, off, press) => ({ name, line, button: { label: on ? 'Chosen' : off ? 'Locked' : 'Choose', off: on || off, press: () => { press(); drawCamp(); } } });
    const mount = SPECIES_BY_ID.get(c.mount)?.name ?? 'mount';
    showCamp(camp, {
      name: 'Gallows Run',
      sub: ['MINIGAME', `${esc(GALLOWS_NPC.name)}, ${esc(GALLOWS_NPC.title)}`],
      say: 'Once round the moor. Leap the hurdles, mind the stones, and keep out of the bog. There are two short ways, if your nerve holds.',
      note: `<b>This week's best</b>${lines || '<span class="gal-line">Nobody has finished this week. Be the first.</span>'}<span class="gal-line"><span>${mine}</span></span>`,
      under: `${c.own ? `You ride your own ${mount}.` : `You have none saddled, so you borrow a ${mount}.`} Every mount gallops alike here.`,
      buttons: [{ label: 'Ride', on: true, press: () => net.gallows('start', { trail, chase }) }],
      sections: [
        { title: 'Chase a ghost', rows: [
          choice("The week's best", 'The fastest ride there is.', chase === 'best', false, () => (chase = 'best')),
          choice('Your own best', 'Beat yourself.', chase === 'mine', !c.mine, () => (chase = 'mine')),
          choice('Nobody', 'Ride alone.', chase === 'none', false, () => (chase = 'none')),
        ] },
        { title: 'Hoof-fire (looks only)', rows: [
          choice('Plain', 'No fire.', trail === 'none', false, () => (trail = 'none')),
          ...[...GALLOWS_MEDALS].reverse().map((m) => choice(m.name, `Ride under ${raceTime(m.ms)} to earn it.`, trail === m.trail, c.medal < m.rank, () => (trail = m.trail))),
        ] },
      ],
    });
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
    Object.assign(hand, { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0, leapt: false, reins: 0 });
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
    if (e.type === 'pointerup' && hand.moved < 12 && e.timeStamp - hand.at < 380) leap();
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
  const glow = (c, e) => new THREE.MeshStandardMaterial({ color: col(c), emissive: col(e), roughness: 0.95, metalness: 0 });
  const MAT = {
    oak: solid('#2a1c12'), pale: solid('#5a4630'), iron: solid('#1e1e22', 0.45, 0.7), stone: solid('#55534f', 0.98), dark: solid('#2e2c29', 0.98), rope: solid('#6a5a3a'), bone: glow('#c4b898', '#3c3628'),
    lamp: lit('#ff9a2a', 2.6), wisp: lit('#6ae0a8', 1.8), witch: lit('#54e06a', 2.2),
    // what a rider must read at a gallop is faintly lit of its own, so dusk and mist do not swallow it
    rail: glow('#cfc3a2', '#4a4434'), rag: glow('#8a1c14', '#4a0c08'), grave: glow('#a8a498', '#38362e'),
  };
  // burning tar says leap, scattered bones say go round
  const paint = (c, opacity) => new THREE.MeshBasicMaterial({ color: col(c), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const TAR = paint('#0c0806', 0.95);
  const flameMat = lit('#ff6a12', 1.6), flameGeo = new THREE.ConeGeometry(0.13, 0.5, 5).translate(0, 0.25, 0);
  const halo = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#ffffffff');
    r.addColorStop(0.35, '#ffffff55');
    r.addColorStop(1, '#ffffff00');
    x.fillStyle = r;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const shine = (c, opacity) => ({ map: halo, color: col(c), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const HALO = { lamp: new THREE.SpriteMaterial(shine('#ff9a2a', 0.85)), witch: new THREE.SpriteMaterial(shine('#4ae060', 0.85)) };
  const MIST = new THREE.SpriteMaterial({ map: halo, color: col('#8a9a8c'), transparent: true, opacity: 0.22, depthWrite: false });
  const REED = glow('#a39468', '#33290f');
  const POOL = { lamp: new THREE.MeshBasicMaterial({ ...shine('#ff8a1a', 0.55), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), witch: new THREE.MeshBasicMaterial({ ...shine('#3ac850', 0.35), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }) };
  const poolGeo = new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2);
  const water = new THREE.MeshStandardMaterial({ color: col('#0b100a'), emissive: col('#030602'), roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.92 });
  const scum = new THREE.MeshBasicMaterial({ color: col('#1e2a10'), transparent: true, opacity: 0.9 });

  let overhead = null; // the start gibbet's beam and cages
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
  const peat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: col('#0e0a05'), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  function ribbon(br, lift) {
    const way = wayOf(br), half = way.half + 0.35, pos = [], rgb = [], idx = [];
    const across = 12, steps = Math.ceil(way.length / 0.5);
    const base = col('#4c3b26'), rut = col('#281c10'), moss = col('#22260f'), shade = new THREE.Color();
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
        const k = 0.84 + rough(i * 0.37, j * 1.91) * 0.32;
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
    // flints trodden into it
    const flint = solid('#4a4640', 0.95);
    for (let i = 0; i < way.length * 0.8; i++) {
      const g = stand(br, (i * 1.618 * 3.1) % way.length, (rough(i, 9) - 0.5) * 2 * way.half);
      part(g, new THREE.DodecahedronGeometry(0.04 + rough(i, 3) * 0.08), flint, 0, lift + 0.02, 0).rotation.set(i, i * 2, 0);
    }
  }
  /** Stones laid down both edges, close enough to read as two lines running on into the mist. */
  function kerbs(br) {
    const way = wayOf(br), side = way.half + 0.2, n = Math.floor(way.length / 0.85) * 2;
    const m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.19), br < 0 ? glow('#a89c7c', '#37301f') : glow('#6e9a62', '#1c3016'), n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const at = pointOn(way, (i >> 1) * 0.85, i % 2 ? side : -side), x = GALLOWS.x0 + at.x, y = GALLOWS.y0 + at.y;
      o.position.set(x, groundY(x, y) + 0.09, y);
      o.rotation.set(i, i * 2.3, i * 0.7);
      o.scale.set(1, 0.75, 1).multiplyScalar(0.75 + ((i * 7) % 5) * 0.12);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.frustumCulled = false;
    moor.add(m);
  }
  /** A flat mark on the ground from (s0, u0) to (s1, u1) of a way. */
  function mark(br, s0, s1, u0, u1, mat) {
    const way = wayOf(br), pos = [], idx = [], steps = Math.max(1, Math.ceil((s1 - s0) / 0.5)), across = Math.max(1, Math.ceil((u1 - u0) / 0.5));
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
      const at = pointOn(way, s0 + ((s1 - s0) * i) / steps, u0 + ((u1 - u0) * j) / across), x = GALLOWS.x0 + at.x, y = GALLOWS.y0 + at.y;
      pos.push(x, groundY(x, y) + 0.12, y);
    }
    for (let i = 0; i < steps; i++) for (let j = 0; j < across; j++) {
      const k = i * (across + 1) + j;
      idx.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    moor.add(new THREE.Mesh(geo, mat));
  }
  const fires = [];
  /** Tar poured across the way and set alight, just short of something to be leapt. */
  function leapLine(br, s, u0, u1) {
    mark(br, s - 1.2, s - 0.8, u0, u1, TAR);
    const way = wayOf(br), mid = pointOn(way, s - 1, (u0 + u1) / 2), cx = GALLOWS.x0 + mid.x, cy = GALLOWS.y0 + mid.y;
    const n = Math.max(2, Math.round((u1 - u0) / 0.3)), m = new THREE.InstancedMesh(flameGeo, flameMat, n), o = new THREE.Object3D();
    const base = groundY(cx, cy) + 0.1;
    for (let i = 0; i < n; i++) {
      const at = pointOn(way, s - 1 + Math.sin(i * 2.9) * 0.13, u0 + ((u1 - u0) * (i + 0.5)) / n);
      o.position.set(GALLOWS.x0 + at.x - cx, 0, GALLOWS.y0 + at.y - cy);
      o.rotation.set(Math.sin(i * 1.7) * 0.2, i, Math.cos(i * 2.3) * 0.2);
      o.scale.set(1, 0.55 + ((i * 7) % 5) * 0.2, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.position.set(cx, base, cy);
    m.frustumCulled = false;
    moor.add(m);
    fires.push(m);
    for (let u = u0 + 0.5; u < u1; u += 1.3) {
      const at = pointOn(way, s - 1, u), flare = new THREE.Sprite(HALO.lamp);
      flare.position.set(GALLOWS.x0 + at.x, base + 0.25, GALLOWS.y0 + at.y);
      flare.scale.setScalar(1.3);
      moor.add(flare);
    }
  }
  function hurdle(f) {
    const half = wayOf(f.br).half + 0.3, a = Math.max(-half, f.u0), b = Math.min(half, f.u1), width = b - a;
    const g = stand(f.br, f.s, (a + b) / 2);
    const posts = Math.max(2, Math.round(width / 1.1) + 1);
    leapLine(f.br, f.s, a, b);
    // a tall pole and red pennant at each end, seen well before the rails are
    for (const x of [-width / 2, width / 2]) {
      part(g, Cyl(0.06, 0.08, 2), MAT.oak, x, 1, 0);
      part(g, Box(0.5, 0.34, 0.04), MAT.rag, x + (x < 0 ? 0.28 : -0.28), 1.78, 0);
    }
    for (let i = 0; i < posts; i++) {
      const x = -width / 2 + (width * i) / (posts - 1);
      part(g, Cyl(0.08, 0.11, 0.95), MAT.oak, x, 0.45, 0).rotation.z = ((i % 3) - 1) * 0.07;
      part(g, new THREE.ConeGeometry(0.09, 0.2, 6), MAT.iron, x, 1.0, 0);
    }
    for (const [h, t] of [[0.3, 0.02], [0.54, -0.025], [0.76, 0.015]]) part(g, Box(width, h > 0.7 ? 0.16 : 0.1, 0.12), h > 0.7 ? MAT.rail : MAT.pale, 0, h, 0).rotation.z = t / Math.max(1, width / 3);
    // a pale rag on top, so it shows against the dusk
    for (let i = 0; i < width * 1.4; i++) part(g, Box(0.14, 0.2, 0.03), MAT.rag, -width / 2 + 0.3 + i * 0.72, 0.6, 0.07).rotation.z = ((i % 5) - 2) * 0.12;
  }
  function stoneAt(o) {
    const g = stand(o.br, o.s, o.u);
    // whoever did not go round it lies in front of it
    for (let i = 0; i < 11; i++) {
      const b = stand(o.br, o.s - 0.55 - ((i * 0.618) % 1) * 1.1, o.u + (((i * 0.387) % 1) - 0.5) * 1.7);
      if (i % 5 === 0) part(b, new THREE.SphereGeometry(0.14, 8, 6), MAT.bone, 0, 0.13, 0);
      else part(b, Box(0.07, 0.07, 0.44), MAT.bone, 0, 0.1, 0).rotation.y = i * 2.1;
    }
    part(g, Box(0.82, 1.35, 0.42), MAT.grave, 0, 0.6, 0).rotation.z = 0.08;
    part(g, Cyl(0.41, 0.41, 0.42, 10), MAT.grave, -0.055, 1.27, 0).rotation.x = Math.PI / 2;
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
    const rim = [];
    for (let u = a; u <= c; u += 0.3) rim.push([b.s0, u], [b.s1, u]);
    for (let s = b.s0; s <= b.s1; s += 0.3) rim.push([s, a], [s, c]);
    const blade = new THREE.ConeGeometry(0.035, 0.55, 4).translate(0, 0.27, 0), reeds = new THREE.InstancedMesh(blade, REED, rim.length * 3), o = new THREE.Object3D();
    rim.forEach(([s, u], i) => {
      for (let k = 0; k < 3; k++) {
        const at = pointOn(wayOf(b.br), s + Math.sin(i * 2.7 + k) * 0.18, u + Math.cos(i * 1.9 + k * 2) * 0.16), x = GALLOWS.x0 + at.x, y = GALLOWS.y0 + at.y;
        o.position.set(x, groundY(x, y) + 0.08, y);
        o.rotation.set(Math.sin(i + k * 2) * 0.35, 0, Math.cos(i * 3 + k) * 0.35);
        o.scale.setScalar(0.5 + ((i * 7 + k * 3) % 6) * 0.13);
        o.updateMatrix();
        reeds.setMatrixAt(i * 3 + k, o.matrix);
      }
    });
    reeds.frustumCulled = false;
    moor.add(reeds);
    for (let i = 0; i < (b.s1 - b.s0) * 0.8; i++) {
      const veil = new THREE.Sprite(MIST);
      stand(b.br, b.s0 + ((i * 0.618) % 1) * (b.s1 - b.s0), a + ((i * 0.387) % 1) * (c - a)).add(veil);
      veil.position.y = 0.35;
      veil.scale.set(2.4, 0.8, 1);
    }
    if (b.s1 - b.s0 < 4) leapLine(b.br, b.s0 - 0.2, a, c);
    for (let i = 0; i < (b.s1 - b.s0) * 4; i++) {
      const s = b.s0 + ((i * 0.618) % 1) * (b.s1 - b.s0), u = a + ((i * 0.387) % 1) * (c - a);
      const g = stand(b.br, s, u);
      if (i % 3) part(g, new THREE.CircleGeometry(0.16 + (i % 4) * 0.05, 7), scum, 0, 0.07, 0).rotation.x = -Math.PI / 2;
      else for (let k = 0; k < 4; k++) part(g, Box(0.025, 0.4 + k * 0.08, 0.025), MAT.rope, (k - 1.5) * 0.07, 0.2, ((k * 7) % 3) * 0.05).rotation.z = (k - 1.5) * 0.18;
    }
    for (const [fs, fu] of [[0.25, 0.3], [0.5, 0.75], [0.8, 0.45]]) wisps.push(part(stand(b.br, b.s0 + (b.s1 - b.s0) * fs, a + (c - a) * fu), new THREE.OctahedronGeometry(0.12), MAT.wisp, 0, 0.8, 0));
  }
  function lantern(g, x, y, z, kind = 'lamp') {
    part(g, Box(0.2, 0.05, 0.2), MAT.iron, x, y + 0.15, z);
    part(g, Box(0.16, 0.22, 0.16), MAT[kind], x, y, z);
    part(g, Box(0.2, 0.05, 0.2), MAT.iron, x, y - 0.14, z);
    const flare = new THREE.Sprite(HALO[kind]);
    flare.position.set(x, y, z);
    flare.scale.setScalar(1.5);
    const pool = new THREE.Mesh(poolGeo, POOL[kind]);
    pool.position.set(x, 0.14, z);
    g.add(flare, pool);
  }
  /** Lamps round the outside of every bend, so the turn shows before it is on the rider. */
  function bends() {
    for (let s = 4; s < MAIN.length - 2; s += 3.6) {
      const k = pointOn(MAIN, s + 1).k;
      if (Math.abs(k) < 0.055) continue;
      const g = stand(-1, s, (k > 0 ? -1 : 1) * (MAIN_HALF + 0.55));
      part(g, Cyl(0.06, 0.09, 1.5), MAT.oak, 0, 0.75, 0);
      lantern(g, 0, 1.62, 0);
    }
  }
  /** An iron gibbet cage, hung by its chain from (x, y, z). */
  function cage(g, x, y, z) {
    part(g, Box(0.05, 0.55, 0.05), MAT.iron, x, y - 0.27, z);
    for (let k = 0; k < 6; k++) part(g, Box(0.05, 0.95, 0.05), MAT.iron, x + Math.cos(k * 1.047) * 0.3, y - 1.02, z + Math.sin(k * 1.047) * 0.3);
    for (const h of [0.55, 1.5]) part(g, Cyl(0.34, 0.34, 0.06, 8), MAT.iron, x, y - h, z);
    part(g, new THREE.ConeGeometry(0.34, 0.25, 8), MAT.iron, x, y - 0.42, z);
  }
  /** Old gallows out on the moor, some with an empty cage and some broken down: the landmarks of the course. */
  function gallowsTrees() {
    [[1, 0.1, 1], [4, 0.8, 1], [9, 0.55, -1], [14, 0.6, -1], [18, 0.3, 1], [22, 0.15, -1]].forEach(([i, f, side], n) => {
      const g = stand(-1, MAIN.marks[i] + (MAIN.marks[i + 1] - MAIN.marks[i]) * f, side * (MAIN_HALF + 1));
      g.scale.setScalar(0.82);
      part(g, Box(0.9, 0.35, 0.9), MAT.dark, 0, 0.15, 0);
      // the arm reaches in toward the track (the group's +x is the rider's left)
      if (n % 3 === 1) {
        part(g, Box(0.34, 3.1, 0.34), MAT.oak, 0, 1.55, 0).rotation.z = side * 0.14;
        part(g, Box(1.1, 0.26, 0.26), MAT.oak, side * 0.3, 2.9, 0).rotation.z = -side * 0.5;
        part(g, Box(2.1, 0.26, 0.26), MAT.oak, side * 1.1, 0.25, -0.5).rotation.set(0, 0.5, side * 0.12);
      } else {
        part(g, Box(0.34, 4.2, 0.34), MAT.oak, 0, 2.1, 0);
        part(g, Box(1.9, 0.28, 0.28), MAT.oak, side * 0.85, 4.15, 0);
        part(g, Box(0.16, 1.3, 0.16), MAT.oak, side * 0.42, 3.7, 0).rotation.z = -side * 0.78;
        cage(g, side * 1.55, 4.05, 0);
      }
      lantern(g, -side * 0.05, 2.3, -0.3);
    });
  }
  /** The great gibbet the ride starts and ends under. */
  function arch() {
    const g = stand(-1, 0.01);
    const w = MAIN_HALF + 0.9;
    overhead = new THREE.Group();
    g.add(overhead);
    for (const s of [-1, 1]) {
      part(g, Box(0.38, 4.4, 0.38), MAT.oak, s * w, 2.2, 0);
      part(g, Box(0.8, 0.4, 0.8), MAT.dark, s * w, 0.2, 0);
      part(g, Box(0.18, 1.3, 0.18), MAT.oak, s * (w - 0.5), 3.85, 0).rotation.z = s * 0.75;
      lantern(g, s * (w - 0.45), 2.6, 0);
    }
    part(overhead, Box(w * 2 + 0.9, 0.34, 0.34), MAT.oak, 0, 4.4, 0);
    // an iron cage swinging from the beam, long empty
    for (const x of [-1.1, 1.3]) {
      part(overhead, Box(0.05, 0.6, 0.05), MAT.iron, x, 3.95, 0);
      for (let k = 0; k < 6; k++) part(overhead, Box(0.04, 0.8, 0.04), MAT.iron, x + Math.cos(k * 1.047) * 0.24, 3.25, Math.sin(k * 1.047) * 0.24);
      for (const h of [2.86, 3.25, 3.66]) part(overhead, Cyl(0.27, 0.27, 0.04, 8), MAT.iron, x, h, 0).visible = h !== 3.25;
      part(overhead, new THREE.SphereGeometry(0.12, 8, 6), MAT.bone, x, 3.0, 0);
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
      } else if (i % 3 === (u < 0 ? 0 : 2)) {
        part(g, Cyl(0.05, 0.08, 1.7), MAT.oak, 0, 0.85, 0);
        lantern(g, 0, 1.8, 0);
      } else part(g, Cyl(0.04, 0.07, 0.75), MAT.oak, 0, 0.36, 0).rotation.z = (((i * 5) % 7) - 3) * 0.05;
    }
  }
  /** A board at each fork, pointing the short way, and green witch-lamps to mark its mouth. */
  function signs() {
    SHORTCUTS.forEach((c, i) => {
      const g = stand(-1, c.a - 5, c.side * (MAIN_HALF - 0.2));
      part(g, Cyl(0.09, 0.12, 2.6), MAT.oak, 0, 1.3, 0);
      // the camera looks along +z of the group, so its right hand is -x
      const board = part(g, Box(1.6, 0.6, 0.08), MAT.rail, -c.side * 0.5, 2.25, 0);
      board.rotation.z = -c.side * 0.12;
      part(g, new THREE.ConeGeometry(0.44, 0.55, 3), MAT.rail, -c.side * 1.5, 2.37, 0).rotation.z = c.side * Math.PI / 2;
      part(g, new THREE.SphereGeometry(0.17, 8, 6), MAT.bone, 0, 2.75, 0);
      lantern(g, c.side * 0.35, 1.6, 0, 'witch');
      for (const s of [1, 5, 9]) for (const u of [-1, 1]) {
        const post = stand(i, s, u * (c.path.half + 0.45));
        part(post, Cyl(0.05, 0.08, 1.3), MAT.oak, 0, 0.65, 0);
        lantern(post, 0, 1.4, 0, 'witch');
      }
    });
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
    kerbs(-1);
    kerbs(0);
    kerbs(1);
    bends();
    gallowsTrees();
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
  const sparks = Array.from({ length: 90 }, () => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ ...shine('#ffffff', 0.9), blending: THREE.NormalBlending }));
    m.visible = false;
    scene.add(m);
    return { m, age: 1 };
  });
  let spark = 0;
  function trailAt(x, y, z, colour) {
    for (let i = 0; i < 2; i++) {
      const s = sparks[(spark = (spark + 1) % sparks.length)];
      s.age = 0;
      s.fresh = true;
      s.m.material.opacity = 0.9;
      s.m.visible = true;
      s.m.material.color.set(colour).convertSRGBToLinear();
      s.m.scale.setScalar(0.35 + Math.random() * 0.4);
      s.m.position.set(x + (Math.random() - 0.5) * 1.3, y + 0.15 + Math.random() * 0.35, z + (Math.random() - 0.5) * 1.3);
    }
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
      // the reins first, so a press counts from the last step drawn however slow the screen is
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
      // as many as the time that has passed calls for, strung back along the ground just covered
      for (let i = 0, n = colour ? Math.min(14, Math.max(1, Math.round(dt * 60))) : 0; i < n; i++) {
        const back = (r.v * dt * i) / n, x = run.x - Math.sin(run.heading) * back, z = run.y - Math.cos(run.heading) * back;
        trailAt(x, groundY(x, z), z, colour);
      }
    }
    // a game position is the corner of its square
    return { x: run.x - 0.5, y: run.y - 0.5, face: Math.atan2(at.tx, at.ty) + (hand.reins / REINS) * -0.18, yaw: run.heading + Math.PI, fx: Math.sin(run.heading), fy: Math.cos(run.heading), lift: run.lift, speed: r.v, riding: since >= 0 };
  }

  function frame(now, dt) {
    if (overhead) overhead.visible = !(run && run.ride.br < 0 && run.ride.s < 14);
    for (let i = 0; i < fires.length; i++) fires[i].scale.y = 1 + Math.sin(now / 90 + i * 3) * 0.16 + Math.sin(now / 37 + i) * 0.08;
    if (moor) wisps.forEach((w, i) => { w.position.y = 0.8 + Math.sin(now / 520 + i * 2) * 0.22; w.rotation.y = now / 700; });
    for (const s of sparks) if (s.m.visible) {
      if (s.fresh) { s.fresh = false; continue; }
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
    showResult(card, {
      seal: SEAL,
      over: 'Chronicle of the Gallows Run',
      headline: p.newBest ? 'NEW BEST' : 'FINISHED',
      title: p.rank === 1 ? 'First this week' : `Number ${p.rank} this week`,
      of: p.newMedal && medal ? `${medal.name} earned: its hoof-fire is yours.` : next ? `${next.name} wants under ${raceTime(next.ms)}.` : 'There is no finer medal.',
      rows: [['Time', raceTime(p.ms)], ['Your best this week', raceTime(p.best)], ['Leaps cleared', p.leaps], ['Stumbles', p.falls], ['Medal', medal ? medal.name : 'None']],
      button: 'Back to the Steward',
    });
    card.querySelector('button').addEventListener('click', talk);
  }
  function talk() {
    net.gallows('open');
    camp.classList.add('open');
    drawCamp();
  }

  return {
    get on() { return !!run; },
    /** For the browser check. */
    get state() { return run && { asked: run.reins.filter((r) => r[2]).length, ride: { ...run.ride }, ghost: ghost && { ...ghost.ride }, goIn: run.goAt - performance.now() }; },
    talk,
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
