/**
 * The Black Convoy on screen: Wagonmaster Hesk's yard panel, the wagon and its wheels, the raiders, the
 * counters worn on the road and the card at the end of it. The server decides everything; this only shows
 * what it says and asks. The camp panel and the card are the minigames' shared ones (minigame-ui.js).
 */
import { CONVOY_NPC, CONVOY_ROLES, CONVOY_SHOP, RAIDERS } from '@hollowmere/shared';
import { planConvoy } from '@hollowmere/world';
import { showCamp, showResult, veil } from './minigame-ui.js';
import { makeTransit } from './models/transit.js';

const CSS = `
#cvy-top,#cvy-bar,#cvy-leave,#cvy-call{display:none;position:absolute;z-index:4}
body.cvy #cvy-top,body.cvy #cvy-leave{display:block}body.cvy #cvy-bar{display:flex}
body.cvy #orbs,body.cvy #track,body.cvy #dwbadge,body.cvy #exposure,body.cvy #wardbadge,body.cvy #emoteslots,body.cvy #emotebtn{display:none!important}
body.cvy #side{display:none!important}
body.cvy #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.cvy #mini,body.cvy #compass,body.cvy #chat{z-index:3}
#cvy-top{left:8px;top:8px;width:min(230px,calc(100% - 128px));box-sizing:border-box;padding:6px 10px 8px;border-radius:10px;pointer-events:none}
#cvy-top b{display:block;font:700 14px/1.25 Cinzel,serif;color:#f0cf8e;letter-spacing:.04em}
.cvy-meter{position:relative;height:15px;margin-top:4px;border-radius:5px;background:#000a;border:1px solid #000;overflow:hidden}
.cvy-meter i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#b8842c,#70480e)}
.cvy-meter.hp i{background:linear-gradient(#d0483a,#8a2018)}
.cvy-meter em{position:absolute;inset:0;text-align:center;font:800 10.5px/14px Manrope,system-ui,sans-serif;text-shadow:0 1px 2px #000;white-space:nowrap}
.cvy-wheels{display:flex;justify-content:space-between;margin-top:6px}
.cvy-wheel{width:40px;text-align:center;font:800 10.5px/1.2 Manrope,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.cvy-wheel svg{display:block;width:30px;height:30px;margin:0 auto 1px}
.cvy-wheel.bad{color:#ff7a5c}
.cvy-road{position:relative;height:6px;margin:8px 2px 3px;border-radius:3px;background:#000a}
.cvy-road i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:#c8a050}
.cvy-road s{position:absolute;top:-2px;width:2px;height:10px;background:#8a2a1a}
.cvy-road u{position:absolute;top:-4px;width:8px;height:12px;margin-left:-4px;border-radius:2px;background:#f0cf8e;border:1px solid #000}
.cvy-note{font-weight:800;font-size:12px;color:#ff9a70;min-height:15px}
#cvy-call{left:0;right:0;top:34%;padding:8px 12px;text-align:center;pointer-events:none;background:linear-gradient(90deg,#0000,#140a06ee 16%,#140a06ee 84%,#0000);font:700 17px/1.3 Cinzel,serif;color:#ffcf9a;text-shadow:0 2px 3px #000}
#cvy-bar{right:6px;bottom:10px;gap:6px;justify-content:flex-end;align-items:flex-end;max-width:calc(100% - 12px)}
#cvy-bar button{position:relative;width:76px;min-height:66px;padding:5px 4px 4px;border-radius:12px;font-size:12px}
#cvy-bar button svg{display:block;width:30px;height:30px;margin:0 auto 2px}
#cvy-bar button small{position:absolute;right:5px;top:3px;font:800 12px Manrope,system-ui,sans-serif;color:#ffe9b0;text-shadow:0 1px 2px #000}
#cvy-bar button.ask{border-color:#ffc864;box-shadow:0 0 0 1px #000,0 0 14px #ffb040aa}
#cvy-wheeltags{position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden;display:none}
body.cvy #cvy-wheeltags{display:block}
.cvy-tag{position:absolute;display:none;width:64px;margin:-58px 0 0 -32px;text-align:center;font:800 10.5px/1.3 Manrope,system-ui,sans-serif;color:#ffe3c4;text-shadow:0 1px 2px #000,0 0 3px #000}
.cvy-tag u{display:block;height:7px;border-radius:4px;background:#000c;border:1px solid #000;overflow:hidden;text-decoration:none}
.cvy-tag i{display:block;height:100%}
#cvy-leave{right:8px;top:128px;min-height:34px;padding:3px 10px;font-size:12px}
.cvy-seal{display:inline-block;width:18px;height:18px;margin-right:4px;vertical-align:-4px}
`;

const seal = '<svg class="cvy-seal" viewBox="0 0 20 20" aria-label="Seals"><circle cx="10" cy="10" r="9" fill="#5a1a12" stroke="#c8a050" stroke-width="1.5"/><g stroke="#e8c878" stroke-width="1.2" fill="none"><circle cx="10" cy="10" r="4.6"/><path d="M10 5.4v9.2M5.4 10h9.2M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4"/></g></svg>';
const SEAL = `data:image/svg+xml,${encodeURIComponent(seal.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
const wheelSvg = (colour, broken) => `<svg viewBox="0 0 30 30"><g stroke="${colour}" fill="none" stroke-width="2.6">${broken
  ? '<path d="M25 11a11 11 0 1 1-10-7"/><path d="M15 15l-8 6M15 15l9 5M15 15L8 8M15 15v11"/>'
  : '<circle cx="15" cy="15" r="11.5"/><path d="M15 4v22M4 15h22M7 7l16 16M23 7L7 23" stroke-width="1.6"/>'}</g><circle cx="15" cy="15" r="3" fill="${colour}"/></svg>`;
const line = (d) => `<svg viewBox="0 0 30 30" fill="none" stroke="#f2e4c6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ART = {
  mend: line('<path d="M6 24l11-11M15 7l5-3 6 6-3 5z"/><path d="M20 21a5 5 0 1 0 5 5" stroke="#c8a050"/>'),
  Sweep: line('<path d="M5 22C9 8 21 5 26 10M21 6l5 4-5 3"/><path d="M8 25l10-9"/>'),
  Volley: line('<path d="M6 22L20 8M20 8h-6M20 8v6M10 26l14-14M24 12h-5M24 12v5M4 16l9-9M13 7H8M13 7v5"/>'),
  Brace: line('<path d="M15 4l9 4v7c0 6-4 9-9 11-5-2-9-5-9-11V8z"/><path d="M11 15l3 3 6-6"/>'),
  bandage: line('<rect x="4" y="11" width="22" height="9" rx="4" transform="rotate(-35 15 15)"/><path d="M13 13l4 4M17 13l-4 4"/>'),
};
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/* What the raiders are, to the game's own creature code: health is told in hundredths (see convoy.ts). */
export const CONVOY_MONSTERS = Object.fromEntries(Object.entries(RAIDERS).map(([k, r]) => [k, { n: r.name, lvl: r.level, hp: 100, atk: 1, def: 1, max: 1, spd: r.speed, ag: 1, col: '#3a1a14', drop: [], resp: 999 }]));
const LOOKS = {
  convoy_cutthroat: { look: { tunic: 0x241c1a, hair: 0x1c1410, beard: 0x1c1410, legs: 0x17120f, skin: 0xb8826a, hood: 0x161210 }, gear: ['iron_shortsword', null, 'leather_coif', 'leather_ranger_body', 'leather_chaps', 'leather_vambraces', 'leather_boots'], scale: 1, style: { style: 'melee', wt: 'shortsword' }, high: 2.15 },
  convoy_wrecker: { look: { tunic: 0x2a1a12, hair: 0x3a2414, beard: 0x3a2414, legs: 0x1a1512, skin: 0xa87860 }, gear: ['iron_battleaxe', null, 'iron_open_helm', 'studded_reinforced_body', 'iron_greaves', 'iron_gauntlets', 'iron_boots'], scale: 1.14, style: { style: 'melee', wt: 'battleaxe' }, high: 2.4 },
  convoy_bowman: { look: { tunic: 0x1c241a, hair: 0x241a10, legs: 0x141610, skin: 0xc08a70, hood: 0x141a10 }, gear: ['ash_shortbow', null, 'leather_heavy_coif', 'leather_ranger_body', 'leather_chaps', 'leather_vambraces', 'leather_boots', null, null, 'leather_quiver'], scale: 0.97, style: { style: 'ranged', wt: 'shortbow' }, high: 2.1 },
  convoy_captain: { look: { tunic: 0x1a1214, hair: 0x14100e, beard: 0x14100e, legs: 0x100c0c, skin: 0xa87058 }, gear: ['gloomstone_twohander', null, 'gloomstone_full_helm', 'gloomstone_platebody', 'gloomstone_platelegs', 'gloomstone_gauntlets', 'gloomstone_sabatons', null, null, 'blacksteel_heavy_cloak'], scale: 1.42, style: { style: 'melee', wt: 'twohander' }, high: 3 },
};

export function createConvoyUI({ THREE, scene, net, view, esc, icon, ensureItem, std, glow, halo, beast, figure, equip, slots, pose, groundY, project, me, angleTo, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'cvy-css').textContent = CSS;
  const top = make(view, 'div', 'cvy-top', 'cru-wood');
  const call = make(view, 'div', 'cvy-call');
  // over each hurt wheel: how sound it is, filling as it is mended
  const tagLayer = make(view, 'div', 'cvy-wheeltags');
  const tags = [0, 1, 2, 3].map(() => make(tagLayer, 'div', '', 'cvy-tag'));
  const bar = make(view, 'div', 'cvy-bar');
  const quit = make(view, 'button', 'cvy-leave', 'cru-btn red');
  quit.textContent = 'Leave run';
  const camp = veil('cvy-camp'), card = veil('cvy-end'), sure = veil('cvy-sure');
  sure.innerHTML = `<div class="cru-card cru-wood" role="alertdialog" aria-modal="true"><h2>Leave the convoy?</h2>
    <p>You go back to the yard with your own things. You earn no Road Seals.</p>
    <div class="cru-btns"><button class="cru-btn" data-no>Stay</button><button class="cru-btn red" data-yes>Leave</button></div></div>`;
  quit.onclick = () => sure.classList.add('open');
  sure.querySelector('[data-no]').onclick = () => sure.classList.remove('open');
  sure.querySelector('[data-yes]').onclick = () => { sure.classList.remove('open'); net.convoy('forfeit'); };

  let state = null, campState = null, barKey = '', wagonShown = false, lastCall = '', callUntil = 0;
  const road = planConvoy().road;

  /* ----- the yard ----- */

  function drawCamp() {
    const c = campState;
    if (!c) return;
    const status = c.running ? 'A wagon is out on the road. The next one follows it.' : c.countdown ? `The wagon leaves in <b>${c.countdown}</b> seconds.` : 'One is enough to set out. The raiders grow with the crew.';
    const jobs = Object.entries(CONVOY_ROLES).map(([k, r]) => ({ name: r.name, line: r.line, button: { label: k === c.role ? 'Chosen' : 'Take', off: k === c.role, press: () => net.convoy('role', k) } }));
    const wares = CONVOY_SHOP.map((w) => {
      const owned = c.owned.includes(w.id);
      return { icon: icon(w.id), name: w.name, line: w.line, button: { label: owned ? 'Replace' : `${seal}${w.seals}`, off: !owned && c.seals < w.seals, press: () => net.convoy('buy', w.id) } };
    });
    const act = (label, a, on) => ({ label, on, press: () => net.convoy(a) });
    showCamp(camp, {
      name: 'The Black Convoy', sub: ['MINIGAME', `${esc(CONVOY_NPC.name)}, ${esc(CONVOY_NPC.title)}`],
      say: 'The night road eats wagons. Walk mine to the waystation and there is silver in it. Lose it and there is not.',
      note: `<b>Crew: ${c.count} of ${c.max}</b>. ${status} You go as a <b>${esc(CONVOY_ROLES[c.role].name)}</b>.`,
      under: 'You are lent your kit. Your own pack, gear, bank and coin are never at risk.',
      buttons: c.queued ? [act('Step away', 'leave'), ...(c.running ? [] : [act('Set out now', 'start', true)])] : [act('Join the crew', 'join', true)],
      purse: { icon: SEAL, text: `${c.seals} Road Seals` },
      sections: [{ title: 'Your job', rows: jobs }, { title: 'Road wares', rows: wares }],
    });
  }

  /* ----- on the road ----- */

  const colourOf = (v) => (v <= 0 ? '#ff4a32' : v < 40 ? '#ff8a4a' : v < 75 ? '#e8c060' : '#b8c890');
  function drawTop() {
    const s = state;
    const meter = (cls, n, max, words) => `<div class="cvy-meter ${cls}"><i style="width:${Math.max(0, Math.min(100, (n / max) * 100))}%"></i><em>${words}</em></div>`;
    const wheels = s.wheels.map((v, i) => `<div class="cvy-wheel${v < 40 ? ' bad' : ''}">${wheelSvg(colourOf(v), v <= 0)}${v <= 0 ? 'BROKEN' : ['Fore L', 'Fore R', 'Hind L', 'Hind R'][i]}</div>`).join('');
    const ticks = [0.08, 0.24, 0.4, 0.55, 0.7, 0.86].map((t) => `<s style="left:${t * 100}%"></s>`).join('');
    const why = { wheel: 'Stopped: mend the wheel', mending: 'Stopped while the wheel is mended', raiders: 'Stopped: raiders at the wagon', alone: 'The mule waits for you' }[s.halt] ?? '';
    top.innerHTML = `<b>BLACK CONVOY • ${clock(s.secs)}</b>
      ${meter('', s.cargo, 100, `Cargo ${s.cargo}%`)}
      <div class="cvy-wheels">${wheels}</div>
      <div class="cvy-road"><i style="width:${s.progress * 100}%"></i>${ticks}<u style="left:${s.progress * 100}%"></u></div>
      <div class="cvy-note">${why}</div>
      ${meter('hp', s.hp, s.maxHp, s.downS ? `Down: up in ${s.downS}s` : `${esc(CONVOY_ROLES[s.role].name)} ${s.hp} / ${s.maxHp}`)}`;
  }

  function drawBar() {
    const s = state, sp = CONVOY_ROLES[s.role].special;
    const worst = Math.min(...s.wheels);
    const key = JSON.stringify([s.role, s.mending, worst < 100, s.nearWagon, s.specialS, s.bandages, s.bandageS, s.downS > 0, s.halt === 'wheel']);
    if (key === barKey) return;
    barKey = key;
    const off = s.downS > 0;
    const b = (act, label, art, count, disabled, cls = '') => `<button class="cru-btn${cls}" data-act="${act}"${disabled ? ' disabled' : ''}>${art}${label}${count ? `<small>${count}</small>` : ''}</button>`;
    bar.innerHTML = b('bandage', 'Bandage', ART.bandage, s.bandageS ? `${s.bandageS}s` : s.bandages, off || !s.bandages || !!s.bandageS)
      + b('special', sp.name, ART[sp.name], s.specialS ? `${s.specialS}s` : '', off || !!s.specialS)
      + b('mend', s.mending ? 'Mending' : 'Mend', ART.mend, '', off || worst >= 100 || !s.nearWagon, s.mending ? ' on' : s.halt === 'wheel' && s.nearWagon ? ' ask' : '');
    place();
  }
  /* on a narrow screen the chat box takes the bottom corner, so the buttons stand above it */
  function place() {
    const chat = view.querySelector('#chat');
    if (chat) bar.style.bottom = view.clientWidth < chat.offsetWidth + 260 ? `${chat.offsetHeight + 18}px` : '10px';
  }
  addEventListener('resize', () => state && setTimeout(place, 200));
  view.querySelector('#chat') && new ResizeObserver(() => state && place()).observe(view.querySelector('#chat'));
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    e.preventDefault();
    net.convoy(b.dataset.act);
  });

  /* ----- the wagon ----- */

  const transit = makeTransit({ THREE, std, glow, halo, beast });
  let rig = null;
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  function buildRig() {
    const g = new THREE.Group(), body = new THREE.Group(), wheels = [];
    const mule = transit.wagon(body, wheels);
    g.add(body);
    g.scale.setScalar(1.15);
    // a wheel that has come off lies in the road, and the corner it left drops
    const fallen = wheels.map((w) => {
      const c = w.g.clone(true);
      c.rotation.set(0, 0, Math.PI / 2 - 0.08);
      c.position.set(w.x * 1.75, 0.07, w.z - 0.15);
      c.visible = false;
      g.add(c);
      return c;
    });
    const sparks = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), new THREE.MeshBasicMaterial({ color: lin(0xffa030).multiplyScalar(3) }));
      m.visible = false;
      g.add(m);
      return m;
    });
    // a ring on the ground, so that the shield of a braced wagon can be seen
    const ward = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.75, 40), new THREE.MeshBasicMaterial({ color: lin(0xc8a050).multiplyScalar(1.6), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ward.rotation.x = -Math.PI / 2;
    ward.position.set(0, 0.06, 0.3);
    ward.visible = false;
    g.add(ward);
    // a red ring marks a hurt wheel on the ground
    const rings = wheels.map((w) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 24), new THREE.MeshBasicMaterial({ color: lin(0xff4a20).multiplyScalar(2), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(w.x * 1.2, 0.05, w.z);
      m.visible = false;
      g.add(m);
      return m;
    });
    // the wagon carries its own light: a warm pool on the road, with the dark beyond it
    const lamp = new THREE.PointLight(lin(0xff9a48), 8, 11, 1.6);
    lamp.position.set(0, 2.5, 0.9);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: halo(), color: lin(0xff8a30), transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.09, 0.4);
    pool.raycast = () => {};
    g.add(lamp, pool);
    rig = { g, body, wheels, fallen, sparks, rings, lamp, ward, mule, x: 0, y: 0, h: 0, spin: 0 };
  }
  function showWagon(on) {
    if (on && !rig) buildRig();
    if (on === wagonShown || !rig) return;
    wagonShown = on;
    if (on) {
      const [x, y, h] = state.wagon;
      rig.x = x; rig.y = y; rig.h = h;
      scene.add(rig.g);
    } else scene.remove(rig.g);
  }
  const spot = new THREE.Vector3();
  function wagonFrame(dt, now) {
    const [tx, ty, th] = state.wagon, k = Math.min(1, dt * 3.2);
    const dx = (tx - rig.x) * k, dy = (ty - rig.y) * k;
    rig.x += dx; rig.y += dy;
    rig.h += Math.atan2(Math.sin(th - rig.h), Math.cos(th - rig.h)) * Math.min(1, dt * 2);
    const rolled = Math.hypot(dx, dy), moving = state.moving && rolled > 0.0015;
    rig.spin += rolled / 0.45;
    rig.g.position.set(rig.x + 0.5, groundY(rig.x + 0.5, rig.y + 0.5), rig.y + 0.5);
    rig.g.rotation.y = rig.h;
    let tiltX = 0, tiltZ = 0;
    rig.wheels.forEach((w, i) => {
      const gone = state.wheels[i] <= 0;
      w.g.visible = !gone;
      rig.fallen[i].visible = gone;
      w.g.rotation.x = rig.spin;
      // one badly knocked about wobbles on its axle
      w.g.rotation.z = !gone && state.wheels[i] < 75 ? Math.sin(rig.spin * 1.3 + i) * 0.14 + 0.06 : 0;
      if (gone) (tiltZ -= Math.sign(w.x) * 0.1), (tiltX += w.z > 0 ? 0.07 : -0.07);
    });
    rig.body.rotation.z += (tiltZ - rig.body.rotation.z) * Math.min(1, dt * 6);
    rig.body.rotation.x += (tiltX - rig.body.rotation.x) * Math.min(1, dt * 6);
    rig.body.position.y = moving ? Math.abs(Math.sin(now / 130)) * 0.018 : 0;
    rig.mule?.rig?.update(dt, { dead: false, moving });
    // sparks where hammers are at work
    const low = state.wheels.indexOf(Math.min(...state.wheels)), at = rig.wheels[low];
    rig.sparks.forEach((m, i) => {
      m.visible = state.mending;
      if (!state.mending) return;
      const q = (now / 380 + i * 0.137) % 1, a = i * 2.4;
      m.position.set(at.x * 1.1 + Math.cos(a) * q * 0.45, at.r + Math.sin(q * Math.PI) * 0.45 - q * 0.3, at.z + Math.sin(a) * q * 0.45);
      m.scale.setScalar(1 - q);
    });
    rig.lamp.intensity = 8 + Math.sin(now / 90) * 0.5 + Math.sin(now / 37) * 0.3;
    rig.g.updateMatrixWorld();
    state.wheels.forEach((v, i) => {
      const hurt = v < 100, ring = rig.rings[i], tag = tags[i], w = rig.wheels[i];
      ring.visible = hurt && (v < 75 || (state.mending && i === low));
      ring.material.opacity = 0.55 + Math.sin(now / 170) * 0.3;
      const at = hurt && spot.set(w.x, w.r * 2 + 0.25, w.z).applyMatrix4(rig.g.matrixWorld);
      const p = at && project(at.x, at.y, at.z);
      tag.style.display = p ? 'block' : 'none';
      if (!p) return;
      tag.style.left = `${p[0]}px`;
      tag.style.top = `${p[1]}px`;
      const words = v <= 0 ? 'BROKEN' : `Wheel ${v}%`;
      if (tag.dataset.v !== String(v)) (tag.dataset.v = String(v)), (tag.innerHTML = `${words}<u><i style="width:${v}%;background:${colourOf(v)}"></i></u>`);
    });
    rig.ward.visible = state.braceS > 0;
    rig.ward.material.opacity = 0.4 + Math.sin(now / 160) * 0.2;
  }

  /* ----- the raiders ----- */

  /** A model the game's creature code can use: a figure in raiders' kit, posed here. */
  function model(kind) {
    if (kind === 'convoy_hound') {
      const r = beast('thornwolf');
      r.high = 1.45;
      return r;
    }
    const def = LOOKS[kind], g = new THREE.Group(), f = figure(def.look);
    const eq = Array(slots).fill(null);
    def.gear.forEach((k, i) => { if (k) ensureItem(k), (eq[i] = k); });
    equip(f, eq);
    g.add(f.g);
    g.scale.setScalar(def.scale);
    let ph = Math.random() * 6, amt = 0, swungAt = -1e9, seen = 0, fell = 0;
    return {
      g, high: def.high, release: () => f.release(),
      rig: {
        reach: 0.45, detail() {},
        update(dt, s) {
          const now = performance.now();
          if (s.dead) {
            fell = Math.min(1, fell + dt * 2.2);
            f.g.rotation.x = -fell * 1.5;
            f.g.position.y = fell * 0.12 - Math.max(0, fell - 0.8) * 0.4;
            return;
          }
          f.g.position.set(0, 0, 0);
          if (s.attacked && s.attacked !== seen) (seen = s.attacked), (swungAt = now);
          amt += ((s.moving ? 1 : 0) - amt) * Math.min(1, dt * 9);
          ph += dt * 9 * amt;
          const k = (now - swungAt) / 650;
          pose.walk(f, ph, amt, k < 1, 0);
          if (k < 1) pose.fight(f, def.style, k, 0, null);
          else f.g.rotation.y = 0;
          f.torso.rotation.x = s.hurt && now - s.hurt < 220 ? -0.18 * Math.sin(((now - s.hurt) / 220) * Math.PI) : 0.04;
        },
      },
    };
  }
  /** Which way a raider should look: at you if you are on top of them, else at the wagon they are hacking. */
  function faces(m) {
    if (!state) return null;
    const p = me();
    if (Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)) <= 1) return angleTo(m, p.x, p.y);
    const [x, y] = state.wagon;
    return Math.max(Math.abs(x - m.x), Math.abs(y - m.y)) <= 3 ? angleTo(m, x, y) : null;
  }

  /* ----- what stands on the map ----- */

  /** Builds one of the road's things (object type 'cvy') into the group `g`. Returns the height of a light, if it has one. */
  function thing(o, tile, g) {
    const iron = std(0x1e2024, 0.5, 0.6), wood = std(0x241a12, 0.95);
    const part = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    if (o.k === 'wagon') {
      const body = new THREE.Group();
      transit.wagon(body);
      g.rotation.y = 0.5;
      g.add(body);
      const rest = new THREE.Group();
      transit.landing(rest, false);
      g.add(rest);
      return 0;
    }
    g.rotation.y = ((tile % 5) - 2) * 0.3;
    if (o.k === 'gibbet') {
      part(new THREE.BoxGeometry(0.14, 3, 0.14), wood, 0, 1.5);
      part(new THREE.BoxGeometry(1.1, 0.12, 0.12), wood, 0.45, 2.9);
      part(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), iron, 0.85, 2.55);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(new THREE.BoxGeometry(0.025, 0.75, 0.025), iron, 0.85 + Math.cos(a) * 0.2, 1.9, Math.sin(a) * 0.2); }
      for (const h of [1.52, 1.9, 2.28]) part(new THREE.TorusGeometry(0.2, 0.018, 4, 12), iron, 0.85, h).rotation.x = Math.PI / 2;
      part(new THREE.SphereGeometry(0.1, 8, 6), std(0x9a9078, 0.8), 0.85, 1.72);
      return 0;
    }
    part(new THREE.CylinderGeometry(0.045, 0.07, 1.7, 6), wood, 0, 0.85);
    part(new THREE.BoxGeometry(0.34, 0.05, 0.05), iron, 0.14, 1.66);
    part(new THREE.BoxGeometry(0.13, 0.17, 0.13), glow(0xffa040, 2.6), 0.28, 1.45);
    part(new THREE.ConeGeometry(0.13, 0.1, 4), iron, 0.28, 1.6).rotation.y = Math.PI / 4;
    part(new THREE.BoxGeometry(0.18, 0.03, 0.18), iron, 0.28, 1.34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color: 0xff9a40, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(0.28, 1.45, 0);
    s.scale.setScalar(1.4);
    s.raycast = () => {};
    g.add(s);
    return 1.45;
  }

  /* ----- the card at the end ----- */

  function showEnd(p) {
    const head = { delivered: ['THE GOODS ARE IN', 'Delivered'], lost: ['THE ROAD TOOK IT', 'Lost'], forfeit: ['YOU WALKED AWAY', 'Left'], timeout: ['DAWN FOUND YOU', 'Too slow'] }[p.how];
    const rows = [['Cargo saved', `${p.cargo}%`], ['Ambushes beaten', `${p.waves} of 6`], ['Raiders felled', p.kills], ['Damage dealt', p.damage], ['Wheel mended', p.mended], ['Time on the road', clock(p.seconds)], ['Road Seals', `${seal}+${p.seals}`]];
    showResult(card, { seal: SEAL, over: 'The Black Convoy', headline: head[0], title: head[1], of: "from the wagonmaster's book", rows, button: 'Back to the yard' });
  }

  function leave() {
    if (!state) return;
    showWagon(false);
    state = null;
    barKey = lastCall = '';
    document.body.classList.remove('cvy');
    sure.classList.remove('open');
    call.style.display = 'none';
    onLeave();
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    get gear() { return state ? state.gear : null; },
    thing,
    model,
    faces,
    talk() {
      net.convoy('open');
      camp.classList.add('open');
      drawCamp();
    },
    tap() { this.talk(); },
    label(o) { return { wagon: 'Look over the convoy wagon', lamp: 'Examine the road lantern', gibbet: 'Examine the gibbet' }[o.k] || 'Examine'; },
    /** True if the packet was the convoy's alone. */
    packet(p) {
      if (p.t === 'cvycamp') {
        campState = p;
        for (const s of CONVOY_SHOP) ensureItem(s.id);
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'cvy') return leave(), true;
      if (p.t === 'cvyrun') {
        const first = !state;
        for (const k of p.gear) if (k) ensureItem(k);
        state = p;
        if (first) {
          camp.classList.remove('open');
          card.classList.remove('open');
          document.body.classList.add('cvy');
          onEnter();
        }
        showWagon(true);
        drawTop();
        drawBar();
        if (p.call && p.call !== lastCall) (call.textContent = p.call), (callUntil = performance.now() + 3500);
        lastCall = p.call ?? '';
        return true;
      }
      if (p.t === 'cvyend') return showEnd(p), true;
      return false;
    },
    frame(dt, now) {
      if (!state || !rig) return;
      wagonFrame(dt, now);
      call.style.display = now < callUntil ? 'block' : 'none';
    },
    /** The little map, already turned and scaled to tiles. */
    mini(mg) {
      if (!state) return;
      mg.beginPath();
      road.forEach((p, i) => (i ? mg.lineTo(p.x + 0.5, p.y + 0.5) : mg.moveTo(p.x + 0.5, p.y + 0.5)));
      mg.strokeStyle = 'rgba(200,160,80,.75)';
      mg.lineWidth = 1.2;
      mg.stroke();
      const [x, y] = state.wagon;
      mg.fillStyle = '#ffe0a0';
      mg.strokeStyle = '#140a04';
      mg.lineWidth = 0.8;
      mg.fillRect(x - 1, y - 1, 3.4, 3.4);
      mg.strokeRect(x - 1, y - 1, 3.4, 3.4);
    },
    /** The wagon, for the little map's pointer when it is out of sight. */
    aim() {
      return state ? [state.wagon[0], state.wagon[1], '#ffe0a0'] : null;
    },
    reset() {
      leave();
      camp.classList.remove('open');
      card.classList.remove('open');
      campState = null;
    },
  };
}
