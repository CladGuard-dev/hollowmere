/**
 * The warband on screen: the beasts themselves, the amber ring under the foe they are set on, the health strip
 * beside yours, and the orders (buttons to tap, keys Z X C V B N G, or the D-pad and its order wheel). It knows nothing of any arena, so
 * the open world can use it as it is. The server decides everything; this shows what it says and asks.
 */
import { WARBAND_UNITS } from '@hollowmere/shared';

const CSS = `
#wb-pips,#wb-orders,#wb-pad,#wb-wheel{display:none;position:absolute;z-index:4}
#wb-wheel{left:50%;top:38%;transform:translate(-50%,-50%);z-index:6;grid-template-columns:repeat(3,92px);gap:6px}
#wb-wheel.open{display:grid}
#wb-wheel button{min-height:56px;font-size:13px}
#wb-wheel button.pick{outline:3px solid #ffd27a}
body.warband #wb-pips{display:flex}
body.warband #wb-orders{display:flex}
/* out in the world the quick slots and orbs have the right hand side: the orders stand on the left */
body.warband-world #wb-orders{left:6px;right:auto}
body.warband-world #wb-pad{left:8px;right:auto}
body.warband[data-input=GAMEPAD] #wb-orders{display:none}
body.warband[data-input=GAMEPAD] #wb-pad{display:grid}
/* small pips beside the health orb: one bar to a beast */
#wb-pips{flex-direction:column;justify-content:center;gap:2px;min-height:34px}
#wb-pips .pip{width:30px;height:5px;border-radius:3px;border:1px solid #000;background:#140c08;overflow:hidden;box-shadow:0 0 0 1px #6a4e2a}
#wb-pips .pip i{display:block;height:100%;background:#7fb84a}
#wb-pips .pip.hurt i{background:#e07a30}
#wb-pips .pip.down{background:#5a1a12}
#wb-orders{right:6px;gap:6px}
#wb-orders button{width:46px;min-width:0;height:46px;min-height:0;padding:2px 0 1px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font:800 9px/1 Manrope,system-ui,sans-serif}
#wb-orders svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#wb-wheel button small{display:block;font:800 10px Manrope,system-ui,sans-serif;color:#ffe9b0}
#wb-pad{right:8px;bottom:44px;grid-template-columns:repeat(3,auto);gap:2px 5px;align-items:center;justify-items:center;padding:6px 8px;border-radius:10px;font:800 11px Manrope,system-ui,sans-serif;color:#f2e4c6;background:#140c08cc;border:1px solid #6a4e2a}
#wb-pad b{width:26px;height:26px;display:flex;align-items:center;justify-content:center;border-radius:5px;background:#3a2c1c;border:1px solid #8a6a3a;color:#ffd27a}
`;
const KEYS = { z: 'attack', x: 'hold', c: 'follow', v: 'stance', b: 'flank', n: 'scatter', g: 'allin' };
/** The three orders always to hand, and the button that opens the wheel for the rest. */
const ICONS = {
  attack: ['Attack', '<path d="M4 20l3-3m-1-3l4 4M9 15L20 4v4L12 17"/>'],
  hold: ['Hold', '<path d="M12 3l8 3v5c0 5-3.500 8-8 10-4.500-2-8-5-8-10V6z"/>'],
  follow: ['Follow', '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>'],
  wheel: ['Orders', '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.500"/><path d="M12 3.500v6M20.500 12h-6M12 20.500v-6M3.500 12h6"/>'],
};
/** The order wheel: up, right, down, left. */
const WHEEL = [['flank', 'Flank'], ['allin', 'All in'], ['scatter', 'Scatter'], ['stance', 'Stance']];
/* two of them borrow another creature's shape: [colour taken on, glow] */
const TINT = { cinder_wisp: [[2.2, 0.7, 0.2], [0.25, 0.07, 0]], cinder_imp: [[2.4, 0.35, 0.25], [0.3, 0.02, 0]], shadow_hound: [[0.3, 0.26, 0.42], [0.04, 0.02, 0.09]] };
const SIZE = { ash_wolf: 0.85, shadow_hound: 0.75, bone_golem: 0.62, cinder_imp: 0.8 };

/** A ring of short runes, drawn once. */
function runeTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  g.strokeStyle = '#ff9000';
  g.shadowColor = '#ff8a10';
  g.shadowBlur = 10;
  g.lineWidth = 13;
  for (const r of [116, 88]) (g.beginPath(), g.arc(0, 0, r, 0, Math.PI * 2), g.stroke());
  g.lineWidth = 9;
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate((i / 12) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, -116);
    g.lineTo(0, -96);
    g.moveTo(0, i % 3 ? -110 : -104);
    g.lineTo(i % 2 ? 9 : -9, i % 3 ? -99 : -114);
    g.stroke();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

export function createWarbandUI({ THREE, scene, net, view, creature, height, foeFigure, foes, chosen }) {
  const make = (tag, id) => {
    const el = document.createElement(tag);
    el.id = id;
    view.appendChild(el);
    return el;
  };
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const pips = make('div', 'wb-pips'), orders = make('div', 'wb-orders'), pad = make('div', 'wb-pad');
  pips.setAttribute('aria-label', 'Your warband');
  const wheel = make('div', 'wb-wheel');
  const padHint = (lb) => (pad.innerHTML = `<span>${lb ? 'Hold LB' : ''}</span><span>Attack</span><span></span><span></span><b>▲</b><span></span><span>Follow</span><b>◀</b><b>▶</b><span>Wheel</span><span></span><b>▼</b><span></span><span></span><span>Hold</span><span></span>`);
  let picked = -1;
  function showWheel(open) {
    wheel.classList.toggle('open', open && !!state);
    picked = -1;
    if (!open || !state) return;
    const at = [2, 6, 8, 4];
    const btn = (a, name, cell, sub = '') => `<button class="cru-btn" data-order="${a}" style="grid-area:${Math.ceil(cell / 3)}/${((cell - 1) % 3) + 1}">${name}${sub ? `<small>${sub}</small>` : ''}</button>`;
    const note = { allin: state.rest ? 'spent' : '', stance: state.stance.toLowerCase() };
    wheel.innerHTML = WHEEL.map(([a, name], i) => btn(a, name, at[i], note[a])).join('') + (state.world ? btn('dismiss', 'Send away', 5) : btn('close', 'Close', 5));
  }

  /** other players' warbands near by: owner -> (unit id -> figure). Their rings are pale blue, not yours */
  const others = new Map(), tinted = new Map();
  /** id -> what is drawn of that beast */
  const drawn = new Map();
  const bolts = [];
  /* yours stand on a round green ring; what is against you, on a red diamond: told apart by shape as well as colour */
  const markMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false, fog: false, toneMapped: false });
  const ringMat = () => new THREE.MeshBasicMaterial({ map: runeTexture(THREE), color: new THREE.Color(1.5, 0.75, 0.15), transparent: true, depthWrite: false, depthTest: false, fog: false });
  const boltMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a30').multiplyScalar(2) });
  const flat = (geo, color) => {
    const m = new THREE.Mesh(geo, markMat(color));
    m.rotation.x = -Math.PI / 2;
    m.raycast = () => {};
    scene.add(m);
    return m;
  };
  const marks = [], diamond = new THREE.RingGeometry(0.5, 0.64, 4);
  let state = null, ring = null, barKey = '', pipKey = '';

  const order = (a) => {
    if (a === 'wheel') return showWheel(!wheel.classList.contains('open'));
    if (a === 'close' || !state) return;
    const target = a === 'attack' ? chosen() : null;
    net.warband(a, target ? { n: target } : {});
  };
  orders.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    order(b.dataset.order);
  });
  wheel.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    showWheel(false);
    order(b.dataset.order);
  });
  addEventListener('keydown', (e) => {
    const a = KEYS[e.key.toLowerCase()];
    if (!a || !state || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || e.target?.isContentEditable) return;
    order(a);
  });

  function drawHud() {
    const key = JSON.stringify(state.units.map((u) => [u[1], u[4], u[5]]));
    if (key !== pipKey) {
      pipKey = key;
      pips.innerHTML = state.units.map(([, kind, , , hp, max]) => {
        const share = Math.round((hp / max) * 100);
        return `<div class="pip${hp ? (share < 40 ? ' hurt' : '') : ' down'}" role="meter" aria-label="${WARBAND_UNITS[kind].name}" aria-valuenow="${hp}" aria-valuemax="${max}"><i style="width:${share}%"></i></div>`;
      }).join('');
    }
    const bar = `${!!state.world}`;
    if (bar === barKey) return;
    barKey = bar;
    padHint(state.world);
    orders.innerHTML = Object.entries(ICONS).map(([a, [name, path]]) => `<button class="cru-btn${a === 'attack' ? ' on' : ''}" data-order="${a}" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>${name}</button>`).join('');
    place();
  }
  /* on a narrow screen the chat box takes the bottom corner, so the buttons stand above it */
  function place() {
    const chat = view.querySelector('#chat');
    /* measured from the chat box's own top, as a pad's button bar pushes the box up */
    const over = chat && view.clientWidth < chat.offsetWidth + 220;
    const above = over ? `${view.getBoundingClientRect().bottom - chat.getBoundingClientRect().top + 8}px` : null;
    orders.style.bottom = above ?? '10px';
    pad.style.bottom = above ?? '44px';
    /* beside the health orb, wherever the screen has put it */
    const box = view.getBoundingClientRect();
    const orbs = view.querySelector('#orbs')?.getBoundingClientRect();
    /* an arena has its own health bar in place of the orb */
    const panel = view.querySelector('#bst-top')?.getBoundingClientRect();
    if (orbs?.width) Object.assign(pips.style, { left: 'auto', right: `${Math.round(box.right - orbs.left + 5)}px`, top: `${Math.round(orbs.top - box.top)}px` });
    else if (panel?.width) Object.assign(pips.style, { right: 'auto', left: `${Math.round(panel.right - box.left + 5)}px`, top: `${Math.round(panel.bottom - box.top - 66)}px` });
  }
  addEventListener('resize', () => state && setTimeout(place, 200));
  view.querySelector('#chat') && new ResizeObserver(() => state && place()).observe(view.querySelector('#chat'));

  function undraw(id) {
    const v = drawn.get(id);
    if (v) scene.remove(v.r.g, v.mark);
    drawn.delete(id);
  }
  function figure(kind, x, y, ringColor) {
    const r = creature(WARBAND_UNITS[kind].look);
    if (SIZE[kind]) r.g.scale.multiplyScalar(SIZE[kind]);
    if (TINT[kind]) r.g.traverse((o) => {
      if (!o.material?.color) return;
      /* one recoloured material for each kind of the beast's own, however many of them there are */
      const key = `${kind}:${o.material.uuid}`;
      if (!tinted.has(key)) {
        const m = o.material.clone();
        m.color.multiply(new THREE.Color(...TINT[kind][0]));
        m.emissive?.setRGB(...TINT[kind][1]);
        tinted.set(key, m);
      }
      o.material = tinted.get(key);
    });
    /* a green ring under each, so that yours are never taken for theirs */
    const mark = flat(new THREE.RingGeometry(0.36, 0.48, 24), ringColor);
    r.g.traverse((o) => (o.raycast = () => {}));
    scene.add(r.g);
    return { r, mark, kind, x: x + 0.5, z: y + 0.5, tx: x, ty: y, up: 1, rot: 0, phase: 0 };
  }
  const add = ([id, kind, x, y]) => drawn.set(id, figure(kind, x, y, 0x22e022));

  function see(p) {
    let theirs = others.get(p.id);
    if (!theirs) others.set(p.id, (theirs = new Map()));
    for (const [id, kind, x, y, up] of p.units) {
      let v = theirs.get(id);
      if (!v) theirs.set(id, (v = figure(kind, x, y, 0x8fd3ff)));
      (v.tx = x), (v.ty = y), (v.up = up);
    }
    for (const [id, v] of theirs) if (!p.units.some((u) => u[0] === id)) (scene.remove(v.r.g, v.mark), theirs.delete(id));
    if (!theirs.size) others.delete(p.id);
  }

  /** One frame of a beast's figure: glided towards its square, turned the way it goes or to its foe. */
  function animate(v, id, x, y, up, foe, now, dt) {
    const dx = x + 0.5 - v.x, dz = y + 0.5 - v.z, far = Math.hypot(dx, dz);
    let moved = 0;
    if (far > 6) (v.x = x + 0.5), (v.z = y + 0.5);
    else if (far > 0.02) {
      /* a tile or two a tick, glided so that it arrives about as the next word does */
      moved = Math.min(far, Math.max(1.6, far * 1.7) * dt);
      v.x += (dx / far) * moved;
      v.z += (dz / far) * moved;
      v.rot = Math.atan2(dx, dz);
    }
    if (!moved && foe) v.rot = Math.atan2(foe.position.x - v.x, foe.position.z - v.z);
    const r = v.r, ground = height(v.x - 0.5, v.z - 0.5);
    r.g.position.set(v.x, ground + (r.float && up ? r.float * 0.6 + Math.sin(now / 420 + id) * 0.1 : 0), v.z);
    r.g.rotation.set(0, v.rot, up ? 0 : Math.PI / 2);
    v.phase += moved * 2.4;
    if (r.legs?.length === 4) r.legs.forEach((l, i) => (l.rotation.x = moved ? Math.sin(v.phase * 2.5 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : 0));
    if (r.orbit) r.orbit.rotation.y = now / 650;
    if (r.core) r.core.scale.setScalar(1 + Math.sin(now / 170) * 0.15);
    v.mark.position.set(v.x, ground + 0.07, v.z);
  }

  function clear() {
    for (const id of [...drawn.keys()]) undraw(id);
    for (const b of bolts.splice(0)) scene.remove(b.m);
    for (const m of marks) m.visible = false;
    if (ring) ring.visible = false;
    state = null;
    barKey = pipKey = '';
    showWheel(false);
    document.body.classList.remove('warband', 'warband-world');
  }

  return {
    get on() { return !!state; },
    /** For the loading-time shader build (warm.js). */
    samples() {
      return [markMat(0x22e022), ringMat(), boltMat()].map((m) => new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), m));
    },
    get state() { return state; },
    /** Out in the world, as against lent in an arena: the pad keeps its usual buttons there. */
    get world() { return !!state?.world; },
    wheel: showWheel,
    /** The wheel as the right stick leans: up, right, down, left. */
    lean(x, y) {
      if (Math.hypot(x, y) < 0.5) return;
      picked = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y < 0 ? 0 : 2;
      [...wheel.children].forEach((b, i) => b.classList.toggle('pick', i === picked));
    },
    /** D-pad Right let go: the order leaned at, or none. */
    release() {
      const at = picked;
      if (at >= 0) (showWheel(false), order(WHEEL[at][0]));
    },
    get ringed() { return ring?.visible ? { at: ring.position.toArray().map((n) => Math.round(n * 10) / 10), foe: state.target } : { foe: state?.target ?? 0, drawn: !!(state?.target && foeFigure(state.target)) }; },
    order,
    packet(p) {
      if (p.t === 'wbsee') return see(p), true;
      if (p.t !== 'warband') return false;
      if (!p.units.length) return clear(), true;
      state = p;
      document.body.classList.add('warband');
      document.body.classList.toggle('warband-world', !!p.world);
      for (const u of p.units) if (!drawn.has(u[0])) add(u);
      for (const id of [...drawn.keys()]) if (!p.units.some((u) => u[0] === id)) undraw(id);
      for (const [unit, foe] of p.blows) {
        const v = drawn.get(unit), to = foeFigure(foe);
        if (!to || !v || WARBAND_UNITS[v.kind].archetype !== 'SUPPORT') continue;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), boltMat());
        const from = v.r.g.position.clone();
        from.y += 0.3;
        scene.add(m);
        bolts.push({ m, from, to: to.position.clone().setY(to.position.y + 0.9), at: performance.now() });
      }
      drawHud();
      place();
      return true;
    },
    frame(now, dt) {
      for (const theirs of others.values()) for (const [id, v] of theirs) animate(v, id, v.tx, v.ty, v.up, null, now, dt);
      if (!state) return;
      for (const [id, , x, y, hp, , , target] of state.units) {
        const v = drawn.get(id);
        if (v) animate(v, id, x, y, hp, target ? foeFigure(target) : null, now, dt);
      }
      const against = foes();
      while (marks.length < against.length) marks.push(flat(diamond, 0xf01808));
      marks.forEach((m, i) => {
        const f = against[i];
        m.visible = !!f;
        if (f) m.position.set(f.position.x, height(f.position.x - 0.5, f.position.z - 0.5) + 0.08, f.position.z);
      });
      const on = state.target ? foeFigure(state.target) : null;
      if (on && !ring) {
        ring = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), ringMat());
        ring.renderOrder = 5; /* it must be seen behind a barricade or under a crowd */
        ring.rotation.x = -Math.PI / 2;
        ring.raycast = () => {};
        scene.add(ring);
      }
      if (ring) ring.visible = !!on;
      if (on) {
        ring.position.set(on.position.x, height(on.position.x - 0.5, on.position.z - 0.5) + 0.09, on.position.z);
        ring.rotation.z = now / 1400;
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i], k = (now - b.at) / 280;
        if (k >= 1) (scene.remove(b.m), bolts.splice(i, 1));
        else b.m.position.lerpVectors(b.from, b.to, Math.max(0, k));
      }
    },
    reset() {
      clear();
      for (const theirs of others.values()) for (const v of theirs.values()) scene.remove(v.r.g, v.mark);
      others.clear();
    },
    get seen() { return [...others.values()].reduce((n, m) => n + m.size, 0); },
  };
}
