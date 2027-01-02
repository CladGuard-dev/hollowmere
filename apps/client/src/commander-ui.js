/**
 * Commander Mode on screen. A commander gets a war map over the whole screen, showing only what the server says
 * their squad can see. A fighter plays in the world as usual, with what the commander has built standing in it.
 * The server decides everything; this shows it and asks.
 */
import { ABILITIES, BARRAGE_RADIUS, COMMANDER_TEAMS, CRUCIBLE_NPC, PING_KINDS, SHRINE_RADIUS } from '@hollowmere/shared';
import { CRUCIBLE_CENTRE } from '@hollowmere/world';
import { showCamp, showResult, veil } from './minigame-ui.js';

const PINGS = { attack: ['Attack', '#a80c18'], defend: ['Defend', '#1c4a80'], loot: ['Loot', '#8a6208'], retreat: ['Retreat', '#4a3066'] };
const SHORT = { ward: 'Ward', wall: 'Wall', shrine: 'Shrine', barrage: 'Barrage', beacon: 'Beacon' };
const TEAM_COLOUR = ['#5f86a8', '#b0502a'];
/* the same two, for cloth and paint in the world, where the map's shades look washed */
const TEAM_DEEP = ['#1f3f5c', '#6e2a12'];
const FIELD = 32;

const CSS = `
body.cmd #orbs,body.cmd #track,body.cmd #dwbadge,body.cmd #exposure,body.cmd #wardbadge,body.cmd #emoteslots,body.cmd #emotebtn,body.cmd #beasthud{display:none!important}
body.cmd #side{display:none!important}
body.cmd #app{grid-template-columns:1fr!important;grid-template-rows:minmax(0,1fr)!important}
#cmd-map{position:fixed;inset:0;z-index:8;display:none;flex-direction:column;background:#0b0807;color:#eadfc8;font:700 12px/1.3 Manrope,system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
#cmd-map.open{display:flex}
#cmd-top{display:flex;align-items:center;gap:8px;padding:calc(6px + env(safe-area-inset-top)) 8px 6px;border-bottom:2px solid #6a4e2a;background:linear-gradient(#241a12,#120d09)}
#cmd-top b{display:block;font:700 14px Cinzel,serif;color:#f0cf8e;white-space:nowrap}
#cmd-top .grow{flex:1;min-width:0}
#cmd-top .ess{font:800 20px Cinzel,serif;color:#ffb24a;text-align:right;white-space:nowrap}
#cmd-top .ess small{display:block;font:700 10px Manrope,system-ui,sans-serif;color:#a8987c}
#cmd-view{flex:1;min-height:0;position:relative}
#cmd-view canvas{position:absolute;inset:0;width:100%;height:100%}
#cmd-say{position:absolute;left:8px;right:8px;top:6px;text-align:center;pointer-events:none;text-shadow:0 1px 3px #000,0 0 6px #000;color:#ffd9a0}
#cmd-bar{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;padding:6px 6px calc(6px + env(safe-area-inset-bottom));border-top:2px solid #6a4e2a;background:linear-gradient(#241a12,#120d09)}
#cmd-bar button{min-height:46px;padding:2px;font-size:11.5px;line-height:1.15}
#cmd-bar button small{display:block;font:700 10px Manrope,system-ui,sans-serif;color:#c9a870}
#cmd-bar .ping{grid-column:span 5;display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
#cmd-bar .ping button{min-height:40px}
#cmd-bar button.sel{border-color:#ffc864;box-shadow:0 0 0 2px #ffb040,0 0 12px #ffb04088;background:linear-gradient(#5a3a16,#2c1c0a)}
@media(orientation:landscape){#cmd-map{display:none;grid-template-columns:minmax(0,1fr) 250px;grid-template-rows:auto minmax(0,1fr)}#cmd-map.open{display:grid}
  #cmd-top{grid-column:1/3}#cmd-bar{grid-template-columns:repeat(2,1fr);align-content:start;border-top:0;border-left:2px solid #6a4e2a;overflow:auto}#cmd-bar .ping{grid-column:span 2;grid-template-columns:repeat(2,1fr)}
  #cmd-bar button{min-height:38px}#cmd-bar .ping button{min-height:34px}}
#cmd-hud{position:absolute;left:8px;top:8px;z-index:4;display:none;min-width:170px;max-width:calc(100% - 132px);padding:5px 9px 7px;border-radius:9px;border:1px solid #8a6a3a;background:#160f0ae6}
body.cmd #cmd-hud.on{display:block}
#cmd-hud b{display:block;font:700 13px/1.3 Cinzel,serif;color:#f0cf8e}
#cmd-hud div{font:700 11.5px/1.35 Manrope,system-ui,sans-serif;color:#e8dcc8}
#cmd-hud .cru-meter{margin-top:3px}
#cmd-leave{position:absolute;display:none;right:8px;top:128px;z-index:4;min-height:34px;padding:3px 10px;font-size:12px}
body.cmd #cmd-leave.on{display:block}
`;

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createCommanderUI({ THREE, scene, net, view, esc, std, world, tileAt, groundY, me, myId, monBody, ensureItem, cut, fire, quench, seal, sound, onEnter, onLeave }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const make = (parent, tag, id, cls = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  };
  const camp = veil('cmd-camp'), card = veil('cmd-end');
  const map = make(document.body, 'div', 'cmd-map'), top = make(map, 'div', 'cmd-top'), holder = make(map, 'div', 'cmd-view'), canvas = make(holder, 'canvas'), sayEl = make(holder, 'div', 'cmd-say'), bar = make(map, 'div', 'cmd-bar');
  const hud = make(view, 'div', 'cmd-hud'), leaveBtn = make(view, 'button', 'cmd-leave', 'cru-btn red');
  leaveBtn.textContent = 'Leave match';
  let state = null, campState = null, gear = null, chosen = 'attack', cursor = null, note = '', noteAt = 0, dressed = null;
  const C = CRUCIBLE_CENTRE;

  /* ----- the camp ----- */

  function drawCamp() {
    const c = campState;
    const status = c.busy ? 'The island is in use. You will cross when it is free.' : c.countdown ? `The skiffs leave in about ${c.countdown} seconds.` : 'The skiffs leave twenty seconds after someone is ready.';
    showCamp(camp, {
      name: 'Commander Mode', sub: ['MINIGAME', `${esc(CRUCIBLE_NPC.name)}, ${esc(CRUCIBLE_NPC.title)}`],
      say: 'One of you watches from my war table. Three go over the water. The watcher sees only what the three can.',
      note: `<b>Ready: ${c.commanders} to command, ${c.fighters} to fight.</b> ${status} Places nobody takes are filled by sworn hands, so you can play alone.`,
      under: 'Your pack, gear, bank and coin are never at risk. Five or more ready makes two squads of players, who are paid Crucible Marks.',
      buttons: c.queued
        ? [{ label: 'Leave the queue', press: () => net.commander('leave') }]
        : [{ label: 'Command', on: true, press: () => net.commander('join', { role: 'commander' }) }, { label: 'Fight', on: true, press: () => net.commander('join', { role: 'fighter' }) }],
    });
  }

  /* ----- the war map ----- */

  /* on a tall screen your own camp is at the foot and the enemy's at the head */
  function frameOf() {
    const w = canvas.width, h = canvas.height, tall = h > w, side = state.team ? -1 : 1;
    const s = tall ? Math.min(w / (FIELD * 1.15), h / (FIELD * 2)) : Math.min(w / (FIELD * 2), h / (FIELD * 1.4));
    return {
      s,
      to: (x, y) => (tall ? [w / 2 + (y - C.y) * side * s, h / 2 - (x - C.x) * side * s] : [w / 2 + (x - C.x) * side * s, h / 2 + (y - C.y) * side * s]),
      from: (px, py) => (tall ? [Math.round(C.x - ((py - h / 2) / s) * side), Math.round(C.y + ((px - w / 2) / s) * side)] : [Math.round(C.x + ((px - w / 2) / s) * side), Math.round(C.y + ((py - h / 2) / s) * side)]),
    };
  }

  /* the ground, inked once, as a hand would draw it on vellum */
  const INK_PX = 12, INK_TILES = 96;
  let land = null;
  const hash = (x, y) => {
    let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
  function ground() {
    if (land) return land;
    const size = INK_PX * INK_TILES, x0 = C.x - INK_TILES / 2, y0 = C.y - INK_TILES / 2;
    const blocked = (x, y) => !world.passable(x, y) && !world.walls.has(y * world.W + x) && tileAt(x, y) !== 1;
    /* two or more blocked neighbours make a wall; a lone blocked square is a tree or a stone */
    const wall = (x, y) => blocked(x, y) && blocked(x + 1, y) + blocked(x - 1, y) + blocked(x, y + 1) + blocked(x, y - 1) >= 2;
    /* a mask one pixel a square, stretched and cut at half way, comes out with rounded edges */
    const mask = (is) => {
      const small = document.createElement('canvas'), big = document.createElement('canvas');
      small.width = small.height = INK_TILES;
      big.width = big.height = size;
      const s = small.getContext('2d');
      s.fillStyle = '#fff';
      for (let j = 0; j < INK_TILES; j++) for (let i = 0; i < INK_TILES; i++) if (is(x0 + i, y0 + j)) s.fillRect(i, j, 1, 1);
      const g = big.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(small, 0, 0, size, size);
      return g.getImageData(0, 0, size, size).data;
    };
    const walls = mask(wall), water = mask((x, y) => tileAt(x, y) === 1), road = mask((x, y) => [2, 3, 10].includes(tileAt(x, y))),
      court = mask((x, y) => tileAt(x, y) === 11), rough = mask((x, y) => [4, 5, 8, 9, 12].includes(tileAt(x, y)));
    const at = (m, px, py) => {
      /* the edge wanders a little, as a pen does */
      const wx = Math.round(px + (noise(px / 14, py / 14) - 0.5) * 7), wy = Math.round(py + (noise(px / 14 + 31, py / 14 + 17) - 0.5) * 7);
      return m[(Math.min(size - 1, Math.max(0, wy)) * size + Math.min(size - 1, Math.max(0, wx))) * 4 + 3] > 127;
    };
    const kinds = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
      kinds[y * size + x] = at(walls, x, y) ? 5 : at(water, x, y) ? 4 : at(road, x, y) ? 2 : at(court, x, y) ? 3 : at(rough, x, y) ? 1 : 0;
    const PAPER = [[150, 128, 86], [134, 110, 76], [194, 170, 122], [168, 154, 124], [74, 92, 96], [44, 30, 18]];
    land = document.createElement('canvas');
    land.width = land.height = size;
    const g = land.getContext('2d'), img = g.createImageData(size, size), px = img.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, k = kinds[i];
      let [r, gr, b] = PAPER[k];
      const grain = (noise(x / 38, y / 38) - 0.5) * 30 + (noise(x / 3, y / 3) - 0.5) * 16;
      r += grain; gr += grain; b += grain * 0.8;
      const other = (d) => (x >= d && kinds[i - d] !== k) || (x < size - d && kinds[i + d] !== k) || (y >= d && kinds[i - d * size] !== k) || (y < size - d && kinds[i + d * size] !== k);
      if (k === 5) {
        if ((x + y) % 9 < 2) (r += 34), (gr += 26), (b += 16);
      } else if (k === 3 && ((x % 24 < 1 && noise(x, y / 9) > 0.4) || (y % 24 < 1 && noise(x / 9, y) > 0.4))) (r -= 24), (gr -= 24), (b -= 20);
      else if (k === 4 && (y + Math.round(noise(x / 11, 0) * 6)) % 13 < 1) (r += 30), (gr += 34), (b += 34);
      const pen = k !== 0 && k !== 1 && other(k === 5 ? 3 : 2);
      if (pen || (k === 1 && other(1) && hash(x >> 2, y >> 2) > 0.5)) (r = 46), (gr = 30), (b = 18);
      px[i * 4] = r; px[i * 4 + 1] = gr; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    /* lone trees and stones, a few strokes each; round, so they read the same however the map is turned */
    g.strokeStyle = 'rgba(40,24,14,.85)';
    g.fillStyle = 'rgba(40,24,14,.7)';
    g.lineCap = 'round';
    g.lineWidth = 1.6;
    for (let j = 0; j < INK_TILES; j++) for (let i = 0; i < INK_TILES; i++) {
      const x = x0 + i, y = y0 + j;
      if (!blocked(x, y) || wall(x, y)) continue;
      const cx = (i + 0.5) * INK_PX, cy = (j + 0.5) * INK_PX, t = world.data.obj[y * world.W + x]?.t;
      g.beginPath();
      if (t === 'deadtree' || t === 'tree') {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + hash(i, j) * 6, r = 4 + hash(i + k, j) * 3;
          g.moveTo(cx, cy);
          g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.stroke();
      } else {
        g.arc(cx, cy, 2.4, 0, 7);
        g.fill();
      }
    }
    return land;
  }
  const fog = document.createElement('canvas');

  function drawMap(now) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(holder.clientWidth * dpr), h = Math.round(holder.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) (canvas.width = fog.width = w), (canvas.height = fog.height = h);
    const g = canvas.getContext('2d'), f = frameOf(), s = f.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#060405';
    g.fillRect(0, 0, w, h);
    /* the ground, turned the same way as everything on it */
    const half = INK_TILES / 2, o = f.to(C.x - half, C.y - half), ex = f.to(C.x - half + 1, C.y - half), ey = f.to(C.x - half, C.y - half + 1);
    g.imageSmoothingEnabled = true;
    g.setTransform((ex[0] - o[0]) / INK_PX, (ex[1] - o[1]) / INK_PX, (ey[0] - o[0]) / INK_PX, (ey[1] - o[1]) / INK_PX, o[0], o[1]);
    g.drawImage(ground(), 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    /* fog, with a soft hole about each thing of yours that sees */
    const fg = fog.getContext('2d');
    fg.globalCompositeOperation = 'source-over';
    fg.clearRect(0, 0, w, h);
    fg.fillStyle = 'rgba(16,10,6,.5)';
    fg.fillRect(0, 0, w, h);
    fg.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of state.sight) {
      const [px, py] = f.to(x, y), grad = fg.createRadialGradient(px, py, r * s * 0.7, px, py, r * s * 1.08);
      grad.addColorStop(0, '#000');
      grad.addColorStop(1, '#0000');
      fg.fillStyle = grad;
      fg.beginPath();
      fg.arc(px, py, r * s * 1.1, 0, 7);
      fg.fill();
    }
    g.drawImage(fog, 0, 0);
    const text = (t, x, y, size, colour = '#fff') => {
      g.font = `800 ${Math.round(size * dpr)}px Manrope,system-ui,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 3 * dpr;
      g.strokeStyle = '#000';
      g.strokeText(t, x, y);
      g.fillStyle = colour;
      g.fillText(t, x, y);
    };
    const dot = (x, y, r, fill, edge = '#000', line = 2) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = line * dpr;
      g.strokeStyle = edge;
      g.stroke();
    };
    const diamond = (x, y, r, fill) => {
      g.beginPath();
      g.moveTo(x, y - r);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r, y);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = 2 * dpr;
      g.strokeStyle = '#000';
      g.stroke();
    };
    for (const [x, y] of state.caches) {
      const [px, py] = f.to(x, y), w2 = 8 * dpr, h2 = 6 * dpr;
      g.fillStyle = '#c88a14';
      g.strokeStyle = '#1c1008';
      g.lineWidth = 2 * dpr;
      g.beginPath();
      g.moveTo(px - w2, py + h2);
      g.lineTo(px - w2, py - h2 * 0.3);
      g.quadraticCurveTo(px, py - h2 * 1.7, px + w2, py - h2 * 0.3);
      g.lineTo(px + w2, py + h2);
      g.closePath();
      g.fill();
      g.moveTo(px - w2, py - h2 * 0.1);
      g.lineTo(px + w2, py - h2 * 0.1);
      g.moveTo(px, py - h2 * 0.1);
      g.lineTo(px, py + h2 * 0.5);
      g.stroke();
      text('LOOT', px, py + 15 * dpr, 8.5, '#ffd880');
    }
    for (const [, kind, x, y, hp, mine] of state.things) {
      const [px, py] = f.to(x, y), edge = mine ? TEAM_COLOUR[state.team] : TEAM_COLOUR[1 - state.team];
      if (kind === 'wall') {
        g.fillStyle = '#8a4a20';
        g.fillRect(px - s / 2, py - s / 2, s, s);
        g.lineWidth = 2 * dpr;
        g.strokeStyle = edge;
        g.strokeRect(px - s / 2, py - s / 2, s, s);
      } else {
        if (kind === 'shrine') {
          g.beginPath();
          g.arc(px, py, SHRINE_RADIUS * s, 0, 7);
          g.fillStyle = '#1e8a3a33';
          g.fill();
        }
        dot(px, py, 9 * dpr, kind === 'beacon' ? '#c87808' : kind === 'shrine' ? '#1e7a34' : '#4a4060', edge, 2.5);
        text(kind === 'beacon' ? '★' : kind === 'shrine' ? '+' : '◉', px, py, 12);
        if (kind === 'beacon') dot(px, py, (13 + (Math.floor(now / 180) % 6) * 2) * dpr, '#0000', '#e8a020', 1.5);
      }
      if (hp < 100) {
        g.fillStyle = '#000';
        g.fillRect(px - 10 * dpr, py + 10 * dpr, 20 * dpr, 3 * dpr);
        g.fillStyle = '#c8902e';
        g.fillRect(px - 10 * dpr, py + 10 * dpr, (20 * dpr * hp) / 100, 3 * dpr);
      }
    }
    const tokens = state.units.map((u) => {
      const [px, py] = f.to(u[0], u[1]);
      return { u, px, py, room: (u[4] === 2 ? 8 : 14) * dpr };
    });
    for (let round = 0; round < 12; round++) {
      for (let a = 0; a < tokens.length; a++) for (let b = a + 1; b < tokens.length; b++) {
        const p = tokens[a], q = tokens[b];
        let dx = q.px - p.px, dy = q.py - p.py, d = Math.hypot(dx, dy);
        const want = p.room + q.room;
        if (d >= want) continue;
        if (d < 0.5) (dx = Math.cos(b * 2.4)), (dy = Math.sin(b * 2.4)), (d = 1);
        const push = (want - Math.hypot(q.px - p.px, q.py - p.py)) / 2;
        p.px -= (dx / d) * push; p.py -= (dy / d) * push;
        q.px += (dx / d) * push; q.py += (dy / d) * push;
      }
    }
    for (const { u: [, , hp, mine, kind, name], px, py } of tokens) {
      const colour = TEAM_COLOUR[mine ? state.team : 1 - state.team], r = (kind === 2 ? 6 : 10) * dpr;
      if (kind === 2) diamond(px, py, 8 * dpr, colour);
      else {
        dot(px, py, r, colour, kind === 0 ? '#fff' : '#000', 2);
        const role = /Bowman/.test(name) ? 'B' : /Pyre/.test(name) ? 'P' : /Reaver/.test(name) ? 'R' : (name[0] ?? '?').toUpperCase();
        text(role, px, py, 11);
        g.beginPath();
        g.arc(px, py, r + 3.5 * dpr, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.min(hp, 100)) / 100);
        g.lineWidth = 2.5 * dpr;
        g.strokeStyle = mine ? '#3aa050' : '#d02020';
        g.stroke();
      }
    }
    for (const [kind, x, y] of state.pings) {
      const [px, py] = f.to(x, y), [label, colour] = PINGS[kind];
      dot(px, py, (14 + (Math.floor(now / 200) % 3) * 2) * dpr, '#0000', colour, 3);
      text(label.toUpperCase(), px, py - 23 * dpr, 10, '#ffe9c0');
    }
    for (const [x, y, left] of state.barrages) {
      const [px, py] = f.to(x, y);
      dot(px, py, (BARRAGE_RADIUS + 0.5) * s, 'rgba(220,60,10,.38)', '#ff6a10', 2.5);
      text(String(Math.ceil(left * 0.6)), px, py, 16, '#ffd0a0');
    }
    if (cursor) {
      const [px, py] = f.to(cursor.x, cursor.y);
      dot(px, py, 12 * dpr, '#0000', '#ffd070', 2);
      dot(px, py, 2 * dpr, '#ffd070');
    }
  }

  function drawTop() {
    if (!state) return;
    const down = state.down ? ` · ${state.down} down` : '';
    top.innerHTML = `<button class="cru-btn red" data-a="leave">Leave</button><span class="grow"><b>${COMMANDER_TEAMS[state.team]} Sworn · ${clock(state.secs)}</b>
      <span>Your squad ${state.units.filter((u) => u[3] && u[4] !== 2).length}/3${down} · enemy down ${state.foeDown}</span></span><span class="ess">${state.essence}<small>ESSENCE</small></span>`;
    for (const b of bar.querySelectorAll('[data-a]')) {
      const a = b.dataset.a, def = ABILITIES[a];
      b.classList.toggle('sel', chosen === a);
      if (def) {
        const wait = a === 'barrage' && state.cool ? ` ${state.cool}s` : '';
        b.style.opacity = state.essence < def.cost || wait ? '.5' : '1';
        b.querySelector('small').textContent = `${def.cost}${wait}`;
      }
    }
  }
  bar.innerHTML = `<div class="ping">${PING_KINDS.map((k) => `<button class="cru-btn" data-a="${k}" style="border-color:${PINGS[k][1]}">${PINGS[k][0]}</button>`).join('')}</div>${Object.keys(ABILITIES)
    .map((k) => `<button class="cru-btn" data-a="${k}" aria-label="${ABILITIES[k].name}: ${ABILITIES[k].line}">${SHORT[k]}<small></small></button>`)
    .join('')}`;
  function choose(a) {
    if (!state) return;
    chosen = a;
    const def = ABILITIES[a];
    tell(def ? `${def.name}: ${def.line.toLowerCase()}. Tap the map.` : `${PINGS[a][0]}: tap where.`);
    drawTop();
  }
  function tell(t) {
    note = t;
    noteAt = performance.now();
  }
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-a]');
    if (b) e.preventDefault(), choose(b.dataset.a);
  });
  top.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-a="leave"]')) e.preventDefault(), net.commander('forfeit');
  });
  const place = (x, y) => {
    if ((PING_KINDS).includes(chosen)) net.commander('ping', { ping: chosen, x, y });
    else net.commander(chosen, { x, y });
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!state) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), f = frameOf();
    const [x, y] = f.from(((e.clientX - r.left) * canvas.width) / r.width, ((e.clientY - r.top) * canvas.height) / r.height);
    cursor = { x, y };
    place(x, y);
  });
  leaveBtn.onclick = () => net.commander('forfeit');

  /* a pad drives the map: the left stick moves the mark, A places, the bumpers choose */
  const held = [];
  const ORDER = [...PING_KINDS, ...Object.keys(ABILITIES)];
  function pad(dt) {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!gp) return;
    const down = (i) => gp.buttons[i]?.pressed && !held[i];
    const ax = Math.abs(gp.axes[0] ?? 0) > 0.2 ? gp.axes[0] : 0, ay = Math.abs(gp.axes[1] ?? 0) > 0.2 ? gp.axes[1] : 0;
    if (ax || ay) {
      const f = frameOf();
      cursor ??= { x: C.x, y: C.y };
      const [px, py] = f.to(cursor.fx ?? cursor.x, cursor.fy ?? cursor.y), speed = (canvas.height * dt) / 1600;
      const nx = px + ax * speed, ny = py + ay * speed, [x, y] = f.from(nx, ny);
      /* kept in fractions, so that a gentle push still gets there */
      const [x0, y0] = f.from(0, 0), [x1, y1] = f.from(f.s * 100, f.s * 100);
      cursor = { x, y, fx: x0 + ((x1 - x0) * nx) / (f.s * 100), fy: y0 + ((y1 - y0) * ny) / (f.s * 100) };
    }
    if (down(0) && cursor) place(cursor.x, cursor.y);
    if (down(4) || down(5)) choose(ORDER[(ORDER.indexOf(chosen) + (down(5) ? 1 : -1) + ORDER.length) % ORDER.length]);
    for (let i = 0; i < gp.buttons.length; i++) held[i] = gp.buttons[i].pressed;
  }

  /* ----- in the world, for a fighter ----- */

  const built = new Map(), marks = new Map();
  const mats = {};
  const mat = (name, colour, rough = 0.9) => {
    if (!mats[name]) (mats[name] = std(colour, rough, 0, { flatShading: true })), cut(mats[name]);
    return mats[name];
  };
  const light = (colour, opacity = 1) => {
    const m = new THREE.MeshBasicMaterial({ transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false, fog: false, side: THREE.DoubleSide });
    m.color.set(colour).convertSRGBToLinear();
    return m;
  };
  const add = (g, geo, m, x, y, z, ry = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    g.add(o);
    return o;
  };
  function ring(r, colour, opacity = 0.9) {
    const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.16, r, 40), light(colour, opacity));
    o.rotation.x = -Math.PI / 2;
    o.position.y = 0.09;
    return o;
  }
  function build(kind, x, y, mine) {
    const g = new THREE.Group(), team = TEAM_DEEP[mine ? state.team : 1 - state.team];
    if (kind === 'wall') {
      const rock = mat('rock', 0x35302c);
      add(g, new THREE.BoxGeometry(0.96, 0.9, 0.96), rock, 0, 0.45, 0);
      for (let i = 0; i < 4; i++) add(g, new THREE.ConeGeometry(0.2, 0.8 + (i % 2) * 0.4, 4), rock, -0.28 + (i % 2) * 0.56, 1.2, -0.28 + (i > 1) * 0.56, i);
      add(g, new THREE.BoxGeometry(1, 0.08, 1), light('#c84a08'), 0, 0.5, 0);
    } else if (kind === 'shrine') {
      /* a stone bowl of green fire among four cut stones */
      const stone = mat('stone', 0x4a4640), dark = mat('rock', 0x35302c), iron = mat('iron', 0x33333a, 0.5);
      add(g, new THREE.CylinderGeometry(0.44, 0.56, 0.18, 8), dark, 0, 0.09, 0);
      add(g, new THREE.CylinderGeometry(0.17, 0.26, 0.62, 8), stone, 0, 0.49, 0);
      add(g, new THREE.CylinderGeometry(0.44, 0.22, 0.24, 9), iron, 0, 0.92, 0);
      add(g, new THREE.TorusGeometry(0.43, 0.04, 5, 18), iron, 0, 1.04, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4, x2 = Math.cos(a) * 0.86, z2 = Math.sin(a) * 0.86;
        add(g, new THREE.BoxGeometry(0.22, 0.72, 0.15), stone, x2, 0.36, z2, -a + Math.PI / 2);
        add(g, new THREE.ConeGeometry(0.15, 0.22, 4), stone, x2, 0.83, z2, -a);
        add(g, new THREE.BoxGeometry(0.06, 0.3, 0.17), light('#1f8a34'), x2, 0.42, z2, -a + Math.PI / 2);
      }
      g.add(ring(SHRINE_RADIUS + 0.4, '#14602a', 0.85));
    } else if (kind === 'beacon') {
      add(g, new THREE.CylinderGeometry(0.1, 0.16, 2.2, 6), mat('pole', 0x2b1c10), 0, 1.1, 0);
      add(g, new THREE.CylinderGeometry(0.34, 0.2, 0.34, 7), mat('iron', 0x33333a, 0.5), 0, 2.3, 0);
      add(g, new THREE.OctahedronGeometry(0.3), light('#ff9a20'), 0, 2.72, 0);
      /* the signal: seen from far off by friend and foe */
      add(g, new THREE.CylinderGeometry(0.16, 0.3, 9, 8, 1, true), light('#e07808', 0.32), 0, 7, 0);
      g.add(ring(1.1, team));
    } else {
      /* a watch lantern: a caged violet flame hung from a staked post */
      const wood = mat('pole', 0x2b1c10), iron = mat('iron', 0x33333a, 0.5), stone = mat('stone', 0x4a4640);
      add(g, new THREE.CylinderGeometry(0.06, 0.09, 2.05, 6), wood, 0, 1.02, 0);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3, leg = add(g, new THREE.CylinderGeometry(0.035, 0.05, 0.9, 5), wood, Math.cos(a) * 0.2, 0.38, Math.sin(a) * 0.2);
        leg.rotation.set(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
        add(g, new THREE.DodecahedronGeometry(0.13), stone, Math.cos(a + 1) * 0.46, 0.09, Math.sin(a + 1) * 0.46, i);
      }
      add(g, new THREE.BoxGeometry(0.62, 0.08, 0.08), wood, 0.24, 2.02, 0);
      add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.18, 4), iron, 0.48, 1.9, 0);
      add(g, new THREE.ConeGeometry(0.22, 0.18, 4), iron, 0.48, 1.76, 0, Math.PI / 4);
      add(g, new THREE.BoxGeometry(0.3, 0.05, 0.3), iron, 0.48, 1.36, 0);
      for (const sx of [-0.13, 0.13]) for (const sz of [-0.13, 0.13]) add(g, new THREE.BoxGeometry(0.03, 0.34, 0.03), iron, 0.48 + sx, 1.52, sz);
      add(g, new THREE.ConeGeometry(0.12, 0.32, 6), light('#5c18b0'), 0.48, 1.54, 0);
      add(g, new THREE.SphereGeometry(0.06, 8, 6), light('#c8a0ff'), 0.48, 1.46, 0);
      add(g, new THREE.BoxGeometry(0.04, 0.6, 0.34), mat('cloth' + team, new THREE.Color(team).getHex()), -0.1, 1.55, 0.06, 0.2);
      g.add(ring(0.75, team, 0.75));
    }
    g.position.set(x + 0.5, groundY(x, y), y + 0.5);
    g.traverse((o) => (o.raycast = () => {}));
    scene.add(g);
    if (kind === 'shrine') fire(g, 0.98, 0.72, true), g.traverse((o) => (o.raycast = () => {}));
    return g;
  }
  const unbuild = (g) => {
    quench(g);
    scene.remove(g);
  };

  /* the banner planted where an order is given */
  const skins = {};
  function banner(kind) {
    if (!skins[kind]) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 96;
      const x = c.getContext('2d');
      x.fillStyle = PINGS[kind][1];
      x.beginPath();
      x.moveTo(0, 0); x.lineTo(64, 0); x.lineTo(64, 94); x.lineTo(48, 78); x.lineTo(32, 92); x.lineTo(16, 76); x.lineTo(0, 90);
      x.closePath(); x.fill();
      for (let i = 0; i < 380; i++) (x.fillStyle = `rgba(0,0,0,${0.08 + hash(i, 3) * 0.2})`), x.fillRect(hash(i, 1) * 64, hash(i, 2) * 74, 3, 1);
      x.strokeStyle = '#14100c'; x.lineWidth = 5; x.strokeRect(2.5, 2.5, 59, 68);
      x.strokeStyle = '#d8c8a0'; x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      if (kind === 'attack') { x.moveTo(16, 56); x.lineTo(48, 20); x.moveTo(48, 56); x.lineTo(16, 20); x.moveTo(14, 44); x.lineTo(28, 58); x.moveTo(50, 44); x.lineTo(36, 58); }
      else if (kind === 'defend') { x.moveTo(15, 18); x.lineTo(49, 18); x.lineTo(47, 40); x.quadraticCurveTo(44, 54, 32, 60); x.quadraticCurveTo(20, 54, 17, 40); x.closePath(); }
      else if (kind === 'loot') { x.moveTo(25, 22); x.lineTo(39, 22); x.moveTo(27, 24); x.bezierCurveTo(4, 44, 14, 60, 32, 60); x.bezierCurveTo(50, 60, 60, 44, 37, 24); }
      else { x.moveTo(46, 22); x.bezierCurveTo(56, 52, 36, 60, 18, 46); x.moveTo(18, 46); x.lineTo(34, 44); x.moveTo(18, 46); x.lineTo(22, 61); }
      x.stroke();
      const map2 = new THREE.CanvasTexture(c);
      map2.encoding = THREE.sRGBEncoding;
      skins[kind] = new THREE.MeshBasicMaterial({ map: map2, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false, fog: false });
    }
    const g = new THREE.Group(), wood = mat('pole', 0x2b1c10), iron = mat('iron', 0x33333a, 0.5), stone = mat('stone', 0x4a4640);
    add(g, new THREE.CylinderGeometry(0.045, 0.06, 2.7, 6), wood, 0, 1.35, 0);
    add(g, new THREE.ConeGeometry(0.09, 0.28, 4), iron, 0, 2.84, 0);
    add(g, new THREE.BoxGeometry(0.86, 0.06, 0.06), wood, 0, 2.52, 0);
    const cloth = new THREE.PlaneGeometry(0.76, 1.14, 6, 4), v = cloth.attributes.position;
    for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin(v.getX(i) * 9 + v.getY(i) * 3) * 0.05);
    add(g, cloth, skins[kind], 0, 1.93, 0.06);
    for (let i = 0; i < 4; i++) add(g, new THREE.DodecahedronGeometry(0.12), stone, Math.cos(i * 1.7) * 0.2, 0.07, Math.sin(i * 1.7) * 0.2, i);
    g.add(ring(1.3, PINGS[kind][1]));
    return g;
  }

  function drawWorld() {
    const live = new Set();
    world.walls.clear();
    const fighter = state.role === 'fighter';
    for (const [id, kind, x, y, , mine] of state.things) {
      if (kind === 'wall') world.walls.add(y * world.W + x);
      if (!fighter) continue;
      live.add(id);
      if (!built.has(id)) built.set(id, build(kind, x, y, mine));
    }
    for (const [id, g] of built) if (!live.has(id)) unbuild(g), built.delete(id);
    /* each mark is made once and stays until it is no longer spoken of */
    const wanted = new Set();
    const put = (key, x, y, make2) => {
      wanted.add(key);
      if (marks.has(key)) return;
      const o = make2();
      o.position.x = x + 0.5;
      o.position.z = y + 0.5;
      o.position.y += groundY(x, y);
      o.traverse((c) => (c.raycast = () => {}));
      scene.add(o);
      marks.set(key, o);
    };
    if (fighter) {
      for (const [kind, x, y] of state.pings) put(`ping:${kind}:${x}:${y}`, x, y, () => banner(kind));
      for (const [x, y] of state.caches) put(`cache:${x}:${y}`, x, y, () => {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), light('#a86c08'));
        gem.position.y = 0.6;
        return gem;
      });
      for (const [x, y] of state.barrages) put(`fire:${x}:${y}`, x, y, () => {
        const g = new THREE.Group(), disc = add(g, new THREE.CircleGeometry(BARRAGE_RADIUS + 0.5, 32), light('#a82000', 0.45), 0, 0.11, 0);
        disc.rotation.x = -Math.PI / 2;
        g.add(ring(BARRAGE_RADIUS + 0.6, '#e85800'));
        return g;
      });
    }
    for (const [key, o] of marks) if (!wanted.has(key)) scene.remove(o), marks.delete(key);
  }

  const bearing = (dx, dy) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
  function drawHud() {
    const mine = state.units.find((u) => u[3] && u[4] === 0 && u[0] === me().x && u[1] === me().y);
    const ping = state.pings.at(-1), p = me();
    const order = ping ? `<div style="color:#ffd9a0">Order: ${PINGS[ping[0]][0]}, ${Math.max(Math.abs(ping[1] - p.x), Math.abs(ping[2] - p.y)) > 2 ? `${bearing(ping[1] - p.x, ping[2] - p.y)} ${Math.max(Math.abs(ping[1] - p.x), Math.abs(ping[2] - p.y))} paces` : 'here'}</div>` : '<div>No order yet</div>';
    const html = `<b>${COMMANDER_TEAMS[state.team]} Sworn${mine ? ` · ${esc(mine[5])}` : ''}</b><div>${clock(state.secs)} · essence ${state.essence} · enemy down ${state.foeDown}</div>${order}
      <div class="cru-meter"><i style="width:${state.hp}%"></i><em>${state.hp ? `${state.hp} health` : 'Down: wait for a beacon'}</em></div>`;
    if (hud.innerHTML !== html) hud.innerHTML = html;
  }

  function leave() {
    const was = !!state;
    state = null;
    gear = null;
    cursor = null;
    world.walls.clear();
    for (const g of built.values()) unbuild(g);
    built.clear();
    for (const o of marks.values()) scene.remove(o);
    marks.clear();
    map.classList.remove('open');
    hud.classList.remove('on');
    leaveBtn.classList.remove('on');
    document.body.classList.remove('cmd');
    if (was) onLeave();
  }

  return {
    get on() { return !!state; },
    get commanding() { return state?.role === 'commander'; },
    get state() { return state; },
    get camp() { return campState; },
    get gear() { return gear; },
    reset() {
      leave();
      camp.classList.remove('open');
      card.classList.remove('open');
    },
    /** True if the player with this id is one of the other squad. */
    foe(id) { return !!state?.foes.includes(id); },
    /** A fighter pressing on an enemy wall, which has no figure of its own. */
    wallAt(x, y) {
      if (state?.role !== 'fighter' || !state.things.some((t) => t[1] === 'wall' && !t[5] && t[2] === x && t[3] === y)) return false;
      net.commander('ping', { x, y });
      return true;
    },
    /** The figure for a sworn hand or a hound. */
    model(key) {
      const hound = key.includes('hound'), team = Number(key.slice(-1));
      const r = monBody(hound ? 'thornwolf' : 'deepwild_poacher');
      if (hound) r.g.scale.multiplyScalar(0.8);
      const band = ring(0.55, TEAM_DEEP[team]);
      band.raycast = () => {};
      r.g.add(band);
      return r;
    },
    /** True if the packet was this feature's alone. */
    packet(p) {
      if (p.t === 'gear' && p.id === myId()) {
        /* a fighter is dressed a moment before the first word of the match arrives */
        dressed = p.eq;
        if (!state) return false;
        gear = p.eq;
        return true;
      }
      if (p.t === 'cmdcamp') {
        campState = p;
        if (p.open) camp.classList.add('open');
        if (camp.classList.contains('open')) drawCamp();
        return true;
      }
      if (p.t === 'cmd') {
        if (!p.on) return leave(), true;
        const first = !state;
        if (state && p.pings.length > state.pings.length && p.role === 'fighter') sound();
        state = p;
        if (first) {
          gear = p.role === 'fighter' ? dressed : null;
          camp.classList.remove('open');
          card.classList.remove('open');
          document.body.classList.add('cmd');
          map.classList.toggle('open', p.role === 'commander');
          hud.classList.toggle('on', p.role === 'fighter');
          leaveBtn.classList.toggle('on', p.role === 'fighter');
          chosen = 'attack';
          if (p.role === 'commander') tell('Your camp is at the foot of the map. Choose an order, then tap.');
          onEnter();
        }
        if (p.role === 'commander') drawTop();
        else drawHud();
        drawWorld();
        return true;
      }
      if (p.t === 'cmdend') {
        const won = p.won;
        showResult(card, {
          seal: seal(), over: 'Commander Mode', headline: p.draw ? 'THE DAY IS' : won ? 'YOUR SQUAD' : 'YOUR SQUAD', title: p.draw ? 'Drawn' : won ? 'Holds the field' : 'Is broken',
          of: p.sworn ? 'Against the Ember Sworn' : 'Squad against squad',
          rows: [['Enemies felled', p.kills], ['Time', clock(p.seconds)], ['Crucible Marks', p.marks]],
        });
        return true;
      }
      return false;
    },
    /** A message from the server while the map covers the chat. */
    heard(text) { if (state?.role === 'commander') tell(text); },
    frame(dt) {
      if (!state || state.role !== 'commander') return;
      const now = performance.now();
      pad(dt);
      const t = now - noteAt < 4500 ? note : '';
      if (sayEl.textContent !== t) sayEl.textContent = t;
      drawMap(now);
    },
  };
}
