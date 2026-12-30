/**
 * The Ashen Crucible on screen: Marshal Cael's camp panel and stall, the counters worn over the water, the
 * Gloom (on the ground, on the little map and round the edge of sight), the island's caches and the match
 * card. The server decides everything; this only shows what it says and asks.
 */
import { CRUCIBLE_CONSUMABLES, CRUCIBLE_HP, CRUCIBLE_NPC, CRUCIBLE_SHOP } from '@hollowmere/shared';

const HIDE_KEY = 'wyrdmere.streamer';

const CSS = `
.cru-wood{color:#eadfc8;background:linear-gradient(#241a12,#120d09);border:2px solid #7a5a32;box-shadow:0 0 0 2px #000,0 14px 40px #000c;font:600 13.5px/1.4 Manrope,system-ui,sans-serif}
.cru-btn{min-height:40px;padding:6px 10px;border-radius:8px;border:1px solid #8a6a3a;background:linear-gradient(#3a2c1c,#221a10);color:#f2e4c6;font:700 13px Cinzel,serif}
.cru-btn:disabled{opacity:.45}
.cru-btn.red{border-color:#b0452f;background:linear-gradient(#6a2014,#3c100a);color:#ffe6da}
.cru-btn.on{border-color:#ffc864;box-shadow:0 0 0 1px #000,0 0 10px #ffb04066}
.cru-veil{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;padding:10px;background:#050302b8}
.cru-veil.open{display:flex}
.cru-card{width:min(420px,100%);max-height:calc(100dvh - 20px);overflow:auto;border-radius:12px;padding:12px 14px 14px}
.cru-card h2{margin:0;text-align:center;font:700 21px/1.2 Cinzel,serif;color:#f0cf8e}
.cru-card h3{margin:12px 0 6px;font:700 14px Cinzel,serif;color:#d9b878;border-bottom:1px solid #5a4224}
.cru-card p{margin:6px 0}
.cru-sub{text-align:center;color:#a8987c;font-size:12.5px;letter-spacing:.06em}
.cru-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #3a2c1a}
.cru-row span{flex:1;min-width:0}.cru-row small{display:block;color:#a8987c}
.cru-row .cru-btn{flex:none;min-width:86px}
.cru-btns{display:flex;gap:8px;margin-top:10px}.cru-btns .cru-btn{flex:1;min-height:46px}
.cru-coin{display:inline-block;width:12px;height:12px;margin-right:4px;vertical-align:-1px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f0b47a,#9a5424 60%,#4a2408);box-shadow:0 0 0 1px #2a1404}
#cru-top,#cru-bar{display:none;position:absolute;z-index:4}
body.cru #cru-bar{display:flex}body.cru #cru-top{display:block}
body.cru #orbs,body.cru #track,body.cru #dwbadge,body.cru #exposure,body.cru #wardbadge,body.cru #emoteslots,body.cru #emotebtn{display:none!important}
/* the pack, gear and skills are ashore: the island gets the whole screen */
body.cru #side{display:none!important}
body.cru #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.cru #mini,body.cru #compass,body.cru #chat{z-index:3}
#cru-top{left:8px;top:8px;min-width:184px;max-width:calc(100% - 128px);padding:6px 10px 7px;border-radius:10px;pointer-events:none}
#cru-top b{display:block;font:700 15px/1.25 Cinzel,serif;color:#f0cf8e;font-variant-numeric:tabular-nums;white-space:nowrap}
#cru-top div{font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
#cru-top .warn{margin-top:3px;color:#ff7a5c;letter-spacing:.06em;font-size:12.5px}
.cru-meter{position:relative;height:15px;margin-top:4px;border-radius:5px;background:#000a;border:1px solid #000;overflow:hidden}
.cru-meter i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#d0483a,#8a2018)}
.cru-meter.en i{background:linear-gradient(#d6a83a,#8a6214)}
.cru-meter em{position:absolute;inset:0;text-align:center;font:800 10.5px/14px Manrope,system-ui,sans-serif;text-shadow:0 1px 2px #000}
#cru-bar{right:6px;bottom:10px;flex-direction:column;align-items:flex-end;gap:5px;max-width:calc(100% - 12px)}
#cru-bar .line{display:flex;gap:5px;justify-content:flex-end;flex-wrap:wrap}
#cru-bar button{position:relative;min-width:52px;min-height:48px;padding:3px 6px;border-radius:9px;font-size:11.5px}
#cru-bar button img{display:block;width:30px;height:30px;margin:0 auto;object-fit:contain}
#cru-bar button small{position:absolute;right:3px;bottom:1px;font:800 11px Manrope,system-ui,sans-serif;color:#ffe9b0;text-shadow:0 1px 2px #000}
#cru-forfeit{position:absolute;display:none;right:8px;top:128px;z-index:4;min-height:34px;padding:3px 10px;font-size:12px}
body.cru #cru-forfeit{display:block}
#cru-dark{position:absolute;inset:0;pointer-events:none;z-index:1;opacity:0;transition:opacity .8s;background:radial-gradient(circle at 50% 52%,#0000 16%,#1a0824d8 52%,#06020af5 78%)}
#cru-dark.on{opacity:1}
#cru-note{position:absolute;left:0;right:0;top:30%;z-index:3;padding:8px 12px;text-align:center;pointer-events:none;display:none;background:linear-gradient(90deg,#0000,#140a06ee 16%,#140a06ee 84%,#0000);font:700 17px/1.3 Cinzel,serif;color:#ffb08a;text-shadow:0 2px 3px #000}
@media(max-width:820px){#cru-bar button{min-width:46px;min-height:44px}#cru-bar button img{width:26px;height:26px}}
`;

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function createCrucibleUI({ THREE, scene, net, view, esc, icon, itemName, groundY, me, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'cru-css').textContent = CSS;
  const dark = make(view, 'div', 'cru-dark');
  const top = make(view, 'div', 'cru-top', 'cru-wood');
  const bar = make(view, 'div', 'cru-bar');
  const note = make(view, 'div', 'cru-note');
  const forfeit = make(view, 'button', 'cru-forfeit', 'cru-btn red');
  forfeit.textContent = 'Forfeit';
  const camp = make(document.body, 'div', 'cru-camp', 'cru-veil');
  const card = make(document.body, 'div', 'cru-end', 'cru-veil');
  const sure = make(document.body, 'div', 'cru-sure', 'cru-veil');
  sure.innerHTML = `<div class="cru-card cru-wood" role="alertdialog" aria-modal="true"><h2>Forfeit the match?</h2>
    <p>You go back to the camp with your own things. You earn nothing for placing.</p>
    <div class="cru-btns"><button class="cru-btn" data-no>Fight on</button><button class="cru-btn red" data-yes>Forfeit</button></div></div>`;
  forfeit.onclick = () => sure.classList.add('open');
  sure.querySelector('[data-no]').onclick = () => sure.classList.remove('open');
  sure.querySelector('[data-yes]').onclick = () => { sure.classList.remove('open'); net.crucible('forfeit'); };

  let state = null;          // the last 'cru' packet while over the water
  let gear = null;           // what the server has dressed you in over there
  let campState = null, barKey = '';
  const opened = new Set(), piles = new Set();
  const caches = new Map();  // tile -> the lid and light of a chest on screen
  const pileMeshes = new Map();

  /* ----- the camp ----- */

  function drawCamp() {
    const c = campState;
    if (!c) return;
    const row = (s) => {
      const owned = c.owned.includes(s.id);
      const gear = s.kind === 'cloak' || s.kind === 'lantern';
      const label = !owned ? `<i class="cru-coin"></i>${s.marks}` : gear ? 'Replace' : 'Owned';
      const off = owned ? !gear : c.marks < s.marks;
      return `<div class="cru-row"><span><b>${esc(s.name)}</b><small>${esc(s.line)}</small></span><button class="cru-btn" data-buy="${s.id}"${off ? ' disabled' : ''}>${label}</button></div>`;
    };
    const kinds = [['cloak', 'Arena cloaks'], ['lantern', 'Lantern tints'], ['emote', 'Crucible emotes'], ['repair', 'Repair tokens']];
    const waiting = c.countdown ? `The skiffs leave in <b>${c.countdown}</b> seconds.` : c.match ? 'A match is being fought. The next crossing follows it.' : `The skiff leaves once <b>${c.min}</b> are waiting.`;
    camp.innerHTML = `<div class="cru-card cru-wood" role="dialog" aria-modal="true" aria-label="The Ashen Crucible">
      <h2>The Ashen Crucible</h2><div class="cru-sub">${esc(CRUCIBLE_NPC.name)}, ${esc(CRUCIBLE_NPC.title)}</div>
      <p>"Leave your goods with me. Over the water all are equal: a poor blade, a torch and your wits. The Gloom closes, and one walks out."</p>
      <p><b>Waiting: ${c.count} of ${c.min}</b> (the skiff carries ${c.max}). ${waiting}</p>
      <p class="cru-sub">Your pack, gear, bank and coin are never at risk.</p>
      <div class="cru-btns"><button class="cru-btn" data-close>Close</button><button class="cru-btn ${c.queued ? '' : 'on'}" data-queue>${c.queued ? 'Leave the queue' : 'Join the crossing'}</button></div>
      <h3>Crucible Marks: <i class="cru-coin"></i>${c.marks}</h3>
      ${kinds.map(([k, name]) => `<h3>${name}</h3>${CRUCIBLE_SHOP.filter((s) => s.kind === k).map(row).join('')}`).join('')}
      ${c.tokens ? `<div class="cru-row"><span><b>Repair tokens: ${c.tokens}</b><small>Puts one worn weapon or tool right.</small></span><button class="cru-btn" data-mend>Use one</button></div>` : ''}
    </div>`;
    camp.querySelector('[data-close]').onclick = () => camp.classList.remove('open');
    camp.querySelector('[data-queue]').onclick = () => net.crucible(campState.queued ? 'leave' : 'join');
    camp.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => net.crucible('buy', { arg: b.dataset.buy })));
    const mend = camp.querySelector('[data-mend]');
    if (mend) mend.onclick = () => net.crucible('mend');
  }

  /* ----- over the water ----- */

  // the wall of Gloom, and a faint mark where it will stand next
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 5, 96, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3a0c52, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 0.35, 96, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xb04ae0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  );
  wall.visible = foot.visible = false;
  wall.frustumCulled = foot.frustumCulled = false;
  scene.add(wall, foot);

  function drawBar() {
    const s = state;
    const key = JSON.stringify([s.weapons, s.held, s.cons, s.armed, s.energy >= 50, s.heavyS, s.breakS, s.dips, !!s.warn, !!s.casting]);
    if (key === barKey) return;
    barKey = key;
    const weapons = s.weapons.map(([k, ammo], n) => `<button class="cru-btn${n === s.held ? ' on' : ''}" data-swap="${n}" aria-label="${esc(itemName(k))}"><img src="${icon(k)}" alt="">${ammo === null ? '' : `<small>${ammo}</small>`}</button>`).join('');
    const short = { vial: 'Vial', bread: 'Bread', wick: 'Wick', dip: 'Dip' };
    const cons = Object.keys(CRUCIBLE_CONSUMABLES).filter((k) => s.cons[k]).map((k) => `<button class="cru-btn" data-use="${k}" title="${esc(CRUCIBLE_CONSUMABLES[k].line)}">${short[k]}<small>${s.cons[k]}</small></button>`).join('');
    bar.innerHTML = `<div class="line">${cons}</div>
      <div class="line"><button class="cru-btn" data-act="heavy"${s.heavyS || s.casting ? ' disabled' : ''}>Heavy${s.heavyS ? `<small>${s.heavyS}</small>` : ''}</button>
      <button class="cru-btn${s.warn ? ' red' : ''}" data-act="interrupt"${s.breakS ? ' disabled' : ''}>Break${s.breakS ? `<small>${s.breakS}</small>` : ''}</button>
      <button class="cru-btn${s.armed ? ' on' : ''}" data-act="special"${!s.armed && s.energy < 50 ? ' disabled' : ''}>Special</button></div>
      <div class="line">${weapons}</div>`;
    place();
  }
  /* on a narrow screen the chat box takes the bottom corner, so the buttons stand above it */
  function place() {
    const chat = view.querySelector('#chat');
    if (!chat) return;
    bar.style.bottom = view.clientWidth < chat.offsetWidth + 260 ? `${chat.offsetHeight + 18}px` : '10px';
  }
  addEventListener('resize', () => state && setTimeout(place, 200));
  view.querySelector('#chat') && new ResizeObserver(() => state && place()).observe(view.querySelector('#chat'));
  // one listener for the whole bar: its buttons are redrawn often, and a press must not fall between two
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    e.preventDefault();
    if (b.dataset.swap !== undefined) net.crucible('swap', { n: Number(b.dataset.swap) });
    else if (b.dataset.use) net.crucible('use', { arg: b.dataset.use });
    else net.crucible(b.dataset.act);
  });

  function drawTop() {
    const s = state;
    const head = s.state === 'DROPPING' ? `LANDING — ${clock(s.secs)}` : `PHASE ${s.phase} — ${clock(s.secs)}`;
    const meter = (cls, n, max, words) => `<div class="cru-meter ${cls}"><i style="width:${Math.max(0, Math.min(100, (n / max) * 100))}%"></i><em>${words}</em></div>`;
    top.innerHTML = `<b>${head}</b><div>ALIVE: ${s.alive}/${s.total} • KILLS: ${s.kills}</div>
      ${meter('', s.hp, CRUCIBLE_HP, `${s.hp} / ${CRUCIBLE_HP}`)}${meter('en', s.energy, 100, `Energy ${s.energy}`)}
      ${s.outside ? `<div class="warn">GLOOM DAMAGE${s.wardS ? ` • WARD ${s.wardS}s` : ''}</div>` : s.wardS ? `<div class="warn">WARD ${s.wardS}s</div>` : ''}`;
    note.style.display = s.warn ? 'block' : 'none';
    note.textContent = s.warn ? `${s.warn} winds up a heavy blow. Break it or get clear!` : '';
  }

  function leave() {
    if (!state) return;
    state = null;
    gear = null;
    barKey = '';
    document.body.classList.remove('cru');
    dark.classList.remove('on');
    sure.classList.remove('open');
    note.style.display = 'none';
    wall.visible = foot.visible = false;
    opened.clear();
    piles.clear();
    syncCaches();
    onLeave();
  }

  /* ----- the island's caches ----- */

  function syncCaches() {
    for (const [tile, c] of caches) {
      const gone = opened.has(tile);
      c.lid.rotation.x = gone ? -1.9 : 0;
      c.glow.visible = !gone;
    }
    for (const [tile, m] of pileMeshes) if (!piles.has(tile)) scene.remove(m), pileMeshes.delete(tile);
  }
  const lit = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear().multiplyScalar(k) });
  const solid = (c, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: rough, metalness: metal });
  const part = (g, geo, mat, x = 0, y = 0, z = 0, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const PILE = { sack: solid('#4a3a26'), tie: solid('#201810'), ember: lit('#e07028', 2) };
  function pileMesh(tile, width) {
    const g = new THREE.Group(), x = tile % width, y = Math.floor(tile / width);
    part(g, new THREE.SphereGeometry(0.22, 9, 7), PILE.sack, 0, 0.16, 0).scale.y = 0.75;
    part(g, new THREE.CylinderGeometry(0.05, 0.08, 0.12, 7), PILE.tie, 0, 0.36, 0);
    part(g, Box(0.06, 0.06, 0.06), PILE.ember, 0.2, 0.05, 0.16);
    g.position.set(x + 0.5, groundY(x + 0.5, y + 0.5), y + 0.5);
    return g;
  }

  /** Builds one of the island's things (object type 'cru') into the group `g`. */
  function thing(o, tile, g) {
    if (o.k === 'skiff') {
      g.rotation.y = o.face || 0;
      const oak = solid('#1c1410'), trim = solid('#35261a');
      part(g, Box(0.9, 0.16, 2.3), oak, 0, 0.12, 0);
      for (const s of [-1, 1]) {
        part(g, Box(0.14, 0.34, 2.3), oak, s * 0.48, 0.34, 0);
        part(g, Box(0.16, 0.08, 2.34), trim, s * 0.5, 0.54, 0);
        part(g, Box(0.72, 0.5, 0.2), oak, 0, 0.42, s * 1.18);
      }
      part(g, Box(0.96, 0.07, 0.24), trim, 0, 0.42, 0.45);
      part(g, new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), trim, 0, 1.0, -1.1);
      part(g, Box(0.2, 0.26, 0.2), solid('#14100c', 0.5, 0.6), 0, 1.82, -1.1);
      part(g, Box(0.12, 0.16, 0.22), lit('#ffa040', 3), 0, 1.82, -1.1);
      part(g, new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), trim, 0.62, 0.62, 0.1).rotation.z = 0.5;
      return;
    }
    const lid = new THREE.Group(), glow = new THREE.Group();
    lid.userData.dyn = glow.userData.dyn = true;
    const dyn = (m) => ((m.userData.dyn = true), m);
    g.rotation.y = (tile % 4) * (Math.PI / 2);
    if (o.k === 'crate') {
      const wood = solid('#4e3820'), band = solid('#1e1c1c', 0.45, 0.7);
      part(g, Box(0.68, 0.42, 0.5), wood, 0, 0.21, 0);
      for (const x of [-0.24, 0.24]) part(g, Box(0.07, 0.44, 0.52), band, x, 0.22, 0);
      lid.position.set(0, 0.43, -0.25);
      dyn(part(lid, Box(0.72, 0.09, 0.54), wood, 0, 0.04, 0.25));
      dyn(part(glow, Box(0.1, 0.1, 0.03), lit('#ffb24a', 3), 0, 0.3, 0.27));
    } else if (o.k === 'crypt') {
      const stone = solid('#4c4a48', 0.95), dk = solid('#2a2826', 0.95);
      part(g, Box(0.62, 0.14, 1.0), dk, 0, 0.07, 0);
      part(g, Box(0.52, 0.36, 0.88), stone, 0, 0.32, 0);
      lid.position.set(0, 0.52, -0.46);
      dyn(part(lid, Box(0.6, 0.12, 0.94), stone, 0, 0.05, 0.46));
      dyn(part(lid, Box(0.08, 0.06, 0.6), dk, 0, 0.13, 0.46));
      dyn(part(glow, Box(0.4, 0.04, 0.03), lit('#63c8a0', 3), 0, 0.46, 0.45));
    } else {
      const stone = solid('#55504a', 0.95);
      part(g, new THREE.CylinderGeometry(0.34, 0.42, 0.2, 8), stone, 0, 0.1, 0);
      part(g, new THREE.CylinderGeometry(0.14, 0.2, 0.7, 8), stone, 0, 0.54, 0);
      part(g, new THREE.CylinderGeometry(0.28, 0.16, 0.14, 8), stone, 0, 0.95, 0);
      lid.position.set(0, 1.02, 0);
      dyn(part(glow, new THREE.OctahedronGeometry(0.15), lit('#8a6cff', 3), 0, 1.25, 0));
    }
    g.add(lid, glow);
    caches.set(tile, { lid, glow });
    lid.rotation.x = opened.has(tile) ? -1.9 : 0;
    glow.visible = !opened.has(tile);
  }

  /* ----- the match card ----- */

  function showEnd(p) {
    let hide = false;
    try { hide = localStorage.getItem(HIDE_KEY) === '1'; } catch { /* private browsing */ }
    const draw = () => {
      const headline = p.how === 'victory' ? 'VICTORY' : p.how === 'forfeit' ? 'FORFEIT' : p.how === 'timeout' ? 'TIME IS UP' : 'FALLEN';
      const fell = p.how === 'eliminated' ? (p.by ? `Felled by ${hide ? 'another fighter' : p.by}` : 'Taken by the Gloom') : '';
      const rows = [['Kills', p.kills], ['Damage dealt', p.damage], ['Survival', clock(p.seconds)], ['Weapon', p.weapon], ['Marks', `<i class="cru-coin"></i>+${p.marks}`]];
      card.innerHTML = `<div class="cru-card cru-wood" role="dialog" aria-modal="true" aria-label="Match summary">
        <div class="cru-sub">THE ASHEN CRUCIBLE</div><h2>Rank #${p.rank} ${headline}</h2>
        <div class="cru-sub">of ${p.total}${fell ? ` • ${esc(fell)}` : ''}</div>
        ${rows.map(([k, v]) => `<div class="cru-row"><span>${k}</span><b>${k === 'Weapon' ? esc(v) : v}</b></div>`).join('')}
        <label class="cru-row"><span>Streamer mode: hide other players' names</span><input type="checkbox"${hide ? ' checked' : ''}></label>
        <div class="cru-btns"><button class="cru-btn on">Back to camp</button></div></div>`;
      card.querySelector('input').onchange = (e) => {
        hide = e.target.checked;
        try { localStorage.setItem(HIDE_KEY, hide ? '1' : '0'); } catch { /* private browsing */ }
        draw();
      };
      card.querySelector('button').onclick = () => card.classList.remove('open');
    };
    draw();
    card.classList.add('open');
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    get gear() { return state ? gear : null; },
    thing,
    talk() {
      net.crucible('open');
      camp.classList.add('open');
      drawCamp();
    },
    /** A press on one of the island's things. */
    tap(o, tile) {
      if (o.k === 'skiff') return this.talk();
      if (state) net.crucible('loot', { n: tile });
    },
    label(o) {
      return { crate: 'Search the crate', crypt: 'Open the crypt chest', shrine: 'Search the shrine', skiff: "Look at the Ferryman's skiff" }[o.k] || 'Examine';
    },
    /** True if the packet was the Crucible's alone. `width` is the map's. */
    packet(p, myId, width) {
      if (p.t === 'gear' && p.id === myId) {
        gear = p.eq;
        return true;
      }
      if (p.t === 'crucamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'cru') {
        if (!p.on) return leave(), true;
        const first = !state;
        state = p;
        if (first) {
          camp.classList.remove('open');
          card.classList.remove('open');
          document.body.classList.add('cru');
          onEnter();
        }
        drawTop();
        drawBar();
        dark.classList.toggle('on', p.outside);
        return true;
      }
      if (p.t === 'crumap') {
        opened.clear();
        for (const t of p.opened) opened.add(t);
        piles.clear();
        for (const t of p.piles) piles.add(t);
        syncCaches();
        for (const t of piles) if (!pileMeshes.has(t)) {
          const m = pileMesh(t, width);
          pileMeshes.set(t, m);
          scene.add(m);
        }
        return true;
      }
      if (p.t === 'cruend') return showEnd(p), true;
      return false;
    },
    /** A press on a fallen fighter's pack at this tile. */
    pileAt(tile) {
      if (!piles.has(tile)) return false;
      net.crucible('loot', { n: tile });
      return true;
    },
    /** Each frame: the wall closes smoothly between the server's words. */
    frame(dt) {
      if (!state) return;
      const [x, y, r] = state.ring;
      const k = wall.visible ? Math.min(1, dt / 500) : 1;
      for (const m of [wall, foot]) {
        m.position.x += (x + 0.5 - m.position.x) * k;
        m.position.z += (y + 0.5 - m.position.z) * k;
        const s = Math.max(0.01, m.scale.x + (r + 0.5 - m.scale.x) * k);
        m.scale.set(s, 1, s);
        m.visible = r > 0.2;
      }
      wall.position.y = 2;
      foot.position.y = 0.2;
    },
    /** The little map, already turned and scaled to tiles. */
    mini(mg) {
      if (!state) return;
      const circle = (x, y, r, colour, width, dash) => {
        mg.beginPath();
        mg.arc(x + 0.5, y + 0.5, Math.max(0.1, r), 0, Math.PI * 2);
        mg.strokeStyle = colour;
        mg.lineWidth = width;
        mg.setLineDash(dash);
        mg.stroke();
        mg.setLineDash([]);
      };
      const [x, y, r] = state.ring, p = me();
      // the Gloom itself: everything beyond the ring
      mg.beginPath();
      mg.rect(p.x - 60, p.y - 60, 120, 120);
      mg.arc(x + 0.5, y + 0.5, Math.max(0.1, r), 0, Math.PI * 2, true);
      mg.fillStyle = 'rgba(70,14,100,.62)';
      mg.fill();
      circle(x, y, r, '#c86aff', 1, []);
      if (state.next) circle(state.next[0], state.next[1], state.next[2], '#ffffff', 0.7, [2, 1.6]);
    },
    /** The middle of the next safe ground, for the little map's pointer when it is out of sight. */
    aim() {
      if (!state) return null;
      const [x, y] = state.next ?? state.ring;
      return [x, y, '#e0a0ff'];
    },
    reset() {
      leave();
      camp.classList.remove('open');
      card.classList.remove('open');
      campState = null;
    },
  };
}
