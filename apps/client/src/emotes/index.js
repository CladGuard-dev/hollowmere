// Emotes: the tab, the chat commands, and every figure that is performing one. The server decides what is open
// and who sees it; this asks, and draws what it is told. Without a server the same rule is applied to your own save.
import './emotes.css';
import { WYRDMERE_EMOTES, emoteById, emoteByCommand, emoteUnlocked } from '@hollowmere/shared';
import { newPose, poseEmote, releasePose } from './pose.js';
import { makeMotes, VFX, playCue } from './fx.js';
import { makeEmoteIcons } from './icons.js';

const MASKS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M2 4c3 1.3 7 1.3 10 0v7.5c0 3.7-2.3 6-5 6.800-2.7-.8-5-3.100-5-6.800Zm2.4 4.6 1.2.8 1.2-.8-1.2-.8Zm4 0 1.2.8 1.2-.8-1.2-.8ZM4.300 12c.5 1.800 1.500 2.7 2.7 2.7S9.2 13.800 9.700 12Z"/><path fill-rule="evenodd" d="M13 9.200c2.7 1 6 1 9 0V15c0 3.300-2.100 5.400-4.500 6.200-1.900-.6-3.600-2-4.2-4 .6-.9.7-2 .7-3.2Zm2.200 4.6 1.100.7 1.100-.7-1.100-.7Zm3.600 0 1.100.7 1.100-.7-1.100-.7Zm-3 5c.3-1.200 1.100-1.900 1.900-1.900s1.600.7 1.9 1.9l-.8.4c-.2-.7-.6-1.100-1.100-1.100s-.9.4-1.100 1.100Z"/></svg>';
const LOCK = '<svg class="lock" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M7 10V7.5a5 5 0 0 1 10 0V10h1.500v11h-13V10Zm2 0h6V7.500a3 3 0 0 0-6 0Zm3 3a1.700 1.700 0 0 0-.9 3.100V18h1.800v-1.900A1.700 1.700 0 0 0 12 13Z"/></svg>';
const EYE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M12 5c5 0 8.5 4 10 7-1.5 3-5 7-10 7S3.5 15 2 12c1.5-3 5-7 10-7Zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/></svg>';
/* Quickbind slots, kept on this device. Keys are Shift with the number: the bare numbers belong to the toolbelt. */
const SLOTS = 4, BINDS = 'hm_emotebinds', BAR = 'hm_emotebar';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const TYPE = { STARTER: 'Starter', SKILLING: 'Skilling and campfire', COMBAT_SANCTUM: 'Combat and Sanctum', PRESTIGE: 'Prestige unlock', SEASONAL: 'Seasonal' };

export function makeEmotes(env) {
  const { THREE, scene, view } = env;
  const motes = makeMotes(scene, env.glowTex);
  const active = new Map(); // 'me' or a player id -> { e, st, at, f }
  let held = null; // a moment to stand still at, for pictures in development
  let serverOpen = null, sel = 'TIP_HAT', filter = 'all', askedAt = 0;
  const icons = makeEmoteIcons({ renderer: env.renderer, figure: env.previewFigure, done: (id, url) => { for (const img of document.querySelectorAll(`img[data-emi="${id}"]`)) { img.src = url; img.hidden = false; } } });
  const saved = read(BINDS);
  const binds = Array.from({ length: SLOTS }, (_, i) => (saved ? (emoteById(saved[i]) ? saved[i] : null) : ['TIP_HAT', 'HEARTH_WAVE', 'SHRUG_BOG', 'COIN_FLIP'][i]));
  let barOn = read(BAR) !== false;
  const spot = new THREE.Vector3();

  /* ----- the two ways in: a tab on a computer, a round button over the world on a phone ----- */
  const button = (id) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.title = 'Emotes'; b.setAttribute('aria-label', 'Emotes'); b.innerHTML = MASKS; return b; };
  const tab = button('emotetab');
  tab.dataset.t = 'emotes';
  document.querySelector('#tabs [data-t=map]').before(tab);
  const round = button('emotebtn');
  view.appendChild(round);
  tab.onclick = () => { env.show(); ask(); };
  round.onclick = () => { if (env.current() === 'emotes') env.back(); else { env.show(); ask(); } };

  function ask() {
    if (!env.online() || !serverOpen || performance.now() - askedAt < 1500) return;
    askedAt = performance.now();
    env.net.emote();
  }
  const isOpen = (e) => (env.online() ? !!serverOpen?.has(e.id) : emoteUnlocked(e, env.facts()));

  /* ----- performing ----- */
  function start(key, id) {
    const e = emoteById(id), f = env.figureOf(key);
    if (!e || !f) return;
    stop(key);
    const st = newPose(id, env.bareHead(key), env.ownLantern(key));
    active.set(key, { e, st, f, at: performance.now() });
    const v = env.loudness(key);
    playCue(env.sfxBus(), e.foleyCue, v);
  }
  function stop(key) {
    const a = active.get(key);
    if (!a) return;
    releasePose(a.f, a.st);
    active.delete(key);
  }
  /** Ask to perform. Online the server answers with an 'emote' packet; only then does anything move. */
  function perform(id) {
    const e = emoteById(id);
    if (!e) return;
    if (env.online()) {
      if (!serverOpen) return env.msg('Emotes are not ready on the server yet. Try again in a minute.', 'bad');
      env.stopWalking();
      return env.net.emote(id);
    }
    if (!isOpen(e)) return env.msg(`${e.name} is locked: ${e.unlockRequirement.label}.`, 'bad');
    if (env.fighting()) return env.msg('You cannot do that in a fight.', 'bad');
    const now = active.get('me');
    if (now && performance.now() - now.at < now.e.durationMs - 300) return;
    env.stopWalking();
    start('me', id);
  }

  /* ----- the quickbind slots on screen ----- */
  const bar = document.createElement('div');
  bar.id = 'emoteslots';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Quickbind emotes');
  bar.hidden = true;
  view.appendChild(bar);
  let drawn = '';
  const picture = (id) => { const url = icons.get(id, env.lookKey()); return `<img data-emi="${id}" alt="" ${url ? `src="${url}"` : 'hidden'}>`; };
  function paintBar() {
    bar.hidden = !barOn || !binds.some(Boolean) || (env.online() && !serverOpen);
    if (bar.hidden) return;
    const html = binds.map((id, i) => {
      const e = id && emoteById(id), label = e ? `${e.name}, Shift+${i + 1}` : `Empty quickbind slot ${i + 1}`;
      return `<button type="button" data-slot="${i}" aria-label="${label}" title="${label}" class="${e ? (isOpen(e) ? '' : 'locked') : 'empty'}"><i aria-hidden="true">${i + 1}</i>${e ? picture(id) : ''}</button>`;
    }).join('');
    if (html !== drawn) {
      drawn = html;
      bar.innerHTML = html;
      bar.querySelectorAll('button').forEach((b) => (b.onclick = () => fire(+b.dataset.slot)));
    }
    place();
  }
  /** On a narrow screen the four sit in a square: under the round button, or beside it if the chat is in the way,
      or in one row beside it where the screen is too short for a square (a small iPhone). Where an opened chat
      reaches up to the button, both give way, so that they never lie over the chat's own buttons. */
  function place() {
    bar.removeAttribute('data-row');
    const chatTop = view.clientHeight - env.chat.offsetHeight - 8;
    // held sideways the chat stands beside them, not under them
    const covered = !!round.offsetWidth && !matchMedia('(max-height: 520px)').matches && round.offsetTop + round.offsetHeight > chatTop + 8;
    round.classList.toggle('under', covered);
    bar.classList.toggle('under', covered);
    if (bar.hidden || !round.offsetWidth) return bar.removeAttribute('data-beside');
    const beside = round.offsetTop + round.offsetHeight + 8 + 96 > chatTop;
    bar.toggleAttribute('data-beside', beside);
    bar.toggleAttribute('data-row', beside && round.offsetTop + 92 > chatTop);
  }
  const watch = new ResizeObserver(() => { paintBar(); place(); });
  watch.observe(view);
  watch.observe(env.chat);
  /** An empty slot opens the tab, to fill it. */
  function fire(i) {
    if (binds[i]) return perform(binds[i]);
    env.show(); ask();
  }
  function bind(i, id) {
    const at = binds.indexOf(id);
    if (at === i) binds[i] = null;
    else { if (at >= 0) binds[at] = binds[i]; binds[i] = id; }
    keep(BINDS, binds);
  }
  addEventListener('keydown', (ev) => {
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(ev.code)?.[1];
    if (!n || !ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || env.blocked()) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target?.tagName ?? '')) return;
    ev.preventDefault();
    fire(n - 1);
  });

  /* ----- the panel ----- */
  function info(e) {
    const open = isOpen(e), r = e.unlockRequirement, slot = binds.indexOf(e.id);
    const need = r.type === 'DEFAULT' ? 'None' : open ? r.label : `<span class="lk">${r.label} (locked)</span>`;
    return `<h4><span class="ac">Selected emote: </span>${e.name}</h4>
      <p class="kind"><b>Type:</b> ${TYPE[e.category]} • <b>Requirement:</b> ${need}</p>
      <p class="ac"><b>Action:</b> ${e.action}</p>
      <p><b>Hotkey:</b> ${e.slashCommand} • Quickbind ${slot < 0 ? 'not set' : `Slot ${slot + 1}`}</p>
      <div class="em-binds" role="group" aria-label="Quickbind slot for ${e.name}">${binds.map((id, i) => `<button data-bind="${i}" aria-pressed="${slot === i}" aria-label="Slot ${i + 1}${slot === i ? ', clear it' : ''}" ${open ? '' : 'disabled'}>${i + 1}</button>`).join('')}<button data-bar aria-pressed="${barOn}" aria-label="Show the quickbind slots on screen" title="Show the slots on screen">${EYE}</button></div>`;
  }
  /** The count and the two small toggles beside the panel's heading, as in the picture. */
  function heading() {
    env.title(`<span>${WYRDMERE_EMOTES.filter(isOpen).length} of ${WYRDMERE_EMOTES.length}</span>${[['open', MASKS, 'Show only unlocked'], ['locked', LOCK, 'Show only locked']].map(([k, icon, n]) => `<button type="button" class="em-tog" data-emf="${k}" aria-pressed="${filter === k}" aria-label="${n}" title="${n}">${icon}</button>`).join('')}`);
    document.querySelectorAll('[data-emf]').forEach((b) => (b.onclick = () => { filter = filter === b.dataset.emf ? 'all' : b.dataset.emf; render(); }));
  }
  function render() {
    const look = env.lookKey();
    const list = WYRDMERE_EMOTES.filter((e) => filter === 'all' || (filter === 'open') === isOpen(e));
    env.panel.innerHTML = `<div class="em-wrap"><div class="em-info" aria-live="polite">${info(emoteById(sel))}</div>
      <div class="em-grid">${list.map((e) => {
        const open = isOpen(e), url = icons.get(e.id, look);
        return `<button class="em${open ? '' : ' locked'}${sel === e.id ? ' sel' : ''}" data-em="${e.id}" aria-label="${e.name}${open ? '' : ', locked: ' + e.unlockRequirement.label}" title="${e.name}"><img data-emi="${e.id}" alt="" ${url ? `src="${url}"` : 'hidden'}>${open ? `<small></small>` : `${LOCK}<small>Locked - ${shortLabel(e)}</small>`}</button>`;
      }).join('') || '<p class="muted" style="grid-column:1/-1">None.</p>'}</div></div>`;
    const again = () => { const top = env.panel.scrollTop; render(); env.panel.scrollTop = top; };
    env.panel.querySelectorAll('[data-em]').forEach((b) => (b.onclick = () => {
      sel = b.dataset.em;
      again();
      if (isOpen(emoteById(sel))) perform(sel);
    }));
    env.panel.querySelectorAll('[data-bind]').forEach((b) => (b.onclick = () => { bind(+b.dataset.bind, sel); again(); }));
    env.panel.querySelector('[data-bar]').onclick = () => { barOn = !barOn; keep(BAR, barOn); again(); };
    heading();
    paintBar();
  }
  const SHORT = { LANTERN_SWEEP: 'Needs a light', CHALK_MARK: '10 contracts', RELIC_KNEEL: 'Sanctum boss', SOLSTICE_JINGLE: 'Solstice Fair' };
  const shortLabel = (e) => SHORT[e.id] ?? e.unlockRequirement.label;

  return {
    render,
    perform,
    ask,
    /** True if the line typed in chat was an emote's command. */
    command(text) {
      const e = emoteByCommand(text);
      if (e) perform(e.id);
      return !!e;
    },
    packet(p) {
      if (p.t === 'emotes') { serverOpen = new Set(p.open); paintBar(); if (env.current() === 'emotes') { const top = env.panel.scrollTop; render(); env.panel.scrollTop = top; } return true; }
      if (p.t === 'emote') {
        const key = p.id === env.myId() ? 'me' : p.id;
        if (key === 'me' || !env.muted(p.id)) start(key, p.emote);
        return true;
      }
      return false;
    },
    /** Poses a figure that is performing. Call after it has been stood and posed; `cut` ends the emote. */
    apply(key, f, now, cut) {
      const a = active.get(key);
      if (!a) return false;
      const t = held ?? (now - a.at) / a.e.durationMs;
      if (a.f !== f || cut || t >= 1) { stop(key); return false; }
      poseEmote(f, a.st, t, (t * a.e.durationMs) / 1000);
      const fx = VFX[a.e.vfxTag];
      if (fx && !env.calm()) {
        motes.lite = env.low();
        f.g.updateMatrixWorld();
        fx(motes, a.st, t, (x, y, z) => f.g.localToWorld(spot.set(x, y, z)));
      }
      return true;
    },
    busy: (key) => active.has(key),
    hold(t) { held = t; },
    stop,
    frame: (dt) => motes.update(dt),
    /** The character changed, or play began: draw the slots again. */
    refresh: paintBar,
    reset() { for (const k of [...active.keys()]) stop(k); serverOpen = null; paintBar(); },
    state: () => ({ open: serverOpen ? [...serverOpen] : null, active: [...active].map(([k, a]) => [k, a.e.id]) }),
  };
}
