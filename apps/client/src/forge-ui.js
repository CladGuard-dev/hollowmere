/**
 * The Forge War on screen: the muster panel, the two yards and their engines, the shots between them, the
 * gates coming down, what you are carrying and the race card. The server decides everything; this only shows
 * what it says and asks.
 */
import { FORGEWAR_NPC, FORGE_CARRY, FORGE_GATE_HITS, FORGE_GOOD_NAMES, FORGE_HP, FORGE_RIVAL_NAME, FORGE_SHOP, FORGE_SIDES, FORGE_STATION_LABEL, FORGE_WEAPONS } from '@hollowmere/shared';
import { FORGEWAR, FORGE_YARDS, WORLD_W as WIDTH } from '@hollowmere/world';
import { MARK, SEAL, SHOP_ART } from './forge-art.js';
import { showCamp, showResult, veil } from './minigame-ui.js';

const CSS = `
body.fw #orbs,body.fw #track,body.fw #dwbadge,body.fw #exposure,body.fw #wardbadge,body.fw #emoteslots,body.fw #emotebtn{display:none!important}
body.fw #side{display:none!important}
body.fw #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.fw #mini,body.fw #compass,body.fw #chat{z-index:3}
#fw-top,#fw-bar,#fw-leave{display:none;position:absolute;z-index:4}
body.fw #fw-top,body.fw #fw-leave{display:block}body.fw #fw-bar{display:flex}
#fw-top{left:8px;top:8px;width:236px;max-width:calc(100% - 124px);padding:6px 9px 8px;border-radius:10px;pointer-events:none}
#fw-top .clock{display:flex;justify-content:space-between;font:700 13px Cinzel,serif;color:#f0cf8e;font-variant-numeric:tabular-nums}
#fw-top .yard{margin-top:6px;border-left:3px solid var(--c);padding-left:7px}
#fw-top .yard b{display:flex;justify-content:space-between;gap:4px;font:700 12.5px Cinzel,serif;color:var(--t);white-space:nowrap}
#fw-top .yard small{display:block;font:700 11.5px/1.3 Manrope,system-ui,sans-serif;color:#d8cab0}
.fw-pips{display:inline-flex;gap:2px;align-items:center}.fw-pips i{width:8px;height:11px;border-radius:2px 2px 0 0;background:#c9b89a;border:1px solid #000}.fw-pips i.gone{background:#3a1c12}
.fw-meter{position:relative;height:9px;margin-top:2px;border-radius:4px;background:#000a;border:1px solid #000;overflow:hidden}
.fw-meter i{position:absolute;left:0;top:0;bottom:0;background:var(--c)}
.fw-hp{height:15px;margin-top:8px}.fw-hp i{background:linear-gradient(#d0483a,#8a2018)}
.fw-hp em{position:absolute;inset:0;text-align:center;font:800 10.5px/13px Manrope,system-ui,sans-serif;text-shadow:0 1px 2px #000}
#fw-bar{right:6px;bottom:10px;flex-direction:column;align-items:flex-end;gap:5px;max-width:calc(100% - 12px)}
#fw-bar .line{display:flex;gap:5px;justify-content:flex-end;flex-wrap:wrap}
.fw-chip{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:50px;min-height:42px;padding:2px 4px;border-radius:8px;border:1px solid #5a4426;background:#140e09e6;font:700 10.5px/1.1 Manrope,system-ui,sans-serif;color:#b8a888}
.fw-chip b{font:800 16px/1.1 Manrope,system-ui,sans-serif;color:#ffe9b0}.fw-chip.none{opacity:.45}.fw-chip.full{border-color:#ffb04a}
#fw-bar button{min-width:112px;min-height:48px}
#fw-leave{right:8px;top:128px;min-height:34px;padding:3px 10px;font-size:12px}
#fw-job{position:absolute;left:50%;bottom:36%;transform:translateX(-50%);width:150px;z-index:3;display:none;pointer-events:none;text-align:center;font:800 12px Manrope,system-ui,sans-serif;color:#ffe9b0;text-shadow:0 1px 3px #000}
#fw-job .fw-meter{height:11px}#fw-job .fw-meter i{background:linear-gradient(#ffd070,#c86a14)}
#fw-shout{position:absolute;left:0;right:0;top:27%;z-index:3;padding:9px 12px;text-align:center;pointer-events:none;opacity:0;transition:opacity .25s;background:linear-gradient(90deg,#0000,#120804f0 14%,#120804f0 86%,#0000);font:700 20px/1.25 Cinzel,serif;letter-spacing:.08em;color:#ffcf8a;text-shadow:0 2px 4px #000}
#fw-shout small{display:block;font:700 12.5px Manrope,system-ui,sans-serif;letter-spacing:.02em;color:#e8d8bc}
#fw-shout.on{opacity:1}
#fw-flash{position:absolute;inset:0;pointer-events:none;z-index:2;opacity:0;background:radial-gradient(circle,#ffb04acc,#8a2a0a55 60%,#0000)}
@media(max-width:820px){#fw-bar button{min-width:96px;min-height:46px}.fw-chip{min-width:44px}#fw-top{width:208px}}
`;

const COL = [{ css: '#c8461c', text: '#ff9a6a', three: 0xc8461c }, { css: '#4a7390', text: '#a8cbe6', three: 0x4a7390 }];
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function createForgeUI({ atWork, THREE, scene, net, view, esc, groundY, me, where, sfx, streamer, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'fw-css').textContent = CSS;
  // the shared veil brings the minigames' styles with it, which the screen over there uses too
  const camp = veil('fw-camp'), card = veil('fw-end'), sure = veil('fw-sure');
  const top = make(view, 'div', 'fw-top', 'cru-wood');
  const bar = make(view, 'div', 'fw-bar');
  const job = make(view, 'div', 'fw-job');
  const shout = make(view, 'div', 'fw-shout');
  const flash = make(view, 'div', 'fw-flash');
  const leaveBtn = make(view, 'button', 'fw-leave', 'cru-btn red');
  leaveBtn.textContent = 'Leave';
  sure.innerHTML = `<div class="cru-card cru-wood" role="alertdialog" aria-modal="true"><h2>Leave the race?</h2>
    <p>You go back to the muster with your own things. Your yard fights on without you, and you earn no Forge Marks.</p>
    <div class="cru-btns"><button class="cru-btn" data-no>Stay</button><button class="cru-btn red" data-yes>Leave</button></div></div>`;
  leaveBtn.onclick = () => sure.classList.add('open');
  sure.querySelector('[data-no]').onclick = () => sure.classList.remove('open');
  sure.querySelector('[data-yes]').onclick = () => { sure.classList.remove('open'); net.forge('forfeit'); };

  let state = null, campState = null, barKey = '', shoutT = 0, gear = null;
  const piles = new Set(), spent = new Map();

  /* ----- the muster ----- */

  function drawCamp() {
    const c = campState;
    if (!c) return;
    const waiting = c.busy ? 'A race is being run. Yours follows it.' : c.countdown && c.queued ? `You go over in <b>${c.countdown}</b> seconds.` : '';
    const queue = (q, label) => ({ label: c.queued === q ? 'Stand down' : label, on: c.queued === q, press: () => net.forge(c.queued === q ? 'leave' : q === 'war' ? 'join' : 'rival') });
    showCamp(camp, {
      name: 'The Forge War',
      sub: ['MINIGAME', `${esc(FORGEWAR_NPC.name)}, ${esc(FORGEWAR_NPC.title)}`, `War: <b>${c.war}</b> of ${c.min} waiting`],
      say: 'Two yards, one moor. Mine it, smelt it, hammer it, and build something that breaks their gate before theirs breaks yours.',
      note: `Everyone goes over equal. Your own things stay behind, safe. No experience is paid for anything done there.<br><br><b>War</b> is two yards of players. <b>Race</b> is one to three of you against the ${esc(FORGE_RIVAL_NAME)}, a yard worked by the computer, not by players.${waiting ? `<br><br><b>${waiting}</b>` : ''}`,
      buttons: [queue('war', 'Join war'), queue('rival', 'Race computer')],
      purse: { icon: MARK, text: `${c.marks} Forge Marks` },
      sections: [{ title: 'Yard colours', rows: FORGE_SHOP.map((s) => {
        const owned = c.owned.includes(s.id);
        return { icon: SHOP_ART[s.id], name: s.name, line: s.line, button: { label: owned ? 'Replace' : `${s.marks} Marks`, off: !owned && c.marks < s.marks, press: () => net.forge('buy', { arg: s.id }) } };
      }) }],
    });
  }

  /* ----- the screen over there ----- */

  const sideName = (s) => (state.rival && s === 1 ? FORGE_RIVAL_NAME : FORGE_SIDES[s]);
  const built = (y) => y.timber >= y.needT && y.fittings >= y.needF;
  function yardLine(s) {
    const y = state.yards[s], done = built(y);
    const words = y.wind ? 'WINDING THE ARM' : y.loaded ? 'LOADED' : done ? `Needs a shot (${y.shotBars} iron)` : `Timber ${y.timber}/${y.needT} · Fittings ${y.fittings}/${y.needF}`;
    const pips = Array.from({ length: FORGE_GATE_HITS }, (_, i) => `<i class="${i >= FORGE_GATE_HITS - y.struck ? 'gone' : ''}"></i>`).join('');
    return `<div class="yard" style="--c:${COL[s].css};--t:${COL[s].text}"><b><span>${esc(state.rival && s === 1 ? 'Rival (computer)' : FORGE_SIDES[s])}${s === state.side ? ' (you)' : ''}</span><span class="fw-pips" title="Gate">${pips}</span></b>
      <small>${words}</small><div class="fw-meter"><i style="width:${Math.min(100, Math.round((100 * (y.timber + y.fittings)) / (y.needT + y.needF)))}%"></i></div></div>`;
  }
  function drawTop() {
    const s = state;
    top.innerHTML = `<div class="clock"><span>${s.horn ? `THE HORN IN ${s.horn}` : 'THE FORGE WAR'}</span><span>${clock(s.secs)}</span></div>
      ${yardLine(s.side)}${yardLine(s.side ? 0 : 1)}
      <div class="fw-meter fw-hp"><i style="width:${Math.max(0, (s.hp / FORGE_HP) * 100)}%"></i><em>${s.down ? `Waking in ${s.down}` : `${s.hp} / ${FORGE_HP}`}</em></div>`;
  }
  function drawBar() {
    const s = state, key = JSON.stringify([s.carry, s.weapon]);
    if (key === barKey) return;
    barKey = key;
    const chips = Object.keys(FORGE_GOOD_NAMES).map((g) => `<span class="fw-chip${s.carry[g] ? '' : ' none'}${s.carry[g] >= FORGE_CARRY[g] ? ' full' : ''}"><b>${s.carry[g]}</b>${FORGE_GOOD_NAMES[g]}</span>`).join('');
    const w = FORGE_WEAPONS[s.weapon];
    bar.innerHTML = `<div class="line">${chips}</div><button class="cru-btn" data-swap>${w.name}<br><small style="font:600 10.5px Manrope,system-ui">tap to swap</small></button>`;
    place();
  }
  function place() {
    const chat = view.querySelector('#chat');
    if (!chat) return;
    bar.style.bottom = view.clientWidth < chat.offsetWidth + 330 ? `${chat.offsetHeight + 18}px` : '10px';
  }
  addEventListener('resize', () => state && setTimeout(place, 200));
  view.querySelector('#chat') && new ResizeObserver(() => state && place()).observe(view.querySelector('#chat'));
  bar.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-swap]')) return;
    e.preventDefault();
    net.forge('swap');
  });
  function call(words, small = '') {
    shout.innerHTML = `${esc(words)}${small ? `<small>${esc(small)}</small>` : ''}`;
    shout.classList.add('on');
    clearTimeout(shoutT);
    shoutT = setTimeout(() => shout.classList.remove('on'), 2600);
  }
  let jobAt = null;
  const JOB = { ore: 'Mining', star: 'Mining star-iron', timber: 'Cutting', furnace: 'Smelting', anvil: 'Hammering', engine: 'Working the engine', pile: 'Gathering up' };
  function drawJob() {
    const j = state.job;
    job.style.display = j ? 'block' : 'none';
    if (!j) return (jobAt = null);
    const [k, n, of] = j;
    if (!jobAt || jobAt.k !== k || jobAt.n !== n) jobAt = { k, n };
    const words = k === 'engine' && of >= 8 ? (state.yards[state.side].wind ? 'Winding the arm' : 'Wrecking their engine') : JOB[k] || 'Working';
    job.innerHTML = `${words}<div class="fw-meter"><i style="width:${Math.min(100, (n / of) * 100)}%;transition:width .6s linear"></i></div>`;
  }

  /* ----- things in the yards ----- */

  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  const solid = (c, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: lin(c), roughness: rough, metalness: metal });
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k) });
  const M = {
    oak: solid('#4a3018'), dkoak: solid('#2a1a0e'), plank: solid('#5e3f22'), iron: solid('#2a2a30', 0.42, 0.75), stud: solid('#8a8a92', 0.35, 0.8),
    stone: solid('#6a5c4c', 0.95), dkstone: solid('#40362c', 0.95), soot: solid('#141210', 1), ore: solid('#7a4a30', 0.6, 0.3), oreLit: lit('#d08040', 1.3),
    star: lit('#7ab8e0', 2), coal: lit('#ff6a1a', 2.4), glow: lit('#ffa030', 3), rope: solid('#8a7650'), shot: lit('#ff7a20', 3), shotCore: solid('#1c1c20', 0.3, 0.9),
    cloth: [solid('#7a1e10'), solid('#243e52')], ghost: new THREE.MeshBasicMaterial({ color: lin('#d8b878'), transparent: true, opacity: 0.09, depthWrite: false }),
  };
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const part = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  /** A group whose meshes stay their own, so that they can be moved after the chunk is built. */
  const loose = (g) => (g.traverse((c) => (c.userData.dyn = true)), g);

  const engines = new Map(); // side -> what moves on that yard's engine
  const gates = new Map();   // side -> the gate's pieces
  const seams = new Map();   // tile -> a star seam's glint
  const hash = (a, b) => (Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1;

  /* the engine: a great stone-thrower, raised a piece at a time. It throws along +x. */
  function buildEngine(g) {
    const pieces = [], add = (kind, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, to = g) => {
      const m = part(to, geo, mat, x, y, z, rx, ry, rz);
      pieces.push({ m, kind, mat });
      return m;
    };
    // the bed: two great sills and three cross beams
    for (const z of [-0.85, 0.85]) add('t', Box(3, 0.26, 0.28), M.oak, 0, 0.16, z);
    for (const x of [-1.2, 0, 1.2]) add('t', Box(0.26, 0.22, 2), M.dkoak, x, 0.36, 0);
    // two A-frames
    for (const z of [-0.72, 0.72]) {
      add('t', Box(0.22, 2.4, 0.22), M.plank, 0.5, 1.4, z, 0, 0, 0.36);
      add('t', Box(0.22, 2.4, 0.22), M.plank, -0.4, 1.4, z, 0, 0, -0.36);
      add('t', Box(0.95, 0.16, 0.16), M.oak, 0.05, 1.35, z);
    }
    add('f', Cyl(0.1, 0.1, 1.9, 10), M.iron, 0.05, 2.5, 0, Math.PI / 2);
    for (const z of [-0.85, 0.85]) add('f', Box(0.3, 0.3, 0.12), M.stud, 0.05, 2.5, z);
    // wheels
    for (const x of [-1.25, 1.25]) for (const z of [-1.06, 1.06]) {
      add('f', new THREE.TorusGeometry(0.36, 0.07, 6, 16), M.iron, x, 0.38, z);
      add('f', Box(0.62, 0.07, 0.07), M.oak, x, 0.38, z);
      add('f', Box(0.07, 0.62, 0.07), M.oak, x, 0.38, z);
    }
    // the throwing arm turns about the axle: long end back, weight forward
    const arm = new THREE.Group();
    arm.position.set(0.05, 2.5, 0);
    g.add(arm);
    add('t', Box(3.1, 0.2, 0.2), M.plank, -0.75, 0, 0, 0, 0, 0, arm);
    for (const x of [-1.7, -0.9, 0.45]) add('f', Box(0.14, 0.27, 0.27), M.iron, x, 0, 0, 0, 0, 0, arm);
    const weight = new THREE.Group();
    weight.position.set(0.85, 0, 0);
    arm.add(weight);
    add('f', Box(0.7, 0.65, 0.85), M.dkstone, 0, -0.55, 0, 0, 0, 0, weight);
    add('f', Box(0.76, 0.1, 0.91), M.iron, 0, -0.35, 0, 0, 0, 0, weight);
    add('f', Box(0.76, 0.1, 0.91), M.iron, 0, -0.75, 0, 0, 0, 0, weight);
    for (const z of [-0.3, 0.3]) add('f', Box(0.05, 0.5, 0.05), M.iron, 0, -0.1, z, 0, 0, 0, weight);
    // the sling and its shot
    const sling = new THREE.Group();
    sling.position.set(-2.3, 0, 0);
    arm.add(sling);
    add('f', Box(0.03, 0.55, 0.03), M.rope, 0, -0.27, 0, 0, 0, 0, sling);
    const ball = new THREE.Group();
    part(ball, new THREE.IcosahedronGeometry(0.26, 1), M.shotCore);
    part(ball, new THREE.IcosahedronGeometry(0.29, 0), lit('#ff6a14', 1.6)).material.wireframe = true;
    ball.position.set(0, -0.6, 0);
    ball.visible = false;
    sling.add(ball);
    // winch and lamp
    add('f', Cyl(0.16, 0.16, 1.5, 8), M.dkoak, -1.2, 0.72, 0, Math.PI / 2);
    for (const z of [-0.8, 0.8]) add('f', new THREE.TorusGeometry(0.22, 0.035, 5, 10), M.iron, -1.2, 0.72, z);
    loose(g);
    return { g, arm, weight, ball, pieces, angle: 0.55, throwT: 0 };
  }
  /** Shows as much of the engine as has been built; the rest stands as a faint shape of what is coming. */
  function raise(e, timber, fittings, loaded) {
    const count = { t: 0, f: 0 }, seen = { t: 0, f: 0 };
    for (const p of e.pieces) count[p.kind]++;
    for (const p of e.pieces) {
      const k = p.kind === 't' ? timber : fittings, here = seen[p.kind]++ < Math.round(k * count[p.kind]);
      p.m.material = here ? p.mat : M.ghost;
      p.m.castShadow = here;
    }
    e.ball.visible = loaded;
  }

  function buildGate(g, s) {
    // towers either side of the two doors; the doors run north to south across tiles -2..2
    const pieces = [], standing = [], add = (geo, mat, x, y, z, keep = false, rx = 0, ry = 0, rz = 0) => {
      const m = part(g, geo, mat, x, y, z, rx, ry, rz);
      if (!keep) pieces.push({ m, home: m.position.clone(), rot: m.rotation.clone(), v: new THREE.Vector3(), spin: new THREE.Vector3() });
      else standing.push(m);
      return m;
    };
    for (const z of [-2, 2]) {
      add(Box(1.3, 3.4, 1), M.stone, 0, 1.7, z, true);
      add(Box(1.5, 0.3, 1.2), M.dkstone, 0, 3.5, z, true);
      for (const [a, b] of [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4]]) add(Box(0.32, 0.45, 0.32), M.stone, a, 3.86, z + b);
      add(Box(0.04, 1.2, 0.5), M.cloth[s], s ? -0.68 : 0.68, 2.3, z, true);
      add(Box(0.2, 0.26, 0.2), M.glow, s ? -0.72 : 0.72, 3.15, z, true);
    }
    for (let z = -1.3; z <= 1.31; z += 0.29) add(Box(0.3, 2.75, 0.27), Math.round((z + 1.3) / 0.29) % 2 ? M.plank : M.oak, 0, 1.38, z);
    for (const y of [0.5, 1.5, 2.4]) {
      add(Box(0.38, 0.16, 2.9), M.iron, 0, y, 0);
      for (let z = -1.2; z <= 1.21; z += 0.48) for (const x of [-0.21, 0.21]) add(Box(0.06, 0.08, 0.08), M.stud, x, y, z);
    }
    add(Box(1.1, 0.45, 3), M.dkstone, 0, 3.05, 0);
    for (let z = -1.2; z <= 1.21; z += 0.6) add(Box(0.9, 0.4, 0.3), M.stone, 0, 3.46, z);
    const fires = [];
    for (let k = 0; k < FORGE_GATE_HITS; k++) {
      const f = new THREE.Group();
      f.position.set((k % 2 ? 0.24 : -0.24), 0.5 + (k * 0.53) % 2, -1 + (k * 0.97) % 2);
      for (const [c, w, h] of [['#ff5a10', 0.5, 0.8], ['#ffc050', 0.24, 0.42]]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: new THREE.Color(c), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
        sp.center.set(0.5, 0.1);
        sp.scale.set(w, h, 1);
        sp.userData = { w, h };
        sp.raycast = () => {};
        f.add(sp);
      }
      f.visible = false;
      g.add(f);
      fires.push(f);
    }
    loose(g);
    return { g, pieces, standing, wreckage: null, fires, struck: 0, fall: 0 };
  }
  /* ----- what is left when a gate comes down ----- */

  /** A box knocked out of true: the same corner is always moved the same way, so it stays whole. */
  function jagged(w, h, d, rough, seg = 2) {
    const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = (k) => hash(Math.round(x * 90) + k, Math.round(y * 90) * 3 + Math.round(z * 90)) % 1;
      p.setXYZ(i, x + n(1) * rough, y + n(2) * rough, z + n(3) * rough);
    }
    geo.computeVertexNormals();
    return geo;
  }
  let shapes = null;
  const broken = () => (shapes ??= {
    // lumps of dressed stone, long splinters of the doors, and the stumps of the two towers
    stone: [jagged(0.5, 0.32, 0.38, 0.11), jagged(0.3, 0.24, 0.28, 0.09), jagged(0.66, 0.24, 0.4, 0.12)],
    wood: [jagged(0.16, 1.35, 0.13, 0.13, 3), jagged(0.12, 0.85, 0.1, 0.1, 3), jagged(0.2, 0.55, 0.09, 0.1, 3)],
    stump: jagged(1.3, 1.5, 1, 0.24, 4),
    grit: jagged(0.11, 0.08, 0.09, 0.05, 1),
    splinter: jagged(0.035, 0.26, 0.035, 0.03, 1),
  });
  function collapse(gate) {
    const B = broken(), wreck = new THREE.Group(), loose_ = [], flames = [];
    gate.g.add(wreck);
    for (const m of gate.standing) m.visible = false;
    for (const p of gate.pieces) p.m.visible = false;
    const fling = (geo, mat, x, y, z, i, lift = 1) => {
      const m = part(wreck, geo, mat, x, y, z, hash(i, 3) * 3, hash(i, 5) * 3, hash(i, 7) * 3);
      m.userData.dyn = true;
      // thrown inward, away from the side the shot came from, and spread along the wall
      const inward = gate.side ? 1 : -1, r = (k) => Math.abs(hash(i, k) % 1);
      loose_.push({ m, rest: 0.08 + r(12) * 0.3, v: new THREE.Vector3(inward * (r(1) * 3.4 - 0.9), (1 + r(2) * 4) * lift, (r(4) - 0.5) * 3.2), spin: new THREE.Vector3(r(8) * 7 - 3.5, r(9) * 4 - 2, r(11) * 7 - 3.5) });
    };
    let n = 0;
    for (const z of [-2, 2]) {
      const stump = part(wreck, B.stump, M.stone, 0, 0.7, z, 0, z * 0.11, z * 0.035);
      stump.userData.dyn = true;
      for (let k = 0; k < 9; k++) fling(B.stone[n % 3], k % 3 ? M.stone : M.dkstone, ((n % 3) - 1) * 0.4, 1.6 + (k % 4) * 0.55, z + ((k % 2) - 0.5) * 0.6, ++n);
    }
    for (let k = 0; k < 14; k++) fling(B.stone[n % 3], k % 2 ? M.stone : M.dkstone, 0, 3.1, -1.4 + (k % 7) * 0.47, ++n, 0.7);
    for (let k = 0; k < 36; k++) fling(B.wood[n % 3], [M.plank, M.oak, M.dkoak][k % 3], 0, 0.4 + (k % 5) * 0.55, -1.35 + (k % 9) * 0.34, ++n, 0.9);
    // the iron bands go with them
    for (let k = 0; k < 6; k++) fling(Box(0.09, 0.09, 1.3), M.iron, 0, 0.5 + (k % 3), k % 2 ? 0.7 : -0.7, ++n);
    // and what will burn, burns
    for (const [x, z, k] of [[-0.5, -1.4, 1], [0.4, -0.4, 1.5], [-0.3, 0.7, 1.15], [0.5, 1.6, 0.8]]) {
      for (const [c, w, h] of [['#ff3a08', 0.8, 1.15], ['#ff9a20', 0.42, 0.7]]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: new THREE.Color(c), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
        sp.center.set(0.5, 0.1);
        sp.position.set(x, 0.1, z);
        sp.userData = { w: w * k * 1.5, h: h * k * 1.5, dyn: true };
        sp.raycast = () => {};
        wreck.add(sp);
        flames.push(sp);
      }
    }
    gate.wreckage = { g: wreck, loose: loose_, flames };
  }
  function rebuild(gate) {
    if (gate.wreckage) gate.g.remove(gate.wreckage.g);
    gate.wreckage = null;
    gate.fall = 0;
    for (const m of gate.standing) m.visible = true;
    for (const p of gate.pieces) p.m.position.copy(p.home), p.m.rotation.copy(p.rot), (p.m.visible = true);
  }
  function damage(gate, struck) {
    if (struck === gate.struck) return;
    const down = struck >= FORGE_GATE_HITS;
    if (struck < gate.struck || (gate.fall && !down)) rebuild(gate);
    gate.struck = struck;
    gate.fires.forEach((f, k) => (f.visible = k < struck && !down));
    // each strike knocks planks off and sets the rest askew
    gate.pieces.forEach((p, i) => {
      if (down) return;
      const r = Math.abs(hash(i, 3)), r2 = Math.abs(hash(i, 7));
      p.m.visible = !(r < struck * 0.045);
      p.m.rotation.z = p.rot.z + (r2 - 0.5) * struck * 0.045;
      p.m.rotation.x = p.rot.x + (r - 0.5) * struck * 0.03;
    });
    if (down && !gate.fall) {
      gate.fall = performance.now();
      collapse(gate);
      const c = at(FORGE_YARDS[gate.side].gate, 1.2);
      for (const z of [-2, -0.7, 0.7, 2]) burst(c.x, c.y + Math.abs(z) * 0.4, c.z + z, 30, 1.5);
    }
  }

  let flameT = null;
  function flameTex() {
    if (flameT) return flameT;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 96;
    const x = c.getContext('2d');
    x.filter = 'blur(5px)';
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(32, 8);
    x.bezierCurveTo(36, 30, 56, 46, 52, 68);
    x.bezierCurveTo(48, 92, 16, 92, 12, 68);
    x.bezierCurveTo(10, 48, 24, 40, 32, 8);
    x.fill();
    return (flameT = new THREE.CanvasTexture(c));
  }

  /** Builds one of the Forge War's things (object type 'fw') into the group `g`. */
  function thing(o, tile, g, emit) {
    const u = g.userData;
    /* living flames: the game flickers these, gives them a halo and a glow, and lights the ground near them */
    const flames = (x, y, z, k = 1) => {
      u.fl ??= [];
      u.flames ??= [];
      for (const [c, w, h] of [['#ff3a08', 0.56, 0.82], ['#ff8a14', 0.34, 0.56], ['#ffb040', 0.17, 0.3]]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: new THREE.Color(c), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
        sp.center.set(0.5, 0.1);
        sp.position.set(x, y, z);
        sp.scale.set(w * k, h * k, 1);
        sp.raycast = () => {};
        sp.userData.dyn = true;
        g.add(sp);
        u.flames.push([sp, w * k, h * k, x]);
      }
      u.anim = 1;
      u.fire = 1;
    };
    const torch = (x, z) => {
      part(g, Cyl(0.035, 0.05, 1.7, 6), M.dkoak, x, 0.85, z);
      part(g, Cyl(0.11, 0.06, 0.16, 7), M.iron, x, 1.74, z);
      flames(x, 1.78, z, 0.7);
    };
    /* a name board over each place of work, so the yard can be read at a glance */
    const lx = (tile % WIDTH) - FORGEWAR.x0;
    const sign = (words, y) => {
      // one board for each cluster of seams or stacks, not one apiece
      if ((words === 'ORE' || words === 'TIMBER') && lx !== 7 && lx !== 56) return;
      const sp = new THREE.Sprite(signMat(words));
      sp.position.set(0, y, 0);
      sp.scale.set(1.5, 0.375, 1);
      sp.raycast = () => {};
      sp.userData.dyn = true;
      g.add(sp);
    };
    const s = o.s;
    const rock = (x, z, r, mat = M.stone) => part(g, new THREE.DodecahedronGeometry(r, 0), mat, x, r * 0.6, z, x * 3, z * 5);
    if (o.k === 'engine') {
      const inner = new THREE.Group();
      g.add(inner);
      // the muster shows one standing finished
      if (o.s === undefined) {
        const e = buildEngine(inner);
        raise(e, 1, 1, true);
        inner.scale.setScalar(0.62);
        return;
      }
      inner.rotation.y = s ? Math.PI : 0;
      const e = buildEngine(inner);
      engines.set(s, e);
      inner.updateMatrixWorld(true);
      sign('ENGINE', 4.3);
      const y = state?.yards[s];
      raise(e, y ? y.timber / y.needT : 0, y ? y.fittings / y.needF : 0, !!y?.loaded);
    } else if (o.k === 'gate') {
      const gate = buildGate(g, s);
      gate.side = s;
      gates.set(s, gate);
      if (state) damage(gate, state.yards[s].struck);
    } else if (o.k === 'wall') {
      for (let i = 0; i < 4; i++) {
        const z = -0.375 + i * 0.25, h = 1.75 + Math.abs(hash(tile, i)) * 0.3;
        part(g, Cyl(0.13, 0.15, h, 7), i % 2 ? M.oak : M.dkoak, 0, h / 2, z);
        part(g, new THREE.ConeGeometry(0.13, 0.28, 7), M.dkoak, 0, h + 0.13, z);
      }
      part(g, Box(0.34, 0.14, 1), M.iron, 0, 1.2, 0);
    } else if (o.k === 'ore' || o.k === 'star') {
      const star = o.k === 'star';
      rock(0, 0, 0.42, star ? M.dkstone : M.stone);
      rock(0.3, 0.2, 0.24, star ? M.soot : M.dkstone);
      rock(-0.28, 0.24, 0.2);
      const vein = new THREE.Group();
      g.add(vein);
      sign(star ? 'STAR-IRON' : 'ORE', 1.6);
      if (!star) torch(-0.42, -0.36), emit?.(1.9, 0.12);
      for (const [x, y, z, k] of [[0.05, 0.55, 0.22, 1], [-0.22, 0.42, 0.14, 0.7], [0.26, 0.34, 0.3, 0.8], [-0.02, 0.62, -0.1, 0.9]]) part(vein, new THREE.OctahedronGeometry(0.11 * k), star ? M.star : M.oreLit, x, y, z, x * 4, y * 3);
      if (star) {
        for (let i = 0; i < 3; i++) part(vein, new THREE.ConeGeometry(0.07, 0.5, 5), M.star, -0.15 + i * 0.16, 0.72, -0.08 + i * 0.05, 0, 0, 0.35 - i * 0.3);
        seams.set(tile, vein);
        loose(vein);
      }
    } else if (o.k === 'timber') {
      sign('TIMBER', 1.6);
      torch(-0.46, -0.4);
      for (const [a, h] of [[-0.24, 0.14], [0, 0.14], [0.24, 0.14], [-0.12, 0.36], [0.12, 0.36], [0, 0.58]]) {
        part(g, Cyl(0.12, 0.12, 0.9, 8), M.oak, a, h, 0, Math.PI / 2);
        part(g, Cyl(0.09, 0.09, 0.92, 8), M.plank, a, h, 0, Math.PI / 2);
      }
      part(g, Box(0.06, 0.45, 0.06), M.dkoak, 0.42, 0.25, 0.3, 0, 0, -0.5);
      part(g, Box(0.2, 0.14, 0.05), M.iron, 0.52, 0.43, 0.3, 0, 0, -0.5);
    } else if (o.k === 'furnace') {
      part(g, Box(1.05, 0.8, 0.95), M.stone, 0, 0.4, 0);
      part(g, Cyl(0.36, 0.55, 0.9, 8), M.dkstone, 0, 1.25, 0);
      part(g, Cyl(0.2, 0.26, 0.7, 8), M.soot, 0, 2, 0);
      part(g, Box(0.5, 0.36, 0.06), M.soot, 0, 0.36, 0.48);
      part(g, Box(0.38, 0.22, 0.07), M.coal, 0, 0.32, 0.49);
      for (const y of [0.78, 1.65]) part(g, Cyl(y > 1 ? 0.38 : 0.57, y > 1 ? 0.38 : 0.57, 0.09, 8), M.iron, 0, y, 0);
      part(g, Box(0.12, 0.12, 0.12), M.glow, 0, 2.4, 0);
      // the mouth of it roars, the stack smokes, and the light spills out across the yard
      flames(-0.11, 0.2, 0.53, 0.55);
      flames(0.11, 0.2, 0.53, 0.55);
      flames(0, 2.3, 0, 0.7);
      torch(-0.46, 0.42);
      emit?.(2.7, 0.7);
      sign('FURNACE', 3.25);
    } else if (o.k === 'anvil') {
      sign('ANVIL', 3.1);
      // a forge pan of live coals beside the anvil
      part(g, Cyl(0.24, 0.18, 0.2, 8), M.iron, 0.3, 0.42, 0.38);
      part(g, Cyl(0.04, 0.05, 0.34, 6), M.iron, 0.3, 0.17, 0.38);
      part(g, Cyl(0.19, 0.19, 0.05, 8), M.coal, 0.3, 0.53, 0.38);
      flames(0.3, 0.54, 0.38, 0.55);
      emit?.(1.1, 0.2);
      part(g, Cyl(0.26, 0.32, 0.45, 9), M.dkoak, 0, 0.22, 0);
      part(g, Box(0.22, 0.16, 0.2), M.iron, 0, 0.53, 0);
      part(g, Box(0.66, 0.15, 0.28), M.iron, 0, 0.68, 0);
      part(g, new THREE.ConeGeometry(0.09, 0.3, 7), M.iron, 0.47, 0.68, 0, 0, 0, -Math.PI / 2);
      part(g, Box(0.34, 0.06, 0.09), M.coal, -0.04, 0.78, 0, 0, 0.3);
      part(g, Box(0.07, 0.5, 0.07), M.oak, -0.44, 0.3, 0.2, 0, 0, 0.35);
      part(g, Box(0.24, 0.13, 0.13), M.stud, -0.53, 0.54, 0.2, 0, 0, 0.35);
      part(g, Box(0.5, 0.34, 0.5), M.plank, 0.6, 0.17, -0.45, 0, 0.4);
      for (let i = 0; i < 3; i++) part(g, Box(0.09, 0.3, 0.09), M.stud, 0.5 + i * 0.1, 0.45, -0.45, 0, 0.4, (i - 1) * 0.3);
    } else if (o.k === 'hearth') {
      part(g, Cyl(0.6, 0.68, 0.22, 10), M.dkstone, 0, 0.11, 0);
      for (let i = 0; i < 8; i++) rock(Math.cos(i * 0.79) * 0.52, Math.sin(i * 0.79) * 0.52, 0.14);
      for (let i = 0; i < 3; i++) part(g, Cyl(0.07, 0.07, 0.8, 6), M.dkoak, 0, 0.3, 0, 0, i * 1.05, 1.25);
      part(g, new THREE.ConeGeometry(0.22, 0.6, 7), M.coal, 0, 0.55, 0);
      part(g, new THREE.ConeGeometry(0.11, 0.42, 7), M.glow, 0.02, 0.55, 0.03);
      flames(0, 0.3, 0, 1.5);
      emit?.(1.4, 0.45);
    } else if (o.k === 'banner') {
      part(g, Cyl(0.05, 0.07, 2.9, 7), M.dkoak, 0, 1.45, 0);
      part(g, Box(0.08, 0.08, 0.95), M.iron, 0, 2.78, 0);
      part(g, Box(0.04, 1.25, 0.8), M.cloth[s], 0.05, 2.12, 0);
      for (const z of [-0.28, 0, 0.28]) part(g, new THREE.ConeGeometry(0.13, 0.34, 4), M.cloth[s], 0.05, 1.35, z, Math.PI, 0.78);
      part(g, new THREE.OctahedronGeometry(0.17), s ? M.stud : M.glow, 0.09, 2.25, 0);
      part(g, new THREE.OctahedronGeometry(0.09), M.stud, 0, 3, 0);
    } else if (o.k === 'brazier') {
      for (const [x, z] of [[-0.2, -0.16], [0.2, -0.16], [0, 0.24]]) part(g, Box(0.07, 0.8, 0.07), M.iron, x, 0.4, z, z * 0.4, 0, -x * 0.4);
      part(g, Cyl(0.36, 0.22, 0.26, 9), M.iron, 0, 0.88, 0);
      part(g, Cyl(0.3, 0.3, 0.06, 9), M.coal, 0, 1.0, 0);
      flames(0, 1.0, 0, 1.35);
      emit?.(1.7, 0.35);
    } else if (o.k === 'rubble') {
      rock(0, 0, 0.46, M.dkstone);
      rock(0.34, -0.2, 0.28);
      rock(-0.3, 0.26, 0.3);
      part(g, Box(0.9, 0.11, 0.12), M.soot, 0.05, 0.62, 0.05, 0.3, 0.7, 0.5);
    }
    // 'stake' and 'gatepost' are only footings: the engine and the gate are drawn from their middles
  }

  const signs = new Map();
  function signMat(words) {
    let mat = signs.get(words);
    if (mat) return mat;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.font = '700 34px Cinzel, Georgia, serif';
    const w = Math.min(248, x.measureText(words).width + 34);
    x.fillStyle = '#140d08e6';
    x.fillRect(128 - w / 2, 8, w, 48);
    x.strokeStyle = '#a8813f';
    x.lineWidth = 3;
    x.strokeRect(128 - w / 2 + 2, 10, w - 4, 44);
    x.fillStyle = '#ffd99a';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(words, 128, 34);
    const map = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding !== undefined) map.encoding = THREE.sRGBEncoding;
    signs.set(words, (mat = new THREE.SpriteMaterial({ map, toneMapped: false, depthWrite: false, transparent: true })));
    return mat;
  }

  /* ----- shots, sparks and the camera ----- */

  const shots = [], bits = [];
  const bitGeo = Box(0.035, 0.035, 0.035);
  // a soft round puff, so that dust billows and does not sit there in squares
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const pen = puff.getContext('2d'), soft = pen.createRadialGradient(32, 32, 2, 32, 32, 31);
  soft.addColorStop(0, '#fffc');
  soft.addColorStop(0.55, '#fff6');
  soft.addColorStop(1, '#fff0');
  pen.fillStyle = soft;
  pen.fillRect(0, 0, 64, 64);
  const dust = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(puff), color: 0x6a5440, transparent: true, opacity: 0.6, depthWrite: false });
  const ember = lit('#ff6a14', 2.2); // sparks and burning splinters
  function burst(x, y, z, n, big = 1) {
    for (let i = 0; i < n; i++) {
      const hot = i % 3;
      const m = new THREE.Mesh(hot === 1 ? bitGeo : i % 2 ? broken().splinter : broken().grit, hot === 1 ? ember : i % 2 ? M.plank : M.stone);
      m.position.set(x, y, z);
      m.scale.setScalar((0.6 + Math.random() * 1.6) * big);
      scene.add(m);
      bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 6 * big, (Math.random() - 0.5) * 6), life: 0.7 + Math.random(), age: 0 });
    }
    for (let i = 0; i < 6 * big; i++) {
      const sp = new THREE.Sprite(dust.clone());
      sp.position.set(x + (Math.random() - 0.5) * 2, y * Math.random(), z + (Math.random() - 0.5) * 3 * big);
      sp.raycast = () => {};
      scene.add(sp);
      bits.push({ m: sp, v: new THREE.Vector3((Math.random() - 0.5), 0.5 + Math.random(), (Math.random() - 0.5)), life: 1.4 + Math.random(), age: 0, puff: 1.2 * big });
    }
  }
  const at = (spot, up) => new THREE.Vector3(spot.x + 0.5, groundY(spot.x + 0.5, spot.y + 0.5) + up, spot.y + 0.5);
  let watch = null, shake = 0;
  function launch(from, ticks) {
    const e = engines.get(from);
    if (e) e.throwT = performance.now();
    const m = new THREE.Group();
    part(m, new THREE.IcosahedronGeometry(0.34, 1), M.shotCore);
    part(m, new THREE.IcosahedronGeometry(0.4, 0), lit('#ff7a20', 3)).material.wireframe = true;
    const tail = [];
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: new THREE.Color(i < 5 ? '#ffd070' : '#ff5a10'), transparent: true, opacity: 0.85 - i * 0.05, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(0.9 - i * 0.045);
      sp.raycast = () => {};
      scene.add(sp);
      tail.push(sp);
    }
    const a = at(FORGE_YARDS[from].engine, 3.4), b = at(FORGE_YARDS[from ? 0 : 1].gate, 1.8);
    m.position.copy(a);
    for (const sp of tail) sp.position.copy(a);
    scene.add(m);
    const dur = ticks * 600;
    shots.push({ m, tail, a, b, t0: performance.now(), dur });
    watch = { shot: shots[shots.length - 1], until: performance.now() + dur + 1500 };
    sfx?.crack?.();
  }
  const along = (s, k) => new THREE.Vector3().lerpVectors(s.a, s.b, k).add(new THREE.Vector3(0, Math.sin(Math.PI * Math.min(1, k)) * 6, 0));

  let last = performance.now();
  function frame() {
    // falling masonry keeps to the clock even where frames are slow, or it would hang in the air
    const now = performance.now(), slow = Math.min(0.2, (now - last) / 1000), dt = Math.min(0.05, slow), t = now / 1000;
    last = now;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], k = (now - s.t0) / s.dur;
      if (k >= 1) {
        scene.remove(s.m);
        for (const sp of s.tail) scene.remove(sp);
        shots.splice(i, 1);
        burst(s.b.x, s.b.y, s.b.z, 60);
        shake = 1;
        flash.animate?.([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420 });
        sfx?.boom?.();
        continue;
      }
      s.m.position.copy(along(s, k));
      s.m.rotation.x += dt * 9;
      s.tail.forEach((sp, n) => sp.position.copy(along(s, Math.max(0, k - (n + 1) * 0.018))));
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.age += dt;
      if (b.age > b.life) { scene.remove(b.m); bits.splice(i, 1); continue; }
      b.m.position.addScaledVector(b.v, dt);
      if (b.puff) b.m.scale.setScalar(b.puff * (0.4 + b.age)), (b.m.material.opacity = 0.55 * (1 - b.age / b.life));
      else b.v.y -= 11 * dt, b.m.rotation.x += dt * 8, b.m.rotation.z += dt * 6;
    }
    for (const [s, e] of engines) {
      const y = state?.yards[s];
      // at rest the long end is down; winding drags it lower; loosing whips it over the top
      let want = y?.loaded ? 0.62 : 0.5;
      if (y?.wind) want = 0.78;
      const since = (now - e.throwT) / 1000;
      if (e.throwT && since < 1.6) want = since < 0.22 ? 0.78 - (since / 0.22) * 2.1 : -1.32 + Math.max(0, since - 0.6) * 1.8;
      e.angle += (want - e.angle) * Math.min(1, dt * (e.throwT && since < 0.3 ? 40 : y?.wind ? 1.6 : 5));
      e.arm.rotation.z = e.angle;
      e.weight.rotation.z = -e.angle;
    }
    for (const [s, gate] of gates) {
      for (const f of gate.fires) if (f.visible) f.children.forEach((sp, k) => sp.scale.set(sp.userData.w * (1 + Math.sin(t * 9 + k + s) * 0.12), sp.userData.h * (1 + Math.sin(t * 13 + k * 2 + f.position.z) * 0.18), 1));
      if (!gate.fall || !gate.wreckage) continue;
      const age = (now - gate.fall) / 1000;
      gate.wreckage.flames.forEach((sp, k) => sp.scale.set(sp.userData.w * (1 + Math.sin(t * 9 + k) * 0.12), sp.userData.h * (1 + Math.sin(t * 13 + k * 2) * 0.2), 1));
      for (const p of gate.wreckage.loose) {
        if (p.m.position.y <= p.rest && p.v.y < 0) continue;
        p.v.y -= 9 * slow;
        p.m.position.addScaledVector(p.v, slow);
        p.m.rotation.x += p.spin.x * slow;
        p.m.rotation.z += p.spin.z * slow;
        if (p.m.position.y < p.rest) p.m.position.y = p.rest;
      }
      if (age < 1.6 && Math.random() < dt * 9) {
        const c = at(FORGE_YARDS[s].gate, 1);
        burst(c.x + (Math.random() - 0.5), c.y, c.z + (Math.random() - 0.5) * 4, 6, 0.7);
        shake = Math.max(shake, 0.6);
      }
    }
    for (const [tile, vein] of seams) {
      const until = spent.get(tile);
      vein.visible = !until || now > until;
    }
    rings();
    for (const [tile, m] of pileMeshes) m.children[2].rotation.y = t * 2 + tile;
    shake *= Math.exp(-dt * 3.2);
    // your own work bar stays out of the way while the camera is elsewhere
    job.style.visibility = watch ? 'hidden' : '';
  }

  /* each yard's colour on the ground under its people */
  const ringPool = new Map();
  const ringGeo = new THREE.RingGeometry(0.34, 0.5, 20);
  const ringMat = COL.map((c) => new THREE.MeshBasicMaterial({ color: lin(c.css).multiplyScalar(1.8), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  function rings() {
    const seen = new Set();
    for (const [id, side] of state?.crews ?? []) {
      const p = where(id);
      if (!p) continue;
      let r = ringPool.get(id);
      if (!r) {
        r = new THREE.Mesh(ringGeo, ringMat[side]);
        r.rotation.x = -Math.PI / 2;
        ringPool.set(id, r);
        scene.add(r);
      }
      r.material = ringMat[side];
      r.position.set(p[0], groundY(p[0], p[1]) + 0.07, p[1]);
      seen.add(id);
    }
    for (const [id, r] of ringPool) if (!seen.has(id)) scene.remove(r), ringPool.delete(id);
  }

  const pileMeshes = new Map();
  function syncPiles(width) {
    for (const [tile, m] of pileMeshes) if (!piles.has(tile)) scene.remove(m), pileMeshes.delete(tile);
    for (const tile of piles) {
      if (pileMeshes.has(tile)) continue;
      const g = new THREE.Group(), spot = { x: tile % width, y: Math.floor(tile / width) };
      part(g, new THREE.SphereGeometry(0.24, 9, 7), M.rope, 0, 0.18, 0).scale.y = 0.75;
      part(g, Box(0.5, 0.09, 0.09), M.plank, 0.1, 0.06, 0.2, 0, 0.6);
      part(g, new THREE.OctahedronGeometry(0.1), M.glow, 0, 0.6, 0);
      g.position.copy(at(spot, 0));
      scene.add(g);
      pileMeshes.set(tile, g);
    }
  }

  /* everyone at a station is shown swinging the right tool for it */
  const AT_WORK = { ore: ['mining', 'pickaxe'], star: ['mining', 'pickaxe'], timber: ['woodcutting', 'axe'], furnace: ['smithing'], wind: ['smithing'], anvil: ['forging', 'hammer'], wreck: ['forging', 'hammer'] };
  let workers = [];
  function showWork(width) {
    const jobs = state?.jobs ?? [], now = [];
    for (const [id, k, tile] of jobs) {
      const how = AT_WORK[k], at = where(id);
      if (!how || !at) continue;
      // the engine is worked from two tiles off: they face the near side of it
      const near = (v, from) => Math.max(from - 1, Math.min(from + 1, v));
      atWork(id, { skill: how[0], tool: how[1] ? `belt:${how[1]}:3` : null, x: near(tile % width, Math.floor(at[0])), y: near(Math.floor(tile / width), Math.floor(at[1])) });
      now.push(id);
    }
    for (const id of workers) if (!now.includes(id)) atWork(id, null);
    workers = now;
  }

  function redraw() {
    drawTop();
    drawBar();
    drawJob();
    for (const [s, e] of engines) {
      const y = state.yards[s];
      raise(e, y.timber / y.needT, y.fittings / y.needF, y.loaded);
    }
    for (const [s, gate] of gates) damage(gate, state.yards[s].struck);
  }
  function leave() {
    if (!state) return;
    state = null;
    showWork(1);
    gear = null;
    barKey = '';
    watch = null;
    document.body.classList.remove('fw');
    sure.classList.remove('open');
    shout.classList.remove('on');
    job.style.display = 'none';
    piles.clear();
    spent.clear();
    syncPiles(1);
    for (const e of engines.values()) raise(e, 0, 0, false);
    for (const g of gates.values()) damage(g, 0);
    rings();
    onLeave();
  }

  /* ----- the race card ----- */

  function showEnd(p) {
    const head = { won: 'VICTORY', lost: 'DEFEAT', drawn: 'A DRAWN FIELD', left: 'YOU LEFT THE FIELD' }[p.result];
    const theirs = p.side ? 0 : 1;
    const foe = p.rival && theirs === 1 ? FORGE_RIVAL_NAME : `the ${FORGE_SIDES[theirs]}`;
    const why = p.how === 'gate' ? (p.result === 'won' ? `The gate of ${foe} is down` : 'Your gate is down') : p.how === 'time' ? 'The last horn sounded' : p.result === 'won' ? 'The other yard quit the field' : '';
    const rows = [['Strikes on their gate', `${p.struck[theirs]} / ${FORGE_GATE_HITS}`], ['Strikes on yours', `${p.struck[p.side]} / ${FORGE_GATE_HITS}`], ['Time', clock(p.seconds)], ...p.rows, ['Forge Marks', `+${p.marks}`]];
    showResult(card, {
      seal: SEAL, over: 'Chronicle of the Forge War', headline: esc(FORGE_SIDES[p.side].toUpperCase()), title: head,
      of: `${esc(why)}${p.rival && p.how !== 'gate' ? ` • against the ${esc(FORGE_RIVAL_NAME)}` : ''}`,
      rows: rows.map(([k, v]) => [esc(k), v]), button: 'Back to the muster',
    });
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    /** What the server has dressed you in over there. */
    get gear() { return state ? gear : null; },
    thing,
    frame,
    /** Where the camera should look instead of at you, while a shot is in the air or a gate is falling. */
    cam() {
      if (!state || !watch) return null;
      const now = performance.now();
      if (now > watch.until) return (watch = null);
      const s = watch.shot;
      if (!s) return watch.at;
      const k = Math.min(1, (now - s.t0) / s.dur), p = along(s, k);
      return { x: p.x, y: groundY(p.x, p.z) + (p.y - groundY(p.x, p.z)) * 0.35, z: p.z };
    },
    /** How hard the screen is shaking. */
    get shake() { return shake; },
    /** A press anywhere gives the camera back. */
    look() { watch = null; },
    talk() {
      net.forge('open');
      camp.classList.add('open');
      drawCamp();
    },
    /** A press on one of the yard's things. */
    tap(o, tile) {
      if (!state) return;
      // the footings and gateposts answer for what they hold up
      net.forge('use', { n: tile });
    },
    label(o) {
      return FORGE_STATION_LABEL[o.k] || (o.k === 'stake' ? 'Work the engine' : o.k === 'gatepost' ? 'Look at the gate' : 'Examine');
    },
    pileAt(tile) {
      if (!piles.has(tile)) return false;
      net.forge('use', { n: tile });
      return true;
    },
    /** Their people can be fought; your own cannot. */
    foe(id) {
      return !!state?.crews.some(([who, side]) => who === id && side !== state.side);
    },
    packet(p, myId, width) {
      // the server's colours arrive just before the first word of the race
      if (p.t === 'gear' && p.id === myId) {
        gear = p.eq;
        return false;
      }
      if (p.t === 'fwcamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'fw') {
        if (!p.on) return leave(), true;
        const first = !state;
        state = p;
        if (first) {
          camp.classList.remove('open');
          card.classList.remove('open');
          document.body.classList.add('fw');
          onEnter(p.side);
          call(p.side ? 'THE CROW YARD' : 'THE CINDER YARD', p.rival ? `Against the ${FORGE_RIVAL_NAME}` : 'Mine, smith and break their gate');
        }
        redraw();
        showWork(width);
        return true;
      }
      if (p.t === 'fwfx') {
        if (!state) return true;
        const mine = p.side === state.side;
        if (p.k === 'shot') launch(p.side, p.ticks), call(mine ? 'YOUR ENGINE LOOSES' : 'INCOMING', mine ? '' : `${sideName(p.side)} has fired`);
        else if (p.k === 'strike') call(mine ? 'YOUR GATE IS STRUCK' : 'A HIT', `${FORGE_GATE_HITS - p.n} more will bring ${mine ? 'it' : 'their gate'} down`);
        else if (p.k === 'fall') {
          call('THE GATE FALLS', mine ? 'Yours is broken' : 'Theirs is broken');
          watch = { at: at(FORGE_YARDS[p.side].gate, 0.5), until: performance.now() + 6500 };
        } else if (p.k === 'built') call(mine ? 'YOUR ENGINE STANDS' : 'THEIR ENGINE STANDS'), sfx?.wildIn?.();
        else if (p.k === 'wreck') {
          call(mine ? 'YOUR ENGINE IS WRECKED' : 'ENGINE WRECKED');
          const c = at(FORGE_YARDS[p.side].engine, 1.2);
          burst(c.x, c.y, c.z, 30, 0.8);
        } else if (p.k === 'spent') spent.set(p.tile, performance.now() + p.ticks * 600);
        return true;
      }
      if (p.t === 'fwpiles') {
        piles.clear();
        for (const t of p.tiles) piles.add(t);
        syncPiles(width);
        return true;
      }
      if (p.t === 'fwend') return showEnd(p), true;
      return false;
    },
    /** The little map, already turned and scaled to tiles. */
    mini(mg) {
      if (!state) return;
      for (const s of [0, 1]) {
        const y = FORGE_YARDS[s];
        mg.fillStyle = COL[s].css;
        mg.fillRect(y.engine.x - 1, y.engine.y - 1, 3, 3);
        mg.fillRect(y.gate.x, y.gate.y - 2, 1, 5);
      }
      for (const [id, side] of state.crews) {
        const p = where(id);
        if (!p) continue;
        mg.fillStyle = COL[side].text;
        mg.fillRect(p[0] - 0.8, p[1] - 0.8, 1.6, 1.6);
      }
    },
    /** For the little map's pointer: their engine. */
    aim() {
      if (!state) return null;
      const e = FORGE_YARDS[state.side ? 0 : 1].engine;
      return [e.x, e.y, COL[state.side ? 0 : 1].text];
    },
    reset() {
      leave();
      camp.classList.remove('open');
      card.classList.remove('open');
      campState = null;
    },
  };
}
