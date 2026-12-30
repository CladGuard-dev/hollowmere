/**
 * The Long Night on screen: Sexton Morrow's panel, the chapel (walls, doors, fires, graves), the counters worn
 * through the night and the page that closes it. The panel and the page are the Ashen Crucible's own
 * (crucible-ui.js lays their styles). The server decides everything; this only shows what it says and asks.
 */
import { LONGNIGHT_DOORS, LONGNIGHT_FIRES, LONGNIGHT_FUEL_MAX, LONGNIGHT_HOURS, LONGNIGHT_HP, LONGNIGHT_MAX_PLAYERS, LONGNIGHT_NPC, LONGNIGHT_SHOP, LONGNIGHT_TIMBER_MAX, LONGNIGHT_WAVES } from '@hollowmere/shared';
import { LONGNIGHT } from '@hollowmere/world';

const url = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${body}</svg>`)}`;
/* a Vigil Mark: a tarnished silver coin with a lit candle */
const MARK = url('<circle cx="24" cy="24" r="22" fill="#5a6068" stroke="#14161a" stroke-width="2"/><circle cx="24" cy="24" r="17" fill="#2a2e36" stroke="#b8c0c8"/><rect x="20" y="23" width="8" height="15" fill="#e8dcc0"/><path d="M24 8C28 14 30 17 27 20Q24 23 21 20C18 17 20 14 24 8Z" fill="#ffb040"/><path d="M24 14C26 17 26 19 24 20Q22 19 24 14Z" fill="#fff0c0"/>');
const SEAL = url('<circle cx="24" cy="24" r="21" fill="#2a1c10" stroke="#8a6a3a" stroke-width="2"/><path d="M12 38V20L24 8L36 20V38Z" fill="none" stroke="#d9b878" stroke-width="2"/><path d="M19 38V28Q24 21 29 28V38" fill="#ffb040" opacity=".85"/><path d="M24 8V3M21 5H27" stroke="#d9b878" stroke-width="1.6"/>');

const CSS = `
#vig-top,#vig-bar,#vig-quit{display:none;position:absolute;z-index:4}
body.vigil #vig-top,body.vigil #vig-quit{display:block}body.vigil #vig-bar{display:flex}
body.vigil #orbs,body.vigil #track,body.vigil #dwbadge,body.vigil #exposure,body.vigil #wardbadge,body.vigil #emoteslots,body.vigil #emotebtn,body.vigil #side{display:none!important}
body.vigil #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
body.vigil #mini,body.vigil #compass,body.vigil #chat{z-index:3}
#vig-top{left:8px;top:8px;width:196px;max-width:calc(100% - 128px);box-sizing:border-box;padding:6px 8px 8px;border-radius:10px}
#vig-top b{display:block;font:700 15px/1.25 Cinzel,serif;color:#f0cf8e}
#vig-top .sub{font:800 12px/1.3 Manrope,system-ui,sans-serif;font-variant-numeric:tabular-nums}
#vig-top .row{display:grid;gap:4px;margin-top:5px}
#vig-top .fires{grid-template-columns:repeat(3,1fr)}#vig-top .doors{grid-template-columns:repeat(4,1fr)}
#vig-top .g{position:relative;min-height:36px;padding:0;border-radius:6px;border:1px solid #000;background:#0c0806;color:#f2e4c6;overflow:hidden;font:800 10.5px/1.15 Manrope,system-ui,sans-serif}
#vig-top .g i{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#e07a20,#7a3008)}
#vig-top .doors .g i{background:linear-gradient(#8a6a40,#4a3418)}
#vig-top .g span{position:relative;text-shadow:0 1px 2px #000,0 0 3px #000}
#vig-top .g.low{border-color:#ff5a3a;box-shadow:0 0 8px #ff3a1a88;animation:vigpulse 1s infinite alternate}
@keyframes vigpulse{to{box-shadow:0 0 2px #ff3a1a22}}
#vig-bar{right:6px;bottom:10px;flex-direction:column;align-items:flex-end;gap:5px;max-width:calc(100% - 12px)}
#vig-bar .line{display:flex;gap:5px;justify-content:flex-end;flex-wrap:wrap}
#vig-bar button{position:relative;min-width:58px;min-height:48px;padding:3px 7px;font-size:12px}
#vig-bar button small{display:block;font:800 11px Manrope,system-ui,sans-serif;color:#ffe9b0}
#vig-quit{right:8px;top:128px;min-height:34px;padding:3px 10px;font-size:12px}
#vig-dark{position:absolute;inset:0;pointer-events:none;z-index:1;opacity:0;transition:opacity 1.2s}
body.vigil #vig-dark{opacity:1}
#vig-note{position:absolute;left:0;right:0;top:34%;z-index:3;padding:8px 12px;text-align:center;pointer-events:none;display:none;background:linear-gradient(90deg,#0000,#140a06ee 16%,#140a06ee 84%,#0000);font:700 17px/1.3 Cinzel,serif;color:#ffb08a;text-shadow:0 2px 3px #000}
@media(max-width:420px){#vig-top{width:184px}#vig-bar button{min-width:52px}}
`;

export function createLongNightUI({ THREE, net, view, esc, icon, stoneMap, fire, light, figureOf, myId, onEnter, onLeave }) {
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  make(document.head, 'style', 'vig-css').textContent = CSS;
  const dark = make(view, 'div', 'vig-dark');
  const top = make(view, 'div', 'vig-top', 'cru-wood');
  const bar = make(view, 'div', 'vig-bar');
  const note = make(view, 'div', 'vig-note');
  const quit = make(view, 'button', 'vig-quit', 'cru-btn red');
  quit.textContent = 'Flee';
  const camp = make(document.body, 'div', 'vig-camp', 'cru-veil');
  const card = make(document.body, 'div', 'vig-end', 'cru-veil');
  const sure = make(document.body, 'div', 'vig-sure', 'cru-veil');
  sure.innerHTML = `<div class="cru-card cru-wood" role="alertdialog" aria-modal="true"><h2>Flee the chapel?</h2>
    <p>You go back to the Sexton with your own things. You keep the marks for each wave already seen off.</p>
    <div class="cru-btns"><button class="cru-btn" data-no>Stand fast</button><button class="cru-btn red" data-yes>Flee</button></div></div>`;
  quit.onclick = () => sure.classList.add('open');
  sure.querySelector('[data-no]').onclick = () => sure.classList.remove('open');
  sure.querySelector('[data-yes]').onclick = () => { sure.classList.remove('open'); net.longNight('quit'); };

  let state = null, gear = null, campState = null, barKey = '', topKey = '';
  const struck = [0, 0, 0, 0];
  const lying = new Set();
  /* the fires and doors on screen, by tile */
  const fires = new Map(), doors = new Map();
  const slotOf = (x) => Math.floor((x - LONGNIGHT.x0) / (LONGNIGHT.w + LONGNIGHT.gap));

  /* ----- the Sexton ----- */

  const coin = `<img class="cru-coin" src="${MARK}" alt="Marks">`;
  function drawCamp() {
    const c = campState;
    if (!c) return;
    const row = (s) => {
      const owned = c.owned.includes(s.id);
      return `<div class="cru-row"><img class="cru-art" src="${icon(s.id)}" alt=""><span><b>${esc(s.name)}</b><small>${esc(s.line)}</small></span><button class="cru-btn" data-buy="${s.id}"${!owned && c.marks < s.marks ? ' disabled' : ''}>${owned ? 'Replace' : `${coin}${s.marks}`}</button></div>`;
    };
    const company = c.company.length ? `<p><b>Company (${c.company.length} of ${LONGNIGHT_MAX_PLAYERS}):</b> ${c.company.map(esc).join(', ')}</p>` : '<p class="cru-sub">No company is gathering.</p>';
    const wait = c.countdown ? `<p><b>Setting out in ${c.countdown}…</b></p>` : c.full ? '<p>Every chapel is taken. Wait a little.</p>' : '';
    camp.innerHTML = `<div class="cru-card cru-wood" role="dialog" aria-modal="true" aria-label="The Long Night">
      <h2>The Long Night</h2><div class="cru-sub">${esc(LONGNIGHT_NPC.name)}, ${esc(LONGNIGHT_NPC.title)}</div>
      <p>"Hold my chapel until dawn. Feed the fires, board the doors, and do not let the dark have it. I will lend you arms."</p>
      ${company}${wait}
      <div class="cru-btns"><button class="cru-btn on" data-go="alone">Go alone</button>${c.joined ? '<button class="cru-btn on" data-go="begin">Set out together</button>' : '<button class="cru-btn" data-go="join">Gather friends</button>'}</div>
      <div class="cru-btns">${c.joined ? '<button class="cru-btn" data-go="leave">Leave company</button>' : ''}<button class="cru-btn" data-close>Close</button></div>
      <p class="cru-sub">Your pack, gear, bank and coin are never at risk.</p>
      <div class="cru-marks">${coin} ${c.marks} Vigil Marks</div>
      <p class="cru-sub">Best: ${c.best} of ${LONGNIGHT_WAVES} waves • Dawns seen: ${c.dawns}</p>
      <h3>The Sexton's chest</h3>${LONGNIGHT_SHOP.map(row).join('')}
    </div>`;
    camp.querySelector('[data-close]').onclick = () => camp.classList.remove('open');
    camp.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => net.longNight(b.dataset.go)));
    camp.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => net.longNight('buy', { arg: b.dataset.buy })));
  }

  /* ----- through the night ----- */

  function drawTop() {
    const s = state;
    const key = JSON.stringify([s.wave, s.lull, s.left, s.hp, s.timber, s.fires, s.doors, s.kills]);
    if (key === topKey) return;
    topKey = key;
    const head = s.wave ? LONGNIGHT_HOURS[s.lull ? s.wave : s.wave - 1] : 'Dusk';
    const sub = s.lull ? `Wave ${s.wave + 1} of ${LONGNIGHT_WAVES} in ${s.lull}s` : `Wave ${s.wave} of ${LONGNIGHT_WAVES} • ${s.left} left`;
    const gauge = (kind, n, value, name) => `<button class="g${value <= 25 || (kind === 'door' && performance.now() - struck[n] < 2500) ? ' low' : ''}" data-${kind}="${n}" aria-label="${kind === 'fire' ? 'Feed the' : 'Board the'} ${name}: ${value}"><i style="height:${Math.min(100, value)}%"></i><span>${name}<br>${value}</span></button>`;
    top.innerHTML = `<b>${head}</b><div class="sub">${sub}</div>
      <div class="cru-meter"><i style="width:${(s.hp / LONGNIGHT_HP) * 100}%"></i><em>${s.hp} / ${LONGNIGHT_HP}</em></div>
      <div class="row fires">${s.fires.map((v, i) => gauge('fire', i, v, LONGNIGHT_FIRES[i].split(' ')[0])).join('')}</div>
      <div class="row doors">${s.doors.map((v, i) => gauge('door', i, v, LONGNIGHT_DOORS[i])).join('')}</div>`;
  }
  function drawBar() {
    const s = state;
    const key = JSON.stringify([s.bow, s.specialS, s.bandages, s.timber, s.down, s.fallen.map((f) => f[0])]);
    if (key === barKey) return;
    barKey = key;
    const raise = s.down ? '' : s.fallen.filter(([id]) => id !== myId()).map(([id, name]) => `<button class="cru-btn red" data-raise="${id}">Raise<small>${esc(name)}</small></button>`).join('');
    bar.innerHTML = s.down ? '' : `<div class="line">${raise}</div>
      <div class="line"><button class="cru-btn" data-act="take">Timber<small>${s.timber} of ${LONGNIGHT_TIMBER_MAX}</small></button>
      <button class="cru-btn" data-act="bandage"${s.bandages ? '' : ' disabled'}>Bandage<small>${s.bandages} left</small></button></div>
      <div class="line"><button class="cru-btn" data-act="swap">${s.bow ? 'Bow' : 'Sword'}<small>swap</small></button>
      <button class="cru-btn on" data-act="special"${s.specialS ? ' disabled' : ''}>${s.bow ? 'Volley' : 'Cleave'}<small>${s.specialS ? `${s.specialS}s` : 'ready'}</small></button></div>`;
    place();
  }
  /* on a narrow screen the chat box takes the bottom corner, so the buttons stand above it */
  function place() {
    const chat = view.querySelector('#chat');
    if (chat) bar.style.bottom = view.clientWidth < chat.offsetWidth + 220 ? `${chat.offsetHeight + 18}px` : '10px';
  }
  addEventListener('resize', () => state && setTimeout(place, 200));
  view.querySelector('#chat') && new ResizeObserver(() => state && place()).observe(view.querySelector('#chat'));
  /* one listener for each: their buttons are redrawn often, and a press must not fall between two */
  const press = (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    e.preventDefault();
    const d = b.dataset;
    if (d.fire !== undefined) net.longNight('feed', { n: Number(d.fire) });
    else if (d.door !== undefined) net.longNight('bar', { n: Number(d.door) });
    else if (d.raise !== undefined) net.longNight('raise', { n: Number(d.raise) });
    else net.longNight(d.act);
  };
  bar.addEventListener('pointerdown', press);
  top.addEventListener('pointerdown', press);

  function lie(id, down) {
    const g = figureOf(id);
    if (g) g.rotation.x = down ? -1.45 : 0;
  }
  function leave() {
    if (!state) return;
    state = null;
    gear = null;
    barKey = topKey = '';
    for (const id of lying) lie(id, false);
    lying.clear();
    document.body.classList.remove('vigil');
    sure.classList.remove('open');
    note.style.display = 'none';
    onLeave();
  }

  /* ----- the chapel ----- */

  const solid = (c, rough = 0.92, metal = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: rough, metalness: metal });
  const rock = (c) => Object.assign(solid(c, 0.97), { map: stoneMap, flatShading: true });
  const M = {
    stone: rock('#57534d'), dk: rock('#34322f'), moss: rock('#3a4030'), slab: rock('#69655c'), oak: solid('#8a6436', 0.8), dkoak: solid('#5e4022', 0.85),
    iron: solid('#26262a', 0.45, 0.7), cloth: solid('#3a1210'), bone: solid('#c8bca0'),
  };
  const part = (g, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  /* courses of broken stone up to a ragged top: no two blocks the same, and gaps where they have fallen */
  function stones(g, height, seed) {
    let n = seed;
    const roll = () => (n = (n * 75 + 74) % 65537) / 65537;
    for (let k = 0, y = 0; y < height; k++, y += 0.24) {
      const top = y + 0.24 >= height;
      let x = -0.51 - (k % 2) * 0.08;
      while (x < 0.5) {
        const w = Math.min(0.22 + roll() * 0.3, 0.53 - x);
        if (w > 0.08 && !(top && roll() < 0.45)) {
          const block = part(g, Box(w - 0.025, 0.215 - roll() * 0.03, 0.4 + roll() * 0.1), [M.stone, M.dk, M.stone, M.slab, M.dk, M.moss][Math.floor(roll() * (k ? 5 : 6))], x + w / 2, y + 0.12, (roll() - 0.5) * 0.05);
          block.rotation.set(0, (roll() - 0.5) * 0.1, (roll() - 0.5) * (top ? 0.22 : 0.04));
        }
        x += w;
      }
    }
    /* what has come down lies at the foot */
    for (let k = 0; k < 2; k++) if (roll() < 0.5) part(g, Box(0.12 + roll() * 0.12, 0.09, 0.12), M.dk, roll() - 0.5, 0.05, (k ? -1 : 1) * (0.3 + roll() * 0.12)).rotation.y = roll() * 3;
  }

  /** Builds one of the chapel's things (object type 'vigil') into the group `g`; `u` is its animation slot. */
  function thing(o, x, y, tile, g, u) {
    const seed = x * 7 + y * 13;
    g.rotation.y = o.face || 0;
    if (o.k === 'wall') stones(g, 1.2 + (seed % 4) * 0.22, seed);
    else if (o.k === 'low') stones(g, 0.45 + (seed % 3) * 0.12, seed);
    else if (o.k === 'pier') {
      part(g, Box(0.86, 2.1 + (seed % 3) * 0.3, 0.86), M.stone, 0, 1.05 + (seed % 3) * 0.15, 0);
      part(g, Box(1, 0.2, 1), M.dk, 0, 0.1, 0);
      part(g, Box(0.98, 0.14, 0.98), M.dk, 0, 2.16 + (seed % 3) * 0.3, 0);
    } else if (o.k === 'arch') {
      /* a tall window with its glass long gone */
      part(g, Box(1.02, 0.7, 0.5), M.stone, 0, 0.35, 0);
      for (const s of [-1, 1]) {
        part(g, Box(0.24, 1.3, 0.46), M.stone, s * 0.39, 1.35, 0);
        const lean = part(g, Box(0.17, 0.62, 0.42), M.dk, s * 0.2, 2.2, 0);
        lean.rotation.z = s * 0.72;
      }
      part(g, Box(0.06, 1.3, 0.07), M.iron, 0, 1.35, 0);
      part(g, Box(0.56, 0.06, 0.07), M.iron, 0, 1.3, 0);
    } else if (o.k === 'door') {
      for (const s of [-1, 1]) part(g, Box(0.16, 1.7, 0.56), M.dk, s * 0.5, 0.85, 0);
      part(g, Box(1.2, 0.2, 0.56), M.dk, 0, 1.78, 0);
      const boards = [0, 1, 2, 3].map((k) => {
        const b = new THREE.Group();
        b.position.set(0, 0.26 + k * 0.38, k % 2 ? 0.07 : -0.05);
        b.rotation.z = [0.09, -0.12, 0.06, -0.08][k];
        const dyn = (m) => ((m.userData.dyn = true), m);
        dyn(part(b, Box(0.92, 0.24, 0.09), k % 2 ? M.oak : M.dkoak));
        for (const s of [-1, 1]) dyn(part(b, Box(0.06, 0.06, 0.13), M.iron, s * 0.37, 0, 0));
        g.add(b);
        return b;
      });
      doors.set(tile, { boards, slot: slotOf(x), n: o.n });
    } else if (o.k === 'fire') {
      part(g, Cyl(0.46, 0.34, 0.16, 10), M.dk, 0, 0.08, 0);
      part(g, Cyl(0.3, 0.16, 0.3, 10), M.iron, 0, 0.3, 0);
      part(g, Cyl(0.44, 0.34, 0.14, 10), M.iron, 0, 0.5, 0);
      const blaze = new THREE.Group();
      blaze.position.y = 0.55;
      g.add(blaze);
      fire(blaze, u);
      /* the glow lies on the ground, not across the rim of the bowl */
      const glow = blaze.children[0];
      glow.userData.dyn = true;
      glow.position.y = 0.05;
      g.add(glow);
      light(x + 0.5, 1.5, y + 0.5);
      fires.set(tile, { blaze, glow, slot: slotOf(x), n: o.n, at: 0.7 });
    } else if (o.k === 'wood') {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) {
        const log = part(g, Cyl(0.11, 0.11, 0.86, 7), (r + k) % 2 ? M.oak : M.dkoak, -0.33 + k * 0.22 + r * 0.11, 0.11 + r * 0.19, 0);
        log.rotation.x = Math.PI / 2;
      }
      for (const s of [-1, 1]) part(g, Box(0.08, 0.7, 0.08), M.iron, s * 0.47, 0.35, 0);
      part(g, Box(0.06, 0.5, 0.06), M.dkoak, 0.3, 0.72, 0.1).rotation.z = -0.5;
      part(g, Box(0.2, 0.14, 0.05), M.iron, 0.42, 0.95, 0.1).rotation.z = -0.5;
    } else if (o.k === 'altar') {
      part(g, Box(1, 0.16, 0.8), M.dk, 0, 0.08, 0);
      part(g, Box(0.8, 0.6, 0.55), M.slab, 0, 0.46, 0);
      part(g, Box(0.92, 0.12, 0.66), M.slab, 0, 0.82, 0);
      part(g, Box(0.3, 0.42, 0.68), M.cloth, 0, 0.68, 0.01);
      part(g, Box(0.07, 0.62, 0.07), M.iron, 0, 1.18, -0.16);
      part(g, Box(0.34, 0.07, 0.07), M.iron, 0, 1.32, -0.16);
      for (const s of [-1, 1]) {
        part(g, Cyl(0.04, 0.05, 0.22, 6), M.bone, s * 0.32, 0.99, 0.1);
        part(g, Box(0.04, 0.07, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb050').multiplyScalar(2) }), s * 0.32, 1.14, 0.1);
      }
    } else if (o.k === 'pew') {
      part(g, Box(0.96, 0.08, 0.34), M.dkoak, 0, 0.36, 0);
      part(g, Box(0.96, 0.42, 0.07), M.dkoak, 0, 0.56, 0.17);
      for (const s of [-1, 1]) part(g, Box(0.08, 0.36, 0.34), M.oak, s * 0.42, 0.18, 0);
    } else if (o.k === 'grave') {
      const h = 0.5 + (o.n || 0) * 0.14;
      part(g, Box(0.56, 0.08, 0.7), M.moss, 0, 0.04, 0.2);
      if (o.n === 2) {
        part(g, Box(0.14, 0.92, 0.12), M.stone, 0, 0.46, -0.2);
        part(g, Box(0.5, 0.14, 0.12), M.stone, 0, 0.64, -0.2);
      } else {
        part(g, Box(0.46, h, 0.13), M.stone, 0, h / 2, -0.2).rotation.z = ((seed % 5) - 2) * 0.05;
        part(g, Cyl(0.23, 0.23, 0.13, 12), M.stone, -((seed % 5) - 2) * 0.05 * (h / 2), h - 0.01, -0.2).rotation.x = Math.PI / 2;
        part(g, Box(0.24, 0.04, 0.02), M.dk, 0, h * 0.72, -0.125);
      }
    }
  }

  function chapelFrame() {
    const slot = state ? slotOf(state.origin[0]) : -1;
    for (const d of doors.values()) {
      const hp = d.slot === slot ? state.doors[d.n] : 100;
      d.boards.forEach((b, k) => (b.visible = hp > k * 25));
    }
    for (const f of fires.values()) {
      const fuel = f.slot === slot ? state.fires[f.n] : 70;
      f.at += ((fuel <= 0 ? 0 : 0.55 + (fuel / LONGNIGHT_FUEL_MAX) * 0.95) - f.at) * 0.1;
      f.blaze.visible = f.glow.visible = f.at > 0.05;
      f.blaze.scale.setScalar(Math.max(0.001, f.at));
    }
  }

  /* ----- the page that closes the night ----- */

  function showEnd(p) {
    const head = p.how === 'dawn' ? 'DAWN' : p.how === 'dark' ? 'THE DARK TOOK IT' : p.how === 'quit' ? 'YOU FLED' : 'OVERRUN';
    const title = p.how === 'dawn' ? 'The chapel held' : `${p.waves} of ${LONGNIGHT_WAVES} waves held`;
    const rows = [['Slain', p.kills], ['Logs on the fires', p.fed], ['Doors boarded', p.barred], ['Friends raised', p.raised], ['Vigil Marks', `${coin}+${p.marks}`]];
    card.innerHTML = `<div class="cru-page" role="dialog" aria-modal="true" aria-label="The night's end">
      <img class="seal" src="${SEAL}" alt=""><div class="over">CHRONICLE OF THE LONG NIGHT</div>
      <h2><small>${head}</small>${title}</h2>
      <div class="of">${p.how === 'dawn' ? `${p.fires} ${p.fires === 1 ? 'fire' : 'fires'} still burning` : 'The Sexton will open it again'}</div>
      ${rows.map(([k, v]) => `<div class="row"><span>${k}</span><i class="dots"></i><b>${v}</b></div>`).join('')}
      <button class="cru-btn on">Back to the Sexton</button></div>`;
    card.querySelector('button').onclick = () => card.classList.remove('open');
    card.classList.add('open');
  }

  return {
    get on() { return !!state; },
    get state() { return state; },
    get gear() { return state ? gear : null; },
    thing,
    talk() {
      net.longNight('open');
      camp.classList.add('open');
      drawCamp();
    },
    /** A press on one of the chapel's things. */
    tap(o) {
      if (!state) return;
      if (o.k === 'wood') net.longNight('take');
      else if (o.k === 'fire') net.longNight('feed', { n: o.n });
      else if (o.k === 'door') net.longNight('bar', { n: o.n });
    },
    label(o) {
      return { wood: 'Take timber', fire: `Feed the ${LONGNIGHT_FIRES[o.n]?.toLowerCase()}`, door: `Board the ${LONGNIGHT_DOORS[o.n]?.toLowerCase()} door`, grave: 'Look at the grave', altar: 'Look at the altar' }[o.k] || 'Examine';
    },
    /** True if the packet was the night's alone. */
    packet(p) {
      if (p.t === 'gear' && p.id === myId()) {
        gear = p.eq;
        return false; /* the figure is redrawn by whoever handles it next */
      }
      if (p.t === 'vigilcamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'vigil') {
        if (!p.on) return leave(), true;
        const first = !state;
        if (!first) p.doors.forEach((v, i) => v < state.doors[i] && (struck[i] = performance.now()));
        state = p;
        if (first) {
          camp.classList.remove('open');
          card.classList.remove('open');
          document.body.classList.add('vigil');
          onEnter();
        }
        drawTop();
        drawBar();
        const down = new Set(p.fallen.map((f) => f[0]));
        for (const id of lying) if (!down.has(id)) lie(id, false), lying.delete(id);
        for (const id of down) lying.add(id);
        const words = p.down ? 'You are down. Hold on.' : p.dark ? `Every fire is out! ${p.dark}s` : '';
        note.style.display = words ? 'block' : 'none';
        note.textContent = words;
        return true;
      }
      if (p.t === 'vigilend') return showEnd(p), true;
      return false;
    },
    frame() {
      chapelFrame();
      if (!state) return;
      for (const id of lying) lie(id, true);
      /* the dark stands as close as the fires let it */
      const warmth = state.fires.reduce((a, b) => a + b, 0) / (LONGNIGHT_FUEL_MAX * state.fires.length);
      const near = Math.round(18 + warmth * 34);
      if (near !== dark.near) {
        dark.near = near;
        dark.style.background = `radial-gradient(circle at 50% 50%,#0000 ${near + 8}%,#06081655 ${near + 30}%,#020308d8 ${near + 62}%)`;
      }
    },
    /** The little map, already turned and scaled to tiles. */
    mini(mg) {
      if (!state) return;
      const [wx, wy] = state.origin;
      mg.fillStyle = '#ffb040';
      mg.fillRect(wx, wy, 1.4, 1.4);
    },
    reset() {
      leave();
      camp.classList.remove('open');
      card.classList.remove('open');
      campState = null;
    },
  };
}
