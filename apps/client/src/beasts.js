// The Beast Triad on screen: the Tame Window over a beast brought low, the rider in the saddle, the companion at
// heel, the ride and throw buttons, and the Beasts page of the journal. The server decides every part of it;
// this draws what it says and asks for things. game.js hands in the few things only it knows.
import { CALMING_ITEM, SPECIES, SPECIES_BY_ID, SPECIES_BY_NPC, TETHERS, saddleTier, speciesOfCrate } from '@hollowmere/game-data';
import { CARGO_SLOTS, STABLE_SLOTS, STAMINA, TAME, TICK_MS, WARBAND_UNITS, tameChance, warbandSquad } from '@hollowmere/shared';
import { HIP_Y } from './models/figure.js';
import { SADDLE, saddleMesh } from './models/beasts.js';
import { metalOf } from './models/gear/tiers.js';
import './beasts.css';

const modelKey = (s) => s.npcKey ?? s.speciesId;
const ROLE = { MOUNT: 'Mount', COMPANION: 'Companion', BOTH: 'Mount and companion' };
const HELPS = { PACK_RETRIEVER: 'Fetches your kills\' drops', SCOUT_LIGHT: 'Lights the dark', COMBAT_SUPPORT: 'Backs you in a fight', PRESTIGE: 'Follows, and no more' };
const PERK = { ROAD_SPEED: 'Weak beasts let you pass on roads', CARGO_SLOTS: 'Four saddlebag slots', BOG_STRIDER: 'Mud does not slow it', DARK_RESIST: 'Does not tire in the dark woods', HEAT_RESIST: 'Does not tire on burnt ground' };
/** Names a tamed beast still answers to. Nobody remembers who first had them. */
const NAMES = ['Ansel', 'Brannoc', 'Cael', 'Dunna', 'Eska', 'Ferro', 'Gelt', 'Hask', 'Ilde', 'Joren', 'Kettle', 'Lathe', 'Morrow', 'Nib', 'Orra', 'Pell', 'Quill', 'Rusk', 'Sedge', 'Tam', 'Ulla', 'Vetch', 'Wren', 'Yarl'];
const answersTo = (id, species) => NAMES[(id * 7 + species.length * 3) % NAMES.length];

export function makeBeasts(host) {
  const { THREE, esc } = host;
  // game.js makes this before its scene exists, so the scene is asked for when something is put in it
  const scene = { add: (o) => host.scene().add(o), remove: (o) => host.scene().remove(o) };
  let mine = null, sent = '', roster = null;
  const steeds = new Map();   // player id -> { mount, pet }
  const windows = new Map();  // monster sid -> { from, until }
  const drawn = new Map();    // player id -> { mount, mountKey, pet, petKind, x, z, rot, phase }
  const faces = new Map();

  const hud = document.createElement('div');
  hud.id = 'beasthud';
  hud.innerHTML = '<button id="bthrow" hidden><b>Throw tether</b><small></small></button><button id="bride" hidden><span></span><i><u></u></i></button>';
  host.view.appendChild(hud);
  // On a phone they sit bottom left, under the thumb and clear of the orbs and emote buttons on the right:
  // just above the chat, however tall it is.
  const chat = host.view.querySelector('#chat');
  const foot = () => hud.style.setProperty('--beast-foot', `${host.view.clientHeight - chat.offsetTop + 8}px`);
  if (chat) { const watch = new ResizeObserver(foot); watch.observe(host.view); watch.observe(chat); }
  const throwBtn = hud.querySelector('#bthrow'), rideBtn = hud.querySelector('#bride');
  rideBtn.onclick = () => host.ride();
  throwBtn.onclick = () => { const t = Number(throwBtn.dataset.sid); if (t) host.send('throw', { target: t }); };

  const owned = (id) => { const b = mine?.list.find((x) => x[0] === id); return b ? SPECIES_BY_ID.get(b[1]) : null; };

  /* ----- what the server says ----- */
  function packet(p) {
    if (p.t === 'wbroster') {
      roster = p;
      host.changed();
      return true;
    }
    if (p.t === 'beasts') {
      mine = p;
      const key = JSON.stringify({ ...p, stamina: 0 });
      paintRide();
      if (key !== sent) { sent = key; host.changed(); }
      return true;
    }
    if (p.t === 'steed') {
      if (p.mount || p.pet) steeds.set(p.id, { mount: p.mount, pet: p.pet });
      else steeds.delete(p.id);
      return true;
    }
    if (p.t === 'tamewindow') {
      if (p.ticks > 0) windows.set(p.npc, { from: performance.now(), until: performance.now() + p.ticks * TICK_MS });
      else windows.delete(p.npc);
      if (p.caught) host.caught(p.npc);
      return true;
    }
    return false;
  }
  function reset() {
    mine = null; roster = null; sent = ''; steeds.clear(); windows.clear();
    for (const id of [...drawn.keys()]) undraw(id);
    paintRide(); throwBtn.hidden = true;
  }

  /* ----- the buttons ----- */
  function paintRide() {
    const s = mine && owned(mine.mount);
    rideBtn.hidden = !s || !host.online();
    if (!s) return;
    rideBtn.classList.toggle('on', mine.mounted);
    rideBtn.querySelector('span').textContent = mine.mounted ? 'Dismount' : 'Ride';
    rideBtn.querySelector('u').style.width = `${Math.round((mine.stamina / STAMINA.max) * 100)}%`;
    rideBtn.title = `${s.name}: stamina ${mine.stamina} of ${STAMINA.max}`;
  }

  /** The best tether carried that will hold this species, or null. */
  const tetherFor = (s) => TETHERS.find((t) => t.tier >= s.tier && host.count(t.key) > 0) ?? null;
  function odds(s) {
    return tameChance(host.level('taming'), s.tamingLevelReq, host.count(s.preferredBaitItemId) > 0, host.count(CALMING_ITEM) > 0);
  }
  /** Why the throw cannot be made yet, or null. */
  function lacking(s) {
    if (host.level('taming') < s.tamingLevelReq) return `Needs Taming ${s.tamingLevelReq}`;
    if (!tetherFor(s)) return `Needs a ${TETHERS.find((t) => t.tier >= s.tier).name.toLowerCase()}`;
    if (s.tier >= 3 && !host.count(s.preferredBaitItemId)) return `Needs ${host.itemName(s.preferredBaitItemId).toLowerCase()}`;
    return null;
  }
  let lastThrow = '';
  const reach = () => TAME.range + (host.worn?.('far_throw') ? 2 : 0);
  function paintThrow(now) {
    let best = null;
    for (const [sid, w] of windows) {
      if (now >= w.until) { windows.delete(sid); continue; }
      const m = host.monster(sid), s = m && SPECIES_BY_NPC.get(m.kind);
      if (!s || m.dead) continue;
      const d = host.distance(m);
      if (d <= reach() + 2 && (!best || d < best.d)) best = { sid, s, d };
    }
    const key = best ? `${best.sid}|${lacking(best.s) ?? Math.round(odds(best.s) * 100)}|${best.d > reach()}` : '';
    if (key === lastThrow) return;
    lastThrow = key;
    throwBtn.hidden = !best;
    if (!best) return;
    const why = lacking(best.s);
    throwBtn.dataset.sid = best.sid;
    throwBtn.classList.toggle('cant', !!why);
    throwBtn.querySelector('small').textContent = why ?? (best.d > reach() ? 'Get closer' : `${best.s.name} · ${Math.round(odds(best.s) * 100)}%`);
  }

  /** The amber bar over each beast whose window is open, drawn on the game's overlay. */
  function bars(g, now, at) {
    for (const [sid, w] of windows) {
      const m = host.monster(sid);
      if (!m || m.dead || now >= w.until) continue;
      const p = at(sid);
      if (!p) continue;
      const width = 158, left = Math.max(0, (w.until - now) / (w.until - w.from)), x = p[0] - width / 2, y = p[1] - 16;
      g.fillStyle = 'rgba(16,10,4,.88)'; g.fillRect(x - 3, y - 15, width + 6, 27);
      g.strokeStyle = '#d99a2b'; g.lineWidth = 1.5; g.strokeRect(x - 3, y - 15, width + 6, 27);
      g.fillStyle = '#4a3410'; g.fillRect(x, y, width, 8);
      g.fillStyle = '#f0ad2e'; g.fillRect(x, y, width * left, 8);
      g.font = '800 9px Manrope,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd98a';
      g.fillText('TAME WINDOW (HP < 35%)', p[0], y - 7);
      g.font = '700 12px Manrope,system-ui';
    }
  }

  /* ----- in the world ----- */
  function undraw(id) {
    const v = drawn.get(id);
    if (!v) return;
    if (v.mount) scene.remove(v.mount.g);
    if (v.pet) scene.remove(v.pet.g);
    drawn.delete(id);
  }
  function walk(r, ph, amt) {
    if (r.legs?.length === 4) r.legs.forEach((l, i) => (l.rotation.x = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * amt));
  }
  function alive(r, now, seed) {
    if (r.head) r.head.rotation.x = Math.sin(now / 900 + seed) * 0.06;
    if (r.tail) r.tail.rotation.y = Math.sin(now / 500 + seed) * 0.22;
    if (r.wings) r.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (0.12 + Math.sin(now / 90) * 0.38)));
    if (r.orbit) r.orbit.rotation.y = now / 650;
    if (r.core) r.core.scale.setScalar(1 + Math.sin(now / 170) * 0.15);
    if (r.torso) r.torso.scale.set(1, 1 + Math.sin(now / 760 + seed) * 0.025, 1);
  }
  /** Puts one player's beasts where they belong, after the walking pose: `f` their figure, `saddle` an item key. */
  function place(id, f, rot, moved, dt, now, saddle) {
    const st = steeds.get(id);
    let v = drawn.get(id);
    if (!st) { if (v) undraw(id); return null; }
    if (!v) drawn.set(id, (v = { mountKey: '', petKey: '', x: null, z: 0, rot, phase: 0, amt: 0, petPhase: 0 }));
    const ms = st.mount && SPECIES_BY_ID.get(st.mount), ps = st.pet && SPECIES_BY_ID.get(st.pet);
    const mountKey = ms ? `${modelKey(ms)}|${saddle ?? ''}` : '';
    if (mountKey !== v.mountKey) {
      if (v.mount) scene.remove(v.mount.g);
      v.mount = null; v.mountKey = mountKey;
      if (ms) {
        v.mount = host.creature(modelKey(ms));
        // others' saddles are not told to us: they ride on the metal the beast needs at least
        const tack = saddleMesh(modelKey(ms), metalOf(saddleTier(saddle) || ms.saddleTier).plate);
        if (tack) { tack.scale.setScalar(1 / v.mount.g.scale.x); v.mount.g.add(tack); }
        scene.add(v.mount.g);
      }
    }
    const petKey = ps ? modelKey(ps) : '';
    if (petKey !== v.petKey) {
      if (v.pet) scene.remove(v.pet.g);
      v.pet = null; v.petKey = petKey; v.x = null;
      if (ps) {
        v.pet = host.creature(petKey);
        if (petKey === 'thornwolf') v.pet.g.scale.multiplyScalar(0.72);
        scene.add(v.pet.g);
      }
    }
    const fx = f.g.position.x, fz = f.g.position.z, ground = f.g.position.y;
    v.amt += ((moved > 0.001 ? 1 : 0) - v.amt) * Math.min(1, dt * 10);
    v.phase += Math.min(moved, 0.4) * 2.4;
    if (v.mount) {
      const kind = modelKey(ms), at = SADDLE[kind], scale = v.mount.g.scale.x;
      v.mount.g.position.set(fx - Math.sin(rot) * at.z * scale, ground, fz - Math.cos(rot) * at.z * scale);
      v.mount.g.rotation.y = rot;
      walk(v.mount, v.phase, v.amt);
      alive(v.mount, now, id);
      const bob = Math.abs(Math.sin(v.phase)) * 0.06 * v.amt;
      v.mount.g.position.y += bob * 0.6;
      // astride: hips on the saddle, thighs forward and out, shins hanging
      f.g.position.y = ground + at.y * scale + 0.07 - HIP_Y * f.g.scale.y + bob;
      for (const l of f.legs) {
        const s = Math.sign(l.hip.position.x) || 1;
        l.hip.rotation.set(-1.25, 0, s * 0.46);
        l.knee.rotation.set(1.35, 0, -s * 0.2);
      }
    }
    if (v.pet) {
      // at heel: a pace behind and to the left, further back from something as long as a mount
      const back = v.mount ? 1.7 : 0.85, tx = fx - Math.sin(rot) * back + Math.cos(rot) * 0.75, tz = fz - Math.cos(rot) * back - Math.sin(rot) * 0.75;
      if (v.x === null || Math.hypot(tx - v.x, tz - v.z) > 8) { v.x = tx; v.z = tz; }
      const k = Math.min(1, dt * 5), dx = (tx - v.x) * k, dz = (tz - v.z) * k, step = Math.hypot(dx, dz);
      v.x += dx; v.z += dz;
      if (step > 0.004) v.rot = Math.atan2(dx, dz);
      v.petPhase += step * 6;
      const p = v.pet;
      p.g.position.set(v.x, host.height(v.x - 0.5, v.z - 0.5), v.z);
      if (p.float) p.g.position.y += p.float * (petKey === 'glow_moth' ? 0.55 : 0.6) + Math.sin(now / 420 + id) * 0.1;
      p.g.rotation.y = v.rot;
      walk(p, v.petPhase, step > 0.004 ? 1 : 0);
      alive(p, now, id + 2);
    }
    return v;
  }
  /** Each frame: `people` is [id, figure, rot, moved, saddle] for everyone in sight. */
  function frame(now, dt, people) {
    paintThrow(now);
    if (!steeds.size && !drawn.size) return;
    const seen = new Set();
    for (const [id, f, rot, moved, saddle] of people) { seen.add(id); place(id, f, rot, moved, dt, now, saddle); }
    for (const id of [...drawn.keys()]) if (!seen.has(id)) undraw(id);
  }
  /** What the player's own light should make of their beasts: how much stronger, and where it sits. */
  function light(id) {
    const v = drawn.get(id), st = steeds.get(id);
    if (!v || !st) return null;
    if (v.pet && SPECIES_BY_ID.get(st.pet)?.companionRole === 'SCOUT_LIGHT') return { k: 1.9, reach: 16, at: v.pet.g.position };
    if (v.mount && SADDLE[modelKey(SPECIES_BY_ID.get(st.mount))]?.hook) return { k: 1.45, reach: 13, at: null };
    return null;
  }
  const scouting = (id) => SPECIES_BY_ID.get(steeds.get(id)?.pet)?.companionRole === 'SCOUT_LIGHT';

  /* ----- menus ----- */
  function monsterMenu(sid, kind) {
    const s = SPECIES_BY_NPC.get(kind);
    if (!s || !sid || !host.online() || !windows.has(sid)) return [];
    return [[`Throw tether at <span class="mo">${esc(s.name)}</span>`, () => host.send('throw', { target: sid })]];
  }
  /** What to add to the sheet for a thing in the pack. */
  function itemMenu(item, slot) {
    const out = [];
    if (!host.online() || !mine) return out;
    if (speciesOfCrate(item)) out.push(['Open crate', () => host.send('unbox', { slot })]);
    if (saddleTier(item)) out.push(['Set on mount', () => host.send('saddle', { slot })]);
    if (owned(mine.mount)?.terrainPerk === 'CARGO_SLOTS') out.push(['Put in saddlebags', () => host.send('stow', { slot })]);
    return out;
  }
  const examine = (kind) => {
    const s = SPECIES_BY_NPC.get(kind);
    return s ? `It could be tamed. Wear it below 35% health, then throw. Taming ${s.tamingLevelReq}, favours ${host.itemName(s.preferredBaitItemId).toLowerCase()}.` : null;
  };

  /* ----- the journal page ----- */
  function face(s) {
    const kind = modelKey(s);
    let url = faces.get(kind);
    if (url !== undefined) return url;
    url = '';
    try { url = host.portrait(kind, 192); } catch (e) { console.warn('portrait not drawn:', kind, e); }
    faces.set(kind, url);
    return url;
  }
  const pic = (s) => `<img class="bs-face" src="${face(s)}" alt="" width="64" height="64">`;
  const btn = (act, label, data = '') => `<button data-bs="${act}" ${data}>${label}</button>`;

  function ownCard([id, key]) {
    const s = SPECIES_BY_ID.get(key);
    if (!s) return '';
    const riding = mine.mount === id, heel = mine.companion === id, d = `data-id="${id}"`;
    const acts = [];
    if (s.role !== 'COMPANION') acts.push(riding && mine.mounted ? btn('dismount', 'Dismount') : btn('mount', 'Ride', d));
    if (s.companionRole) acts.push(heel ? btn('dismiss', 'Send to kennel') : btn('summon', 'Summon', d));
    acts.push(btn('box', 'Crate for trade', d), btn('release', 'Set free', d));
    const state = riding ? (mine.mounted ? 'Ridden' : 'Saddled up') : heel ? 'At heel' : '';
    return `<div class="bs-card${riding || heel ? ' on' : ''}">${pic(s)}<div><b>${esc(s.name)}</b>${state ? ` <em>${state}</em>` : ''}<small>Answers to ${answersTo(id, key)}</small><div class="bs-acts">${acts.join('')}</div></div></div>`;
  }
  function tack() {
    const s = owned(mine.mount);
    if (!s) return '';
    const saddle = mine.saddle ? `${esc(host.itemName(mine.saddle))} ${btn('unsaddle', 'Take off')}` : 'None. Tap a saddle in your pack to set it on.';
    const needs = `needs tier ${s.saddleTier} saddle, Riding ${s.ridingLevelReq}`;
    let bags = '';
    if (s.terrainPerk === 'CARGO_SLOTS') {
      const at = new Map(mine.cargo.map(([i, k, q]) => [i, [k, q]]));
      bags = `<h4>Saddlebags</h4><div class="bs-bags">${Array.from({ length: CARGO_SLOTS }, (_, i) => {
        const c = at.get(i);
        return c ? `<button data-bs="take" data-slot="${i}" title="Take out ${esc(host.itemName(c[0]))}"><img src="${host.icon(c[0])}" alt="${esc(host.itemName(c[0]))}">${c[1] > 1 ? `<i>${c[1]}</i>` : ''}</button>` : '<span></span>';
      }).join('')}</div><p class="muted">Tap a thing in your pack to stow it, or a bag slot to take it out.</p>`;
    }
    return `<div class="bs-tack"><p><b>Saddle:</b> ${saddle} <small class="muted">(${needs})</small></p><p><b>Stamina:</b> ${mine.stamina} of ${STAMINA.max} <small class="muted">fills by a fire or well, and when you eat</small></p>${bags}</div>`;
  }
  function entry(s) {
    const bait = host.itemName(s.preferredBaitItemId);
    const use = [s.ridingLevelReq ? `Riding ${s.ridingLevelReq}: ${Math.round(s.speedBonusPercent * 100)}% faster than running${s.terrainPerk ? `. ${PERK[s.terrainPerk]}` : ''}` : null,
      s.companionRole ? `Companion ${s.companionLevelReq}: ${HELPS[s.companionRole]}` : null].filter(Boolean).join('<br>');
    const open = host.level('taming') >= s.tamingLevelReq;
    return `<div class="bs-card bs-lore${open ? '' : ' locked'}">${pic(s)}<div><b>${esc(s.name)}</b> <em>${ROLE[s.role]}</em><small>${esc(s.where)}</small>
      <dl><dt>Tame window</dt><dd>Below ${Math.round(s.tameHpThreshold * 100)}% health, Taming ${s.tamingLevelReq}, ${esc(TETHERS.find((t) => t.tier >= s.tier).name.toLowerCase())} or better</dd>
      <dt>Bait</dt><dd>${esc(bait)}${s.tier >= 3 ? ' (must have)' : ''}</dd><dt>Use</dt><dd>${use}</dd></dl></div></div>`;
  }
  /* who comes when you call: a place for each beast your Companion level allows; tap one to change its kind */
  function band() {
    if (!roster) return '';
    const kinds = Object.keys(WARBAND_UNITS).filter((k) => WARBAND_UNITS[k].level <= roster.level);
    const squad = warbandSquad(roster.picked, roster.level, roster.cap);
    const next = roster.level < 25 ? 'A second place opens at Companion 25.' : roster.level < 50 ? 'A third place opens at Companion 50.' : roster.level < 75 ? 'A fourth opens at Companion 75, once you hold the Bastion.'
      : !roster.trial ? 'Hold the Bastion to open a fourth place.' : roster.level < 99 ? 'A fifth place opens at Companion 99.' : '';
    return `<h3>Warband <small>${roster.cap} of 5</small></h3><p><button data-bs="wb-out">${roster.out ? 'Send them home' : 'Call your warband'}</button></p>
      <p>${squad.map((k, i) => `<button data-wb="${i}">${esc(WARBAND_UNITS[k].name)} <small>${WARBAND_UNITS[k].archetype.toLowerCase()}</small></button>`).join(' ')}</p>
      <p class="muted">Tap a beast to change it (${kinds.length} kinds known${kinds.length < 6 ? '; three more at Companion 40' : ''}). ${next}</p>`;
  }
  function html() {
    let own = '<p class="muted">Taming, riding and companions work when you are playing online.</p>';
    if (host.online() && mine) {
      const mounts = mine.list.filter(([, k]) => SPECIES_BY_ID.get(k)?.role !== 'COMPANION'), pets = mine.list.filter(([, k]) => SPECIES_BY_ID.get(k)?.role === 'COMPANION');
      const out = owned(mine.companion);
      own = `<h3>Stable <small>${mounts.length} of ${STABLE_SLOTS}</small></h3>${mounts.map(ownCard).join('') || '<p class="muted">Empty. A Pack Mule grazes near Hollowmere.</p>'}${tack()}
        <h3>Kennel <small>${pets.length} of ${mine.kennel}</small></h3>${pets.map(ownCard).join('') || '<p class="muted">Empty. More slots open at 15, 60 and 150 Renown.</p>'}
        ${out?.companionRole === 'PACK_RETRIEVER' ? `<p>Fetching your drops: ${btn('fetch', mine.fetch ? 'On' : 'Off')}</p>` : ''}`;
    }
    return `<div class="bs">${host.online() ? band() : ''}${own}<h3>Bestiary</h3><p class="muted">Cold has driven them down from the high places. Fight one to under a third of its health, then throw a tether while the amber bar shows. Cook their bait, brew a calming draught for better odds.</p>${SPECIES.filter((s) => s.npcKey).map(entry).join('')}</div>`;
  }
  function bind(panel) {
    if (host.online() && !roster) host.warband('open');
    panel.querySelectorAll('[data-wb]').forEach((b) => (b.onclick = () => {
      const kinds = Object.keys(WARBAND_UNITS).filter((k) => WARBAND_UNITS[k].level <= roster.level);
      const squad = warbandSquad(roster.picked, roster.level, roster.cap), i = Number(b.dataset.wb);
      squad[i] = kinds[(kinds.indexOf(squad[i]) + 1) % kinds.length];
      host.warband('pick', { kinds: squad });
    }));
    panel.querySelectorAll('[data-bs]').forEach((b) => (b.onclick = () => {
      const act = b.dataset.bs;
      if (act === 'wb-out') return host.warband(roster.out ? 'dismiss' : 'call');
      if (act === 'release' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to set free'; return; }
      host.send(act, { ...(b.dataset.id ? { id: Number(b.dataset.id) } : {}), ...(b.dataset.slot !== undefined ? { slot: Number(b.dataset.slot) } : {}) });
    }));
  }

  return {
    gone: (id) => { steeds.delete(id); undraw(id); },
    packet, reset, frame, bars, light, scouting, monsterMenu, itemMenu, examine, html, bind,
    mounted: (id) => !!steeds.get(id)?.mount,
    saddle: () => mine?.saddle ?? null,
    state: () => mine,
    portrait: (key) => { const s = SPECIES_BY_ID.get(key); return s ? face(s) : ''; },
  };
}
