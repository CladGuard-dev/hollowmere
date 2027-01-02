/**
 * The controller, joined to the game. Buttons become actions on the shared bus, and each action asks for
 * exactly what a tap or a click would have asked for: the server hears no difference and decides everything.
 * Everything it needs of the game comes in through `h`.
 */
import { ATTACK_SPELLS, CRUCIBLE_CONSUMABLES, TIER_NAMES } from '@hollowmere/shared';
import { WarbandChord, EXTRA, HoldConfirm, InputActionBus, PadReader, chooseContext, cleanProfile, cycleTarget, frontPick, rankTargets, steer, steerGoal, wheelSlice } from './core.ts';
import { browserPads, watchPad } from './gamepad.js';
import { closer, gameButtons, makeFocus, pressables, topPanel } from './pad-nav.js';
import { glyph, makePadUI } from './pad-ui.js';
import { bestFood, bestOf, categoryOf, isLantern, isRisky, isWick, nextWeapon } from './satchel.ts';

const SAVED = 'hm_pad', SLOTS = 'hm_padslots';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
const STEER_MS = 260, REACH = 6, LOCK_REACH = 14, QUICK_TAP_MS = 220;
const DIRS = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0] };
const SIDE_TABS = ['pack', 'gear', 'spells', 'skills', 'combat', 'quests', 'map', 'emotes', 'menu'];
const RUMBLE = {
  stagger: { ms: 150, weak: 0.35, strong: 0.45 }, broken: { ms: 200, weak: 0.5, strong: 0.35 },
  thrown: { ms: 230, weak: 0.3, strong: 0.6 }, gloom: { ms: 320, weak: 0.4, strong: 0.25 }, done: { ms: 60, weak: 0.3, strong: 0.1 },
};

export function makeController(h) {
  const { P, S, net } = h;
  const bus = new InputActionBus(h.tickMs), hold = new HoldConfirm(), focus = makeFocus();
  const ui = makePadUI(h);
  let profile = cleanProfile(read(SAVED));
  let slots = read(SLOTS) ?? {};
  const reader = new PadReader(profile);
  const source = globalThis.wyrdmerePadSource ?? browserPads();
  let padName = '';
  const usingPad = () => bus.lastActiveInputMode === 'GAMEPAD';
  const now = () => performance.now();
  const rumble = (k) => { if (profile.vibrationEnabled && usingPad()) source.rumble?.(RUMBLE[k]); };
  const def = (id) => h.item(id).gd ?? undefined;
  const slotOf = (id) => S.inv.findIndex((s) => s?.id === id);
  const names = (id) => h.item(id).n;

  /* ---------- which way of playing was used last ---------- */
  bus.onMode((m) => {
    document.body.dataset.input = m;
    if (m !== 'GAMEPAD') { putDown(); focus.clear(); side = false; ui.satchel(null); sat = null; ui.bar(null); ui.card(null); cardIs = ''; }
  });
  addEventListener('pointerdown', (e) => bus.used(e.pointerType === 'mouse' ? 'KEYBOARD_MOUSE' : 'TOUCH'), true);

  /* ---------- targets ---------- */
  let lock = null; // { kind: 'monster' | 'player', it }
  const PLAYER = 1e9;
  const spot = (o) => o.f?.g.position ?? o.r?.g.position ?? { x: o.x + 0.5, y: 0, z: o.y + 0.5 };
  const onMe = (o) => now() - (o.onMe ?? -1e9) < 8000;
  const far = (o) => Math.max(Math.abs(o.x - P.x), Math.abs(o.y - P.y));
  const staggerLeft = (m) => (m.poise ? (m.poise.broken > now() ? 0 : m.poise.left / m.poise.max) : 1);
  function targets() {
    const out = [];
    h.mons.forEach((m, i) => { if (!m.dead && m.near !== false && far(m) <= LOCK_REACH) out.push({ id: m.srv ?? -1 - i, kind: 'monster', x: m.x, y: m.y, threat: onMe(m) || (!m.srv && !!m.ag), stagger: staggerLeft(m), it: m }); });
    for (const r of h.remotes.values()) if (far(r) <= LOCK_REACH && (r.wanderer || h.attackable(r))) out.push({ id: PLAYER + r.id, kind: r.wanderer ? 'wanderer' : 'player', x: r.x, y: r.y, threat: onMe(r), stagger: 1, it: r });
    return out;
  }
  const lockId = (list) => list.find((t) => t.it === lock?.it)?.id ?? null;
  const lockOn = (t) => { lock = t ? { kind: t.kind, it: t.it } : null; };
  function lockHolds() {
    if (!lock) return false;
    const o = lock.it;
    return far(o) <= LOCK_REACH + 4 && (lock.kind === 'player' ? h.remotes.get(o.id) === o : !o.dead && h.mons.includes(o));
  }
  function strike() {
    if (!lock) return false;
    follow = null;
    if (lock.kind === 'player') { if (!h.attackable(lock.it)) return false; h.duel(lock.it); } else h.doMon(lock.it);
    return true;
  }
  /** Someone to fight without being told whom: only what is already fighting you, never a player who has done nothing. */
  const attacker = () => rankTargets(targets().filter((t) => t.threat), P.x, P.y)[0] ?? null;

  /* ---------- what A would use ---------- */
  let ahead = null;
  const HEAVY = { npc: -0.4, cru: -0.5, tree: 0.9, rock: 0.7, well: 1.4, signpost: 1.4 };
  function lookAhead() {
    const list = [], R = REACH;
    for (let y = P.y - R; y <= P.y + R; y++) for (let x = P.x - R; x <= P.x + R; x++) {
      const o = h.objAt(x, y), d = h.doorAt(x, y);
      if (o && h.usable(o)) list.push({ x, y, weight: o.t === 'cru' && !h.cru.on ? 0.8 : HEAVY[o.t] ?? 0.4, o, text: o.t === 'npc' ? `Talk to ${h.label(o).replace(/^Talk to /, '')}` : h.label(o) });
      else if (d) list.push({ x, y, weight: 1.2, d, text: d.gate ? 'Go through the gate' : 'Go through the door' });
      if (h.cru.on && h.cru.piles.has(h.tile(x, y))) list.push({ x, y, weight: -0.5, pile: h.tile(x, y), text: 'Search the fallen pack' });
    }
    for (const [gid, g] of h.grounds) if (!g.hidden && far(g) <= R) list.push({ x: g.x, y: g.y, weight: -0.6, gid, g, text: `Take ${names(g.k).toLowerCase()}` });
    for (const m of h.mons) if (!m.dead && far(m) <= R) list.push({ x: m.x, y: m.y, weight: 0.3, m, text: `Attack ${h.kind(m).n}` });
    for (const r of h.remotes.values()) if (r.wanderer && far(r) <= 3) list.push({ x: r.x, y: r.y, weight: 1, w: r, text: `Talk to ${r.name}` });
    return frontPick(list, P.x, P.y, Math.sin(P.dir ?? 0), Math.cos(P.dir ?? 0), R);
  }
  function use(t) {
    follow = null;
    if (t.o) h.interact(t.x, t.y, t.o);
    else if (t.d) h.doorWalk(t.d);
    else if (t.pile !== undefined) h.cru.pileAt(t.pile);
    else if (t.g) h.pick(t.gid, t.g);
    else if (t.m) { lockOn({ kind: 'monster', it: t.m }); h.doMon(t.m); }
    else if (t.w) net.wanderer(t.w.id);
  }

  /* ---------- the pack ---------- */
  const wear = (i) => { if (i >= 0) h.tapItem(i); return i >= 0; };
  let handNow = null, handWas = null, stepAt;
  const reachFor = (kind, none) => { const i = bestOf(kind, S.inv, def, h.level); if (i >= 0) wear(i); else ui.toast(none); };
  function light() {
    if (h.cru.on) return crucibleUse('wick');
    const wick = S.inv.findIndex((s) => s && isWick(s.id)), lamp = S.inv.findIndex((s) => s && isLantern(s.id)), worn = S.eq8[6] && isLantern(S.eq8[6]);
    if (worn && wick >= 0 && !h.wickLit()) return h.lightWick(wick);
    if (worn) return net.online ? net.unequip(6) : ui.toast('Your lantern is lit');
    if (lamp >= 0) return wear(lamp);
    if (wick >= 0) return h.lightWick(wick);
    ui.toast('You carry no wick or lantern');
  }
  const crucibleUse = (k) => (h.cru.state?.cons?.[k] ? net.crucible('use', { arg: k }) : ui.toast(`You have no ${{ vial: 'vials', bread: 'bread', wick: 'wicks', dip: 'dip' }[k]}`));
  const homeward = () => { const i = slotOf('hearthstone'); if (i >= 0) h.hearthstone(i); else if (net.online) net.magic('cast', { key: 'homeward' }); else ui.toast('You have no hearthstone'); };
  const beast = () => h.beasts.state();
  const ride = () => (net.online && beast()?.mount ? net.beast('ride') : ui.toast(net.online ? 'You have no mount set to ride' : 'Beasts come when you play online'));
  function companion() {
    const b = beast(), id = b?.companion ?? b?.list?.find(([, k]) => h.species(k)?.companionRole)?.[0];
    if (id == null) return ui.toast('You have no companion');
    net.beast(b.companion ? 'dismiss' : 'summon', { id });
  }
  const tether = () => { const b = document.getElementById('bthrow'); if (b && !b.hidden) b.click(); else ui.toast('Nothing here can be tethered yet'); };

  /* ---------- pins and following them ---------- */
  let turn = 0, follow = null, legAt = 0;
  const pins = () => h.pins();
  function followOn(t) {
    if (!follow) return;
    if (t - legAt < 700 || Math.max(Math.abs(P.x - follow.leg[0]), Math.abs(P.y - follow.leg[1])) > 5) return;
    legAt = t;
    const goal = h.aim();
    if (!goal) { follow = null; return; }
    if (Math.max(Math.abs(P.x - goal[0]), Math.abs(P.y - goal[1])) <= 2) { follow = null; ui.toast('You are there'); return; }
    const way = h.wayTo(goal);
    if (way.length < 2) { follow = null; ui.toast('The way there is not clear from here'); return; }
    follow.leg = way[way.length - 1];
    h.walkTo(...follow.leg);
  }

  /* ---------- actions: the same handlers for the pad, the keyboard and the buttons on screen ---------- */
  /** A hold that has run its course is news, not another press: the held button does its own work. */
  const on = (action, fn) => bus.on(action, (e) => { if (e.phase !== 'CONFIRMED') fn(e); });
  on('PRIMARY_ACTION', (e) => {
    if (e.phase !== 'PRESSED') return;
    if (lock && lockHolds() && strike()) return;
    if (e.context === 'COMBAT_DEEPWILD') { const t = attacker(); if (t) { lockOn(t); strike(); return; } }
    const t = lookAhead();
    if (t) use(t); else if (e.source === 'GAMEPAD') ui.toast('Nothing in reach');
  });
  on('SECONDARY_CANCEL', (e) => { if (e.phase !== 'PRESSED') return; if (lock) { lock = null; if (e.context !== 'WORLD') return; } follow = null; h.halt(); });
  on('WARBAND_ATTACK', () => h.warband?.order('attack'));
  on('WARBAND_HOLD', () => h.warband?.order('hold'));
  on('WARBAND_FOLLOW', () => h.warband?.order('follow'));
  on('WARBAND_WHEEL', () => { h.warband?.wheel(true); wheeling = true; });
  const chordLB = new WarbandChord();
  let wheeling = false;
  on('SPECIAL_ATTACK_1', () => (h.cru.on ? net.crucible('special') : S.eq8[0] && !h.spec().hidden ? net.special() : ui.toast('This weapon has no special attack')));
  on('SPECIAL_ATTACK_2', () => { const i = handWas ? slotOf(handWas) : -1; if (i >= 0) wear(i); else reachFor('melee', 'No other weapon to hand'); });
  on('TOGGLE_MOUNT', ride);
  on('USE_LANTERN_OR_WICK', light);
  on('CYCLE_TARGET', () => {
    const list = targets(), id = cycleTarget(list, lockId(list), P.x, P.y);
    if (id === null) { lock = null; return ui.toast('No one to fight near by'); }
    lockOn(list.find((t) => t.id === id));
  });
  const cycle = (d) => (e) => {
    if (e.context === 'WORLD') {
      const n = pins().length;
      if (!n) return ui.toast('Nothing is marked');
      turn = (turn + d + n) % n;
      return ui.toast(pins()[0][3] ?? 'Marked');
    }
    if (e.context === 'CRUCIBLE') { const w = h.cru.state?.weapons ?? []; if (w.length > 1) net.crucible('swap', { n: ((h.cru.state.held ?? 0) + d + w.length) % w.length }); return; }
    const staff = S.eq8[0] && def(S.eq8[0])?.equip?.weaponType === 'staff';
    if (staff && net.online && h.magic()) {
      const known = [0, ...ATTACK_SPELLS.map((s, i) => (h.level('magic') >= s.level ? i + 1 : 0)).filter(Boolean)], at = known.indexOf(h.magic().spell), to = known[(Math.max(0, at) + d + known.length) % known.length];
      net.magic('spell', { key: String(to) });
      return ui.toast(to ? ATTACK_SPELLS[to - 1].name : 'Staff strike');
    }
    const i = nextWeapon(S.inv, def, h.level, d, stepAt);
    if (i < 0) return ui.toast('No other weapon to hand');
    stepAt = i;
    ui.toast(names(S.inv[i].id));
    wear(i);
  };
  on('CYCLE_HOTBAR_PREV', cycle(-1));
  on('CYCLE_HOTBAR_NEXT', cycle(1));
  on('TOGGLE_DEEDS_JOURNAL', (e) => openSide('quests', e.source));
  on('TOGGLE_MAP_OR_GLOOM', (e) => {
    if (e.context === 'CRUCIBLE') return showCard(cardIs === 'gloom' ? '' : 'gloom');
    if (e.context === 'COMBAT_DEEPWILD' && S.danger && e.source === 'GAMEPAD') return showCard(cardIs === 'depth' ? '' : 'depth');
    h.bigMap.open();
  });
  on('FORFEIT_CRUCIBLE', (e) => { if (e.phase === 'PRESSED') document.getElementById('cru-forfeit')?.click(); });
  on('TOGGLE_STREAMER_PRIVACY', () => { h.setStreamer(!h.streamer()); ui.toast(`Streamer mode ${h.streamer() ? 'on' : 'off'}`); });

  /* sticks */
  let steering = false, steerAt = 0, goal = '', afterPanel = false;
  on('MOVE_VECTOR', (e) => {
    if (e.phase === 'RELEASED') { if (steering) { steering = false; goal = ''; h.halt(); } return; }
    follow = null;
    if (e.timestampMs - steerAt < STEER_MS) return;
    const v = steer(e.vector.x, e.vector.y, h.cam.yaw), to = steerGoal(P.x, P.y, v.x, v.y, 4, (x0, y0, x1, y1) => h.canStep(x0, y0, x1 - x0, y1 - y0));
    if (!to) return;
    const run = S.run && e.vector.magnitude > 0.72, key = `${to},${run}`;
    steering = true;
    if (key === goal) return;
    goal = key; steerAt = e.timestampMs;
    if (h.steerTo(to[0], to[1], run)) goal = '';
  });
  let snap = null;
  function turnCamera(v, dt) {
    if (!v.magnitude) return;
    snap = null;
    /* gentle near the middle, quick at the edge */
    const k = v.magnitude * (0.45 + 0.55 * v.magnitude);
    h.cam.yaw -= (v.x / v.magnitude) * k * 3.1 * dt;
    h.cam.pitch = Math.min(1.35, Math.max(0.22, h.cam.pitch + (v.y / v.magnitude) * k * 1.7 * dt * (profile.invertCameraY ? -1 : 1)));
  }

  /* ---------- keyboard: the same actions, on letters nothing else used ---------- */
  const KEYS = { e: 'PRIMARY_ACTION', q: 'SPECIAL_ATTACK_1', r: 'TOGGLE_MOUNT', f: 'USE_LANTERN_OR_WICK', t: 'CYCLE_TARGET', j: 'TOGGLE_DEEDS_JOURNAL', m: 'TOGGLE_MAP_OR_GLOOM' };
  /** Asking twice before the server's next tick would undo these. */
  const ONCE = new Set(['SPECIAL_ATTACK_1', 'SPECIAL_ATTACK_2', 'TOGGLE_MOUNT', 'USE_LANTERN_OR_WICK', 'TOGGLE_STREAMER_PRIVACY']);
  const fire = (action, source = bus.lastActiveInputMode ?? 'KEYBOARD_MOUSE') => (ONCE.has(action) ? bus.press(action, source, now()) : bus.emit(action, source, 'PRESSED', now()));
  addEventListener('keydown', (e) => {
    if (e.isTrusted === false) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || e.target?.isContentEditable) return;
    if (e.key.length === 1 || /^Arrow|^Escape$/.test(e.key)) bus.used('KEYBOARD_MOUSE');
    const a = KEYS[e.key.toLowerCase()];
    if (!a || e.ctrlKey || e.metaKey || e.altKey || e.repeat || topPanel()) return;
    context();
    if (h.cru.on && (a === 'TOGGLE_MOUNT' || a === 'TOGGLE_DEEDS_JOURNAL')) return;
    fire(a, 'KEYBOARD_MOUSE');
  });

  /* ---------- wheels, quick fours, cards and the satchel ---------- */
  let layer = null; // { b: 'LT' | 'RT', since, wheel, on, used }
  const worn = (n, head, draw) => { const k = S.eq8[n]; return { head, name: k ? names(k) : 'Nothing worn', get img() { return k && h.icon(k); }, draw, go: () => openSatchel(0, n) }; }; // asked for each frame: a picture can take a moment to be drawn
  const carried = (i, head, draw, none) => ({ head, name: i >= 0 ? names(S.inv[i].id) : none, get img() { return i >= 0 && S.inv[i] && h.icon(S.inv[i].id); }, draw, off: i < 0, go: () => i >= 0 && h.tapItem(i) });
  const drink = () => S.inv.findIndex((s) => s && def(s.id)?.potion);
  const food = () => bestFood(S.inv, def, h.maxHp() - S.hp);
  function beastSlices() {
    const b = net.online ? beast() : null, mount = b?.list?.find(([id]) => id === b.mount), pet = b?.list?.find(([id]) => id === b.companion), pic = (e) => e && h.portrait(e[1]);
    return [
      { head: b && h.beasts.mounted(h.myId()) ? 'Dismount' : 'Mount Toggle', name: mount ? h.species(mount[1])?.name : 'No mount', img: pic(mount), draw: 'mount', off: !mount, go: () => fire('TOGGLE_MOUNT') },
      { head: 'Companion', name: pet ? h.species(pet[1])?.name : 'None at heel', img: pic(pet), draw: 'companion', off: !b?.list?.some(([, k]) => h.species(k)?.companionRole), go: companion },
    ];
  }
  function wheelOf(b) {
    if (h.cru.on) {
      const s = h.cru.state, c = s.cons ?? {}, w = (k, draw, name) => ({ head: name, name: `${c[k] ?? 0} left`, draw, off: !c[k], go: () => crucibleUse(k) });
      if (b === 'LT') return { title: 'VIALS & WICKS', trigger: b, slices: [w('vial', 'drink', 'Vial'), w('wick', 'wick', 'Wick'), w('bread', 'food', 'Bread'), w('dip', 'drink', 'Dip')].filter((x, i) => ['vial', 'wick', 'bread', 'dip'][i] in CRUCIBLE_CONSUMABLES) };
      return { title: 'STRIKES', trigger: b, slices: [
        { head: 'Heavy blow', name: s.heavyS ? `${s.heavyS} s` : 'Ready', draw: 'heavy', off: !!s.heavyS, go: () => net.crucible('heavy') },
        { head: 'Break', name: s.breakS ? `${s.breakS} s` : 'Interrupt a blow', draw: 'break', off: !!s.breakS, go: () => net.crucible('interrupt') },
        { head: s.armed ? 'Special ready' : 'Special', name: `${s.energy ?? 0}% energy`, draw: 'special', off: (s.energy ?? 0) < 50 && !s.armed, go: () => fire('SPECIAL_ATTACK_1') }] };
    }
    if (b === 'LT') {
      const keys = S.inv.filter((s) => s?.id.startsWith('spoil_key')).length, [m, c] = beastSlices();
      return { title: 'QUICK SATCHEL', trigger: b, slices: [
        worn(8, 'NECK', 'neck'), worn(9, 'RING', 'ring'), worn(7, 'BACK', 'back'),
        carried(food(), 'Food', 'food', 'None carried'), carried(drink(), 'Draught', 'drink', 'None carried'),
        { head: 'Spoil Keys', name: keys ? `${keys} carried` : 'None carried', img: keys && h.icon('spoil_key'), draw: 'key', off: !keys, go: () => openSatchel(3) }, m, c] };
    }
    const home = slotOf('hearthstone') >= 0;
    return { title: 'BEASTS & TRAVEL', trigger: b, slices: [...beastSlices(),
      { head: 'Tether', name: 'Throw at a beast', draw: 'tether', off: document.getElementById('bthrow')?.hidden !== false, go: tether },
      { head: 'Follow beacon', name: pins()[0]?.[3] ?? 'Nothing marked', draw: 'beacon', off: !pins().length, go: startFollow },
      { head: 'World map', name: '', draw: 'map', go: () => h.bigMap.open() },
      { head: 'Run', name: S.run ? 'On' : 'Off', draw: 'run', go: () => document.getElementById('runb').click() },
      { head: 'Homeward', name: home ? 'Hearthstone' : 'Spell', draw: 'home', off: !home && !net.online, go: homeward },
      { head: 'Lantern or wick', name: '', draw: 'wick', go: () => fire('USE_LANTERN_OR_WICK') },
      ...(h.social?.().lastName() ? [{ head: 'Reply', name: h.social().lastName(), draw: 'reply', go: () => h.social().reply() }] : [])] };
  }
  const startFollow = () => { if (!h.aim()) return ui.toast('Nothing is marked'); follow = { leg: [P.x, P.y] }; legAt = 0; ui.toast('Following the beacon'); };
  function foursOf(b) {
    const it = (i, none) => ({ name: i >= 0 ? names(S.inv[i].id) : none, img: i >= 0 && h.icon(S.inv[i].id), off: i < 0, go: () => i >= 0 && h.tapItem(i) });
    if (b === 'LT') return { title: 'Guard: Defensive stance', A: it(food(), 'No food'), B: it(drink(), 'No draught'), X: { name: 'Light', go: () => fire('USE_LANTERN_OR_WICK') }, Y: { name: 'Homeward', go: homeward } };
    return { title: 'Heavy hand', A: { name: 'Special strike', go: () => { if (!h.spec().classList.contains('armed')) fire('SPECIAL_ATTACK_1'); if (!lockHolds()) lockOn(attacker()); strike(); } },
      B: { name: 'Tether', off: document.getElementById('bthrow')?.hidden !== false, go: tether }, X: { name: 'Ride', off: !beast()?.mount, go: () => fire('TOGGLE_MOUNT') }, Y: { name: 'Companion', off: !beast()?.list?.length, go: companion } };
  }
  let stance = null;
  function openLayer(b) { layer = { b, since: now(), on: -1, used: false, open: false }; }
  function growLayer() {
    if (!layer || layer.open || now() - layer.since < QUICK_TAP_MS) return;
    layer.open = true;
    if (bus.context === 'COMBAT_DEEPWILD') {
      if (layer.b === 'LT' && net.online && (S.style || 'attack') !== 'defence') { stance = S.style || 'attack'; net.style('defence'); }
    } else layer.wheel = wheelOf(layer.b);
  }
  function shutLayer(b, act = true) {
    if (!layer || layer.b !== b) return;
    const was = layer;
    layer = null;
    ui.wheel(null); ui.four(null);
    if (stance) { net.style(stance); stance = null; }
    if (!act) return;
    if (was.wheel) { const s = was.wheel.slices[was.on]; if (s && !s.off) s.go(); return; }
    if (!was.open && !was.used) { if (h.cru.on) return; if (b === 'LT') openSatchel(0); }
  }

  const TABS = ['Equipped', 'Consumables', 'Ammo', 'Spoil Keys', 'Other'], CATS = ['gear', 'use', 'ammo', 'keys', 'rest'];
  let sat = null, assigning = null;
  const MARKS = { UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶' };
  const slotMark = (id) => Object.entries(slots).filter(([, v]) => v === id).map(([k]) => MARKS[k]).join('');
  function openSatchel(tab, eq) { if (h.cru.on) return; h.closeDlg(); sat = { tab, want: eq }; assigning = null; drawSatchel(); }
  function satItems() {
    const out = [];
    /* neck, rings and back first: the picture's three, then the rest of what is worn */
    if (sat.tab === 0) for (const n of [8, 9, 10, 7, 0, 6, 1, 2, 3, 4, 5]) { const k = S.eq8[n]; if (k || n >= 7) out.push({ eq: n, id: k, name: k ? names(k) : 'Empty', label: h.eqName(n), img: k && h.icon(k), none: !k, draw: { 7: 'back', 8: 'neck' }[n] ?? 'ring' }); }
    S.inv.forEach((s, i) => { if (s && categoryOf(s.id, def(s.id)) === CATS[sat.tab]) out.push({ i, id: s.id, name: names(s.id), img: h.icon(s.id), count: s.n > 1 ? h.qty(s.id, s.n) : '', mark: slotMark(s.id) }); });
    return out;
  }
  function drawSatchel() {
    if (!sat) return ui.satchel(null);
    const items = (sat.items = satItems()), at = items[focus.el?.dataset?.n], pick = at && !at.none ? h.examine({ id: at.id, n: at.i === undefined ? 1 : S.inv[at.i].n }) : at ? 'Nothing is worn here.' : '';
    ui.satchel({ tabs: TABS, tab: TABS[sat.tab], items, empty: 'Nothing of this kind in your pack.',
      say: assigning ? `Press a direction on the D-pad to keep <b>${h.esc(names(assigning))}</b> there.` : at ? `<b>${h.esc(at.name)}</b><br>${h.esc(pick)}` : '',
      keys: [['A', at?.eq !== undefined ? 'Take off' : sat.tab === 0 ? 'Wear' : 'Use'], ['X', 'Options'], ['Y', 'Put on D-pad'], ['B', 'Close']] });
    focus.keep(ui.satchelEl, sat.want !== undefined ? `[data-n="${Math.max(0, items.findIndex((i) => i.eq === sat.want))}"]` : null);
    sat.want = undefined;
  }
  function satButton(b) {
    const it = sat.items?.[focus.el?.dataset?.n];
    if (assigning && b in MARKS) { slots = { ...slots, [b]: assigning }; write(SLOTS, slots); assigning = null; return; }
    if (b === 'B') { if (assigning) assigning = null; else { sat = null; focus.clear(); ui.satchel(null); } }
    else if (b === 'LB' || b === 'RB') { sat.tab = (sat.tab + (b === 'RB' ? 1 : TABS.length - 1)) % TABS.length; focus.clear(); }
    else if (b in DIRS) focus.move(ui.satchelEl, ...DIRS[b]);
    else if (it && !it.none) {
      if (b === 'A') { if (it.eq === undefined) h.tapItem(it.i); else if (net.online) net.unequip(it.eq); else ui.toast('Take this off in the Gear tab'); }
      if (b === 'X' && it.i !== undefined) h.itemMenu(it.i);
      if (b === 'Y' && it.i !== undefined) assigning = it.id;
    }
  }

  let cardIs = '';
  function showCard(k) { cardIs = k; drawCard(); }
  function drawCard() {
    if (!cardIs) return void (ui.cardOpen && ui.card(null));
    if (cardIs === 'gloom') {
      const s = h.cru.state;
      if (!s?.ring) return showCard('');
      const c = ui.card(`<h3>The Gloom</h3><canvas width="540" height="540"></canvas><dl><dt>Closes in</dt><dd class="g-s"></dd><dt>Still standing</dt><dd class="g-n"></dd></dl><div class="foot">${glyph('VIEW')} Close</div>`);
      c.querySelector('.g-s').textContent = `${Math.floor((s.secs ?? 0) / 60)}:${String((s.secs ?? 0) % 60).padStart(2, '0')}`;
      c.querySelector('.g-n').textContent = `${s.alive ?? '?'} of ${s.total ?? '?'}`;
      return drawGloom(c.querySelector('canvas').getContext('2d'), s);
    }
    const d = h.deepwild(), hide = h.streamer(), row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    if (!S.danger) return showCard('');
    const mark = !d || d.skull === 'NONE' ? 'None' : d.skull === 'SKULLED' ? 'Blood-mark' : 'Red Oath mark';
    ui.card(`<h3>${d?.tier ? h.esc(TIER_NAMES[d.tier] ?? 'The Deepwild') : 'The Deepwild'}</h3><dl>${row('Depth', hide ? 'Hidden' : `${d?.tier || 1} of 5`)}${d ? row('Who can fight you', hide ? 'Hidden' : `Level ${d.min} to ${d.max}`) + row('Ground', d.multi ? 'Open war' : 'Duel ground') + row('Your mark', mark + (d.skullS ? `, ${Math.ceil(d.skullS / 60)} min` : '')) + row('Duel ward', d.wardS ? `${d.wardS} s` : 'None') + row('Red Oath', d.oath ? 'Sworn' : 'Not sworn') : ''}</dl><div class="foot">${glyph('VIEW')} Close</div>`);
  }
  function drawGloom(g, s) {
    const [rx, ry, r] = s.ring, nx = s.next, me = [P.x, P.y];
    if (!gloomAt || s.phase === 1 && r > gloomAt[2]) gloomAt = [rx, ry, r];
    const [cx, cy, big] = gloomAt, k = 255 / (big * 1.08), X = (x) => 270 + (x - cx) * k, Y = (y) => 270 + (y - cy) * k;
    g.clearRect(0, 0, 540, 540);
    g.save(); g.beginPath(); g.arc(270, 270, 268, 0, 7); g.clip();
    g.fillStyle = '#2a1038'; g.fillRect(0, 0, 540, 540);
    g.save(); g.beginPath(); g.arc(X(rx), Y(ry), r * k, 0, 7); g.clip();
    const n = 90, st = 540 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = h.ground(Math.round(cx + ((i + 0.5) * st - 270) / k), Math.round(cy + ((j + 0.5) * st - 270) / k)); g.fillStyle = t === 'sea' ? '#16242c' : t === 'shut' ? '#2c2722' : '#4c4234'; g.fillRect(i * st, j * st, st + 0.6, st + 0.6); }
    g.restore();
    const ring = (x, y, q, c, w, d = []) => { g.beginPath(); g.setLineDash(d); g.arc(X(x), Y(y), Math.max(2, q * k), 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
    ring(rx, ry, r, '#c25af0', 5);
    if (nx) ring(nx[0], nx[1], nx[2], '#ffd27a', 3, [12, 9]);
    g.translate(X(me[0]), Y(me[1])); g.rotate(Math.PI - (P.dir ?? 0));
    g.fillStyle = '#ffbe55'; g.strokeStyle = '#1a0c04'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }
  let gloomAt = null;

  /* ---------- the side panel and anything open over the game ---------- */
  let side = false;
  const sideEl = document.getElementById('side');
  function openSide(tab, src) { h.showTab(tab); if (src === 'GAMEPAD') { side = true; focus.clear(); } }
  /** What has the buttons just now: a panel over the game, the satchel, the side panel, or nothing (the world does). */
  /* a minigame's own buttons, gathered up by Menu until B or Menu puts them down */
  let picking = false;
  const loose = () => pressables(gameButtons).length > 0;
  const holder = () => topPanel() ?? (picking && loose() ? gameButtons : sat ? ui.satchelEl : side && sideEl.offsetWidth ? sideEl : null);
  const shut = (root) => {
    if (root === sideEl) { side = false; focus.clear(); return; }
    if (root === gameButtons) { picking = false; focus.clear(); return; }
    if (root.id === 'sheet' || root.id === 'ctx') return root.classList.remove('open');
    if (root.id === 'dlg') return h.closeDlg();
    if (root.id === 'bigmap') return h.bigMap.close();
    if (root.id === 'login' || root.id === 'ctxlost') return;
    const c = closer(root);
    if (c) c.click(); else root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  };

  /* ---------- things that have to be held for ---------- */
  function held(el) {
    if (el.id === 'dw-enter') return ['MOVE_VECTOR', 'Enter'];
    if (el.matches('#cru-sure [data-yes]')) return ['FORFEIT_CRUCIBLE', 'Forfeit'];
    if (el.id === 'ooath' && !el.checked) return ['TOGGLE_MAP_OR_GLOOM', 'Swear'];
    if (el.closest('#sheet') && /^Drop/.test(el.textContent.trim())) {
      const s = S.inv[h.sheetSlot()], d = h.deepwild();
      if (s && isRisky(def(s.id)?.value ?? h.item(s.id).v ?? 0, s.n, d?.skull ?? 'NONE', !!d?.oath)) return ['DROP_ITEM_RISK', 'Drop'];
    }
    return null;
  }
  let holdOn = null;
  function pressFocus() {
    const el = focus.el, gate = el && held(el);
    if (!gate) return focus.press();
    holdOn = { el, what: gate[1] };
    hold.start(gate[0], now(), profile.holdConfirmMs, () => {
      const e = holdOn; holdOn = null; ui.hold(null);
      if (!e?.el.isConnected) return;
      rumble('done');
      bus.emit(gate[0], 'GAMEPAD', 'CONFIRMED', now());
      e.el.click();
    }, () => { holdOn = null; ui.hold(null); });
  }

  /* ---------- buttons ---------- */
  let chord = false;
  function button(b, root) {
    if (layer && 'ABXY'.includes(b)) {
      layer.used = true;
      if (bus.context === 'COMBAT_DEEPWILD') { const s = foursOf(layer.b)[b]; if (s && !s.off) s.go(); } else if (b === 'B') shutLayer(layer.b, false);
      return;
    }
    if (root) {
      if (root === ui.satchelEl) return satButton(b);
      if (b in DIRS) return focus.move(root, ...DIRS[b]);
      if (b === 'A') return pressFocus();
      if (b === 'B') return shut(root);
      if (b === 'X') return focus.menu();
      if (root === sideEl && (b === 'LB' || b === 'RB')) {
        const have = SIDE_TABS.filter((t) => sideEl.querySelector(`#tabs [data-t=${t}]`)), at = have.indexOf(h.tab());
        h.showTab(have[(at + (b === 'RB' ? 1 : have.length - 1)) % have.length]); focus.clear();
      }
      return;
    }
    if (b === 'B' && cardIs) return showCard('');
    if (b === 'LT' || b === 'RT') { if (!layer && bus.context !== 'WARBAND') openLayer(b); return; }
    if (b === 'MENU' && bus.context !== 'CRUCIBLE' && loose()) { picking = true; return; }
    if (bus.context !== 'WARBAND' && bus.context !== 'CRUCIBLE') {
      const order = chordLB.press(b, !!h.warband?.on && h.warband.world);
      if (order === 'KEEP') return;
      if (order) return fire(order, 'GAMEPAD');
    }
    const extra = EXTRA[bus.context][b];
    if (extra) return convenience(extra);
    const action = profile.bindings[bus.context][b];
    if (action) fire(action, 'GAMEPAD');
  }
  function convenience(x) {
    if (x === 'SETTINGS') return openSide('menu', 'GAMEPAD');
    if (x === 'SNAP_CAMERA') { snap = (P.dir ?? 0) + Math.PI; return; }
    if (x === 'FOLLOW_BEACON') return follow ? ((follow = null), h.halt()) : startFollow();
    if (x === 'QUICK_HEAL') return crucibleUse(h.cru.state?.cons?.vial ? 'vial' : 'bread');
    const d = x.slice(5);
    if (bus.context === 'CRUCIBLE') { const n = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 }[d]; if (h.cru.state?.weapons?.[n]) net.crucible('swap', { n }); return; }
    if (bus.context === 'COMBAT_DEEPWILD') return { UP: () => reachFor('melee', 'No blade or whip to hand'), RIGHT: () => reachFor('ranged', 'No bow to hand'), DOWN: () => reachFor('shield', 'No shield to hand'), LEFT: () => reachFor('magic', 'No staff to hand') }[d]();
    const i = slots[d] ? slotOf(slots[d]) : -1;
    if (i >= 0) h.tapItem(i); else ui.toast(slots[d] ? `No ${names(slots[d]).toLowerCase()} left` : 'Empty. In the satchel, press Y on an item to keep it here');
  }

  /* ---------- the pad itself ---------- */
  let rein = '';
  const reins = (key) => {
    if (key === rein) return;
    if (rein) dispatchEvent(new KeyboardEvent('keyup', { key: rein }));
    if (key) dispatchEvent(new KeyboardEvent('keydown', { key }));
    rein = key;
  };
  let moving = false, repeatAt = 0, lastFight = -1e9;
  function context() {
    const t = now();
    if (h.fighting()) lastFight = t;
    const c = chooseContext({ warband: h.warband?.on && !h.warband.world, crucible: h.cru.on, deepwild: S.danger, fighting: h.fighting() }, t, lastFight);
    if (c !== bus.context || !document.body.dataset.ctx) {
      bus.context = c; document.body.dataset.ctx = c;
      if (layer) shutLayer(layer.b, false);
      if (cardIs) showCard('');
    }
  }
  /** Everything comes up, as if both hands had let go: nothing carries on without them. */
  function putDown() {
    reader.clear(); hold.release();
    chordLB.clear(); wheeling = false; h.warband?.wheel(false);
    if (layer) shutLayer(layer.b, false);
    if (moving) { moving = false; if (steering) h.halt(); steering = false; goal = ''; }
    chord = false;
  }
  watchPad({
    source,
    onFound(id) { padName = id.replace(/\s*\(.*$/, '') || 'Controller'; },
    onGone(still) { putDown(); if (!still) { padName = ''; if (usingPad()) { ui.toast('Controller disconnected'); bus.used(matchMedia('(pointer:coarse)').matches ? 'TOUCH' : 'KEYBOARD_MOUSE'); } } },
    onFrame(raw, t, dt) {
      const read = reader.read(raw), { pressed, released, right } = read;
      let { left } = read;
      if (pressed.length || left.magnitude > 0.2 || right.magnitude > 0.2) bus.used('GAMEPAD');
      if (!usingPad()) return;
      context();
      /* the Gallows Run is ridden with the reins: the stick leans them and A leaps, as the arrow keys and space do */
      const riding = document.body.classList.contains('gal') && !holder();
      reins(riding && Math.abs(left.x) > 0.35 ? (left.x < 0 ? 'ArrowLeft' : 'ArrowRight') : '');
      if (riding) {
        const leap = pressed.indexOf('A');
        if (leap >= 0) { pressed.splice(leap, 1); for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { key: ' ' })); }
        left = { x: 0, y: 0, magnitude: 0 };
      }
      const both = reader.held.has('VIEW') && reader.held.has('MENU');
      if (both && !chord) { chord = true; fire('TOGGLE_STREAMER_PRIVACY', 'GAMEPAD'); }
      let root = holder();
      if (root && layer) shutLayer(layer.b, false);
      for (const b of pressed) if (b !== 'VIEW' && b !== 'MENU') { button(b, root); root = holder(); }
      /* these two act as they come up, so that pressing both together can mean something else */
      for (const b of released) {
        if (b === 'A') hold.release();
        if (b === 'RIGHT' && wheeling) { wheeling = false; h.warband?.release(); h.warband?.wheel(false); }
        if (chordLB.release(b)) { const action = profile.bindings[bus.context][b]; if (action) fire(action, 'GAMEPAD'); }
        if (b === 'LT' || b === 'RT') shutLayer(b);
        if (b === 'VIEW' || b === 'MENU') {
          if (chord) continue;
          if (root) shut(root); else button(b, null);
        }
      }
      if (!reader.held.has('VIEW') && !reader.held.has('MENU')) chord = false;
      root = holder();
      growLayer();
      const wheelUp = !!layer?.wheel;
      if (wheelUp) { const n = wheelSlice(right.magnitude ? right : left, layer.wheel.slices.length); if (n >= 0) layer.on = n; }
      else if (root) {
        /* the stick steps from button to button, and the other one scrolls */
        if (left.magnitude > 0.5) { if (t >= repeatAt) { const d = Math.abs(left.x) > Math.abs(left.y) ? [Math.sign(left.x), 0] : [0, Math.sign(left.y)]; focus.move(root, ...d); repeatAt = t + (repeatAt ? 130 : 380); } } else repeatAt = 0;
        if (right.magnitude) { let e = focus.el; while (e && e !== document.body && e.scrollHeight <= e.clientHeight + 2) e = e.parentElement; e?.scrollBy(0, right.y * 900 * dt); }
      } else if (wheeling) h.warband.lean(right.x, right.y);
      else turnCamera(right, dt);
      /* a stick still leaning when a panel shuts must come back to the middle before it walks you anywhere */
      if (root) afterPanel = true; else if (!left.magnitude) afterPanel = false;
      const walk = !root && !afterPanel && !(wheelUp && !right.magnitude) && left.magnitude > 0;
      if (walk) { moving = true; bus.emit('MOVE_VECTOR', 'GAMEPAD', 'HELD', t, left); } else if (moving) { moving = false; bus.emit('MOVE_VECTOR', 'GAMEPAD', 'RELEASED', t, left); }
      if (right.magnitude && !root && !wheelUp) bus.emit('CAMERA_VECTOR', 'GAMEPAD', 'HELD', t, right);
      hold.update(t);
    },
  });

  /* ---------- once a frame, whatever is in hand ---------- */
  const was = { channel: 0, mounted: false, phase: '', broken: new Set() };
  function feel(t) {
    for (const m of h.mons) {
      if (!m.poise || m.dead) continue;
      const down = m.poise.broken > t;
      if (down && !was.broken.has(m) && (m === lock?.it || onMe(m) && far(m) < 8)) rumble('stagger');
      if (down) was.broken.add(m); else was.broken.delete(m);
    }
    const d = h.deepwild(), chan = d?.channelS ?? 0, hit = t - (P.hitT || -1e9) < 1500;
    if (was.channel > 0 && !chan && hit && d?.tier >= 3) rumble('broken');
    was.channel = chan;
    const up = h.beasts.mounted(h.myId());
    if (was.mounted && !up && S.danger && hit) rumble('thrown');
    was.mounted = up;
    const c = h.cru.state, phase = c ? `${c.state}${c.phase}` : '';
    if (phase && was.phase && phase !== was.phase) rumble('gloom');
    if (!phase) gloomAt = null;
    was.phase = phase;
  }
  const HINTS = {
    WARBAND: () => [['A', 'Attack'], ['B', lock ? 'Unlock' : 'Stop'], ['RS', 'Next target'], ['MENU', 'Settings']],
    WORLD: () => [['A', !ahead ? 'Use' : ahead.g ? 'Take' : ahead.m ? 'Attack' : ahead.w || ahead.o?.t === 'npc' ? 'Talk' : ahead.d ? 'Go through' : 'Use'], ['X', 'Light'], ['Y', 'Ride'], [['LB', 'RB'], 'Beacon'], ['LT', 'Satchel'], ['RT', 'Beasts & travel'], ['VIEW', 'Journal'], ['MENU', 'Settings']],
    COMBAT_DEEPWILD: () => [['A', 'Attack'], ['B', lock ? 'Unlock' : 'Stop'], ['X', 'Special'], ['Y', 'Swap'], ['RS', 'Next target'], [['LB', 'RB'], 'Weapon'], ['LT', 'Guard'], ['RT', 'Heavy']],
    CRUCIBLE: () => [['A', lock ? 'Attack' : 'Search'], ['X', 'Wick'], ['Y', 'Heal'], ['RS', 'Next target'], [['LB', 'RB'], 'Weapon'], ['LT', 'Vials'], ['RT', 'Strikes'], ['VIEW', 'Gloom map'], ['MENU', 'Forfeit']],
  };
  const SMALL = new Set(['A', 'X', 'Y', 'LT', 'RT', 'RS']);
  const SHORT = { 'Next target': 'Target', 'Beasts & travel': 'Beasts' };
  let slow = 0;
  function frame(t) {
    const hand = S.eq8[0];
    if (hand !== handNow) { if (handNow) handWas = handNow; handNow = hand; }
    if (lock && !lockHolds()) lock = null;
    feel(t);
    if (lock) {
      const p = spot(lock.it), m = lock.kind === 'monster' ? lock.it : null, k = m && h.kind(m), size = Math.max(0.8, Math.min(2.6, h.girth(lock.it)));
      ui.ring(p, size, t);
      ui.plate(h.proj(p.x - 0.5, p.y + h.tall(lock.it) + 0.35, p.z - 0.5), {
        head: 'TARGET LOCKED', name: m ? k.n : h.streamer() && h.cru.on ? 'A fighter' : lock.it.name, level: m ? k.lvl : h.cru.on ? 0 : lock.it.clvl,
        hp: m ? Math.max(0, m.hp / k.hp) : null, stagger: m?.poise ? 1 - staggerLeft(m) : m ? 0 : null, broken: m?.poise?.broken > t });
    } else { ui.ring(null); ui.plate(null); }
    if (!usingPad()) { ui.prompt(null); return; }
    context();
    if (snap !== null) { const d = ((((snap - h.cam.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI; h.cam.yaw += d * 0.22; if (Math.abs(d) < 0.01) snap = null; }
    const root = holder(), away = document.getElementById('login').classList.contains('open');
    if (sat && root === ui.satchelEl) drawSatchel(); else if (root) focus.keep(root, root.id === 'cru-sure' ? '[data-no]' : root === sideEl ? '#panel button' : null); else if (focus.el) focus.clear();
    if (t - slow > 120) { slow = t; ahead = root || layer || lock ? null : lookAhead(); if (cardIs) drawCard(); followOn(t); }
    if (ahead && !root && !cardIs) { const y = h.floor(ahead.x, ahead.y); ui.prompt(h.proj(ahead.x, y + (ahead.o?.t === 'npc' || ahead.w ? 2.15 : ahead.m ? h.tall(ahead.m) + 0.5 : 1.15), ahead.y), 'A', ahead.text); } else ui.prompt(null);
    const few = ui.small();
    ui.bar(root || away || cardIs || layer?.wheel ? null : HINTS[bus.context]().map(([b, t]) => [b, b === 'MENU' && bus.context !== 'CRUCIBLE' && loose() ? 'Game' : t]).filter(([b]) => !few || SMALL.has(b)).map(([b, t]) => [b, few ? SHORT[t] ?? t : t]));
    if (layer?.open) { if (layer.wheel) ui.wheel(layer.wheel, layer.on); else ui.four(foursOf(layer.b)); }
    if (holdOn) {
      if (!holdOn.el.isConnected || !root?.contains(holdOn.el)) hold.release();
      else if (hold.state) { const r = holdOn.el.getBoundingClientRect(); ui.hold([r.x + r.width / 2, r.y + r.height / 2], hold.state.progress, profile.holdConfirmMs, holdOn.what); }
    }
  }

  /* ---------- Settings ---------- */
  const slide = (k, name, a, b, step, show) => `<label class="vol">${name}<input type="range" min="${a}" max="${b}" step="${step}" value="${profile[k] ?? h.cam.dist}" data-pad="${k}"><output>${show(profile[k] ?? h.cam.dist)}</output></label>`;
  const two = (v) => Number(v).toFixed(2), SHOW = { deadzoneInner: two, deadzoneOuter: two, triggerThreshold: two, holdConfirmMs: (v) => `${v / 1000}s`, dist: (v) => Number(v).toFixed(0) };
  const box = (k, name) => `<label class="row" style="min-height:44px;margin:0"><input type="checkbox" data-pad="${k}" ${profile[k] ? 'checked' : ''} style="width:22px;height:22px"> ${name}</label>`;
  const LAYOUT = [['A', 'Use, talk, gather', 'Attack', 'Search or attack'], ['B', 'Stop, close', 'Drop lock, stop', 'Drop lock, stop'], ['X', 'Lantern or wick', 'Special attack', 'Wick'], ['Y', 'Ride', 'Last weapon', 'Heal'],
    ['LB RB', 'Change beacon', 'Weapon or spell', 'Weapon'], ['LT', 'Tap: satchel. Hold: wheel', 'Hold: guard and quick items', 'Vials and wicks'], ['RT', 'Beasts and travel', 'Special strike, tether', 'Heavy, Break, Special'],
    ['DPAD', 'Your four slots', 'Blade, bow, shield, staff', 'Weapons 1 to 4'], ['RS', 'Press: camera behind', 'Press: next target', 'Press: next target'], ['LS', 'Press: follow beacon', 'Press: camera behind', 'Press: camera behind'], ['VIEW', 'Journal', 'Depth and marks', 'Gloom map'], ['MENU', 'Settings', 'Settings', 'Forfeit']];
  const settingsHtml = () => `<div class="padset" id="padset"><h3>Controller</h3><p class="muted" style="margin:0 0 6px">${padName ? `Connected: ${h.esc(padName)}.` : 'Plug in or pair an Xbox controller, then press any button on it.'}</p>
    ${slide('deadzoneInner', 'Stick dead zone', 0.05, 0.4, 0.01, SHOW.deadzoneInner)}${slide('deadzoneOuter', 'Full push at', 0.7, 1, 0.01, SHOW.deadzoneOuter)}${slide('triggerThreshold', 'Trigger press', 0.15, 0.9, 0.05, SHOW.triggerThreshold)}${slide('holdConfirmMs', 'Hold to confirm', 400, 2000, 50, SHOW.holdConfirmMs)}${slide('dist', 'Camera distance', 5, 22, 1, SHOW.dist)}
    ${box('vibrationEnabled', 'Vibration')}${box('invertCameraY', 'Flip camera up and down')}
    <details><summary style="min-height:36px;cursor:pointer">What each button does</summary><table><tr><th></th><th>World</th><th>Fighting</th><th>Crucible</th></tr>${LAYOUT.map(([b, ...r]) => `<tr><td>${b.split(' ').map(glyph).join(' ')}</td>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table><p class="muted">${glyph('VIEW')} and ${glyph('MENU')} together turn streamer mode on or off. On a keyboard: E use, Q special, T next target, R ride, F light, J journal, M map.</p></details></div>`;
  function bindSettings(panel) {
    panel.querySelectorAll('[data-pad]').forEach((i) => {
      const k = i.dataset.pad;
      i.oninput = () => {
        if (k === 'dist') h.cam.dist = Number(i.value);
        else { profile = cleanProfile({ ...profile, [k]: i.type === 'checkbox' ? i.checked : Number(i.value) }); reader.configure(profile); write(SAVED, { ...profile, bindings: undefined }); if (k === 'vibrationEnabled') rumble('done'); }
        if (i.nextElementSibling?.tagName === 'OUTPUT') i.nextElementSibling.textContent = SHOW[k](i.value);
      };
    });
  }

  return {
    bus, frame, fire, settingsHtml, bindSettings,
    inHand: usingPad,
    /** The marked places, the one the shoulder buttons chose first. */
    turn: (list) => (list.length > 1 && turn % list.length ? [...list.slice(turn % list.length), ...list.slice(0, turn % list.length)] : list),
    get target() { return lock?.it ?? null; },
    debug: () => ({ context: bus.context, mode: bus.lastActiveInputMode, lock: lock && (lock.it.srv ?? lock.it.name ?? lock.it.k), ahead: ahead?.text, follow: !!follow, layer: layer?.b ?? null, hold: hold.state?.progress ?? null, focus: focus.el && (focus.el.id || focus.el.textContent.trim().slice(0, 30)) }),
  };
}
