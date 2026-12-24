// The toolbelt: its panel, the quick bar on screen (keys 1 to 8, H to hide) and the bank's loadout presets.
// Everything it needs from the game comes in through `h`; it keeps no game state of its own.
import { BELT_ALL, BELT_FISHING, BELT_SLOTS, PRESET_NAME_MAX, PRESET_SLOTS } from '@hollowmere/shared';
import { injectBeltCss } from './belt-css.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Offline the old kit has its own item keys for two tools. */
const OFFLINE_KEY = { small_net: 'net', fishing_rod: 'rod' };
const ON_QUICKBAR = 8; // the eight main slots; the net and rod are used by tapping the water

/** Whether the bar starts shown for someone who has never chosen: not on a small phone. */
export const barByDefault = (w, h) => Math.min(w, h) >= 600;

/** What the needle slots and the other bench tools are for, as a test on a recipe. */
export function recipeSuits(id, recipe) {
  const tool = BELT_ALL.find((s) => s.id === id)?.kind;
  if (recipe.station !== 'pack' || recipe.tool !== tool) return false;
  if (id === 'awl') return recipe.inputs.some((i) => i.item.endsWith('_hide'));
  if (id === 'shears') return recipe.inputs.some((i) => i.item.endsWith('_cloth'));
  return true;
}

/** The pack item to open the bench with: one that can be made now if there is one, else any that fits. */
export function benchItem(id, recipes, inv, level) {
  const have = (k) => inv.reduce((n, s) => n + (s?.id === k ? s.n : 0), 0);
  const suits = recipes.filter((r) => recipeSuits(id, r) && r.inputs.some((i) => have(i.item)));
  const ready = suits.filter((r) => level(r.skill) >= r.level && r.inputs.every((i) => have(i.item) >= i.qty)).sort((a, b) => b.level - a.level);
  const r = ready[0] ?? suits[0];
  return r ? r.inputs.find((i) => have(i.item)).item : null;
}

/** The pack slot holding the best logs this character can light, or -1. */
export function bestLogs(inv, fireLevel, level) {
  let best = -1, need = 0;
  inv.forEach((s, i) => {
    const req = s ? fireLevel(s.id) : null;
    if (req !== null && req !== undefined && req <= level && req > need) { best = i; need = req; }
  });
  return best;
}

export function makeBeltUI(h) {
  injectBeltCss();
  let ids = null; // belt slot ids from the server; null until it says (and always offline)
  let quickbar = null; // the player's choice; null follows the size of the screen
  let presets = [], outcome = null, managing = false, renaming = -1, confirming = '', picked = 'hammer';

  const slotCount = () => h.presetSlots?.() ?? PRESET_SLOTS;
  const local = () => { try { return JSON.parse(localStorage.getItem('hm_quickbar') || 'null'); } catch { return null; } };
  const slots = () => (h.online() ? BELT_ALL.filter((s) => ids?.includes(s.id)) : BELT_ALL);
  /** Whether the belt itself gives this item's use (pack copies are counted by the game). */
  const has = (key) => slots().some((s) => s.item === key || OFFLINE_KEY[s.item] === key);
  const shown = () => (h.online() && quickbar !== null ? quickbar : local() ?? barByDefault(innerWidth, innerHeight));

  /* ---------- quick bar ---------- */
  const bar = document.createElement('div');
  bar.id = 'quickbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Quick tools');
  bar.hidden = true;
  h.view.appendChild(bar);
  let drawn = '', last = '';
  /** The tool last taken up keeps a gold rim. */
  const glow = () => bar.querySelectorAll('button[data-belt]').forEach((b) => b.classList.toggle('on', !!last && b.dataset.belt === last));

  function paintBar() {
    const list = slots().filter((s) => BELT_SLOTS.some((b) => b.id === s.id)).slice(0, ON_QUICKBAR);
    const on = shown() && list.length > 0;
    bar.hidden = !on;
    document.body.classList.toggle('qb', on);
    if (!on) return;
    const html = list.map((s, i) => `<button type="button" data-belt="${s.id}" aria-label="${esc(s.name)}, key ${i + 1}" aria-keyshortcuts="${i + 1}" title="${esc(s.name)}: ${esc(s.use)}"><i aria-hidden="true">${i + 1}</i><img src="${h.toolIcon(s)}" alt=""></button>`).join('')
      + '<button type="button" class="more" data-belt="" aria-label="Open the toolbelt" title="Open the toolbelt (H hides the bar)">Belt</button>';
    // only rebuilt when something differs, so that focus stays where a keyboard left it
    if (html !== drawn) {
      drawn = html;
      bar.innerHTML = html;
      bar.querySelectorAll('button').forEach((b) => { b.onclick = () => (b.dataset.belt ? use(b.dataset.belt) : openPanel()); });
    }
    glow();
    place();
  }

  /** Above the chat, or beside it where the view is wide enough to hold both. */
  function place() {
    if (bar.hidden) return;
    const beside = h.view.clientWidth - h.chat.offsetWidth - 30 >= bar.offsetWidth;
    const bottom = beside ? 10 : h.chat.offsetHeight + (h.view.clientWidth < 480 ? 12 : 16);
    bar.style.bottom = `${bottom}px`;
    bar.style.left = beside ? `${h.chat.offsetWidth + 20 + (h.view.clientWidth - h.chat.offsetWidth - 30) / 2}px` : '50%';
  }
  const watch = new ResizeObserver(() => { paintBar(); place(); });
  watch.observe(h.view);
  watch.observe(h.chat);

  function setBar(on) {
    quickbar = on;
    try { localStorage.setItem('hm_quickbar', JSON.stringify(on)); } catch { /* private mode */ }
    if (h.online() && ids) h.send.prefs({ quickbar: on });
    paintBar();
  }

  /* ---------- using a tool ---------- */
  function use(id) {
    const s = [...slots(), ...h.earned()].find((x) => x.id === id);
    if (!s) return;
    last = id;
    glow();
    const say = (more) => h.msg(`${s.name}: ${more}`);
    if (id === 'hammer') return h.visit('anvil') || say('stand by an anvil to forge bars into gear.');
    if (id === 'tongs') return h.visit('furnace') || say('stand by a furnace to smelt ore into bars.');
    if (id === 'sickle') return h.visit('patch') || say('stand by a farming patch to harvest a ripe crop.');
    if (id === 'net') return h.visit('spot', ['minnow']) || say('tap a shoal in the water to net small fish.');
    if (id === 'rod') return h.visit('spot', ['pike']) || say('tap a pool in the water to fish with it.');
    if (id === 'tinderbox') {
      const slot = bestLogs(h.inv(), h.fireLevel, h.level('firemaking'));
      return slot < 0 ? say('you carry no logs you can light yet.') : h.light(slot);
    }
    if (id === 'pestle') {
      const ground = h.recipes.filter((r) => r.station === 'pestle');
      const got = h.inv().find((x) => x && ground.some((r) => r.inputs[0].item === x.id));
      return got ? h.openBench(got.id) : say('carry three of a herb and four glass vials to grind them.');
    }
    const item = benchItem(id, h.recipes, h.inv(), h.level);
    if (item) return h.openBench(item);
    say({ knife: 'carry logs or bars to cut shafts, bows and arrows.', awl: 'carry tanned hide to stitch leather armour.', shears: 'carry woven cloth to cut robes and hoods.', chisel: 'carry a rough gem to cut an orb.' }[id] ?? s.use);
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || h.blocked()) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '')) return;
    if (e.key === 'h' || e.key === 'H') { setBar(!shown()); return h.hint(shown() ? 'Quick bar shown' : 'Quick bar hidden (H)'); }
    const n = /^[1-8]$/.test(e.key) ? +e.key : 0;
    if (n && !bar.hidden) { const b = bar.querySelectorAll('button[data-belt]')[n - 1]; if (b?.dataset.belt) use(b.dataset.belt); }
  });

  /* ---------- the panel ---------- */
  const card = (s) => `<li><button type="button" class="bt-card" data-card="${s.id}" aria-pressed="${picked === s.id}"><b>${esc(s.name)}</b><span>${esc(s.made)}</span><em>Level 1 ${esc(s.skill)}</em></button></li>`;

  function openPanel() {
    h.setCtx('toolbelt');
    const own = h.earned(), all = [...slots(), ...own], main = all.filter((s) => BELT_SLOTS.some((b) => b.id === s.id)), fish = all.filter((s) => BELT_FISHING.some((b) => b.id === s.id) || own.includes(s));
    const sel = all.find((s) => s.id === picked) ?? all[0];
    h.dialog(`<h2 id="bt-title">Toolbelt</h2><p class="bt-sub">Tools you always have to hand</p>
      <div class="bt-inner"><p class="bt-auto"><span class="bt-tick" aria-hidden="true">✓</span> Auto-use: always on</p>
      ${main.length ? `<ul class="bt-grid">${main.map(card).join('')}</ul>` : '<p class="bt-foot">The server has not sent your belt yet.</p>'}
      ${fish.length ? `<p class="bt-label">Also on your belt</p><ul class="bt-grid two">${fish.map(card).join('')}</ul>` : ''}
      ${sel ? `<div class="bt-say" role="status"><img src="${h.toolIcon(sel)}" alt=""><span><b>${esc(sel.name)}.</b> ${esc(sel.use)}</span><button type="button" id="bt-use">Use</button></div>` : ''}
      <p class="bt-foot">Tools never take pack space. Spares in your pack or bank are yours to keep or sell.</p></div>
      ${h.ledger?.() ? '<button type="button" id="bt-ledger">Bounty Ledger</button>' : ''}
      <div class="bt-actions"><label class="bt-check"><input type="checkbox" id="bt-bar" ${shown() ? 'checked' : ''}> Show quick bar (H)</label><button type="button" id="bt-loot">Loot filter</button></div>`, () => {
      h.box.querySelectorAll('[data-card]').forEach((b) => { b.onclick = () => { picked = b.dataset.card; openPanel(); h.box.querySelector(`[data-card="${picked}"]`)?.focus(); }; });
      const go = h.box.querySelector('#bt-use');
      if (go) go.onclick = () => { h.close(); use(sel.id); };
      h.box.querySelector('#bt-bar').onchange = (e) => setBar(e.target.checked);
      const ledger = h.box.querySelector('#bt-ledger');
      if (ledger) ledger.onclick = () => { h.close(); h.openLedger(); };
      h.box.querySelector('#bt-loot').onclick = () => h.openLoot();
    });
  }

  /* ---------- loadouts ---------- */
  const name = (k) => h.item(k).n;

  function preview(p) {
    const keys = [...new Set([...p.worn.filter(Boolean), ...p.pack.map(([, k]) => k)])];
    if (!keys.length) return '<span class="bt-icons"><small>Empty hands and pack</small></span>';
    return `<span class="bt-icons" role="img" aria-label="${esc(keys.map(name).join(', '))}">${keys.slice(0, 5).map((k) => `<img src="${h.icon(k)}" alt="" title="${esc(name(k))}">`).join('')}${keys.length > 5 ? `<small>+${keys.length - 5}</small>` : ''}</span>`;
  }

  function row(i) {
    const p = presets.find((x) => x.slot === i);
    if (!p) return `<li class="bt-row empty"><span class="n">${i + 1}.</span><span class="nm">Empty slot</span><button type="button" class="go" data-save="${i}" aria-label="Save what you wear and carry to slot ${i + 1}">Save here</button></li>`;
    const manage = !managing ? '' : renaming === i
      ? `<div class="bt-manage"><input type="text" id="bt-name" maxlength="${PRESET_NAME_MAX}" value="${esc(p.name)}" aria-label="New name for ${esc(p.name)}"><button type="button" data-named="${i}">Keep name</button></div>`
      : `<div class="bt-manage"><button type="button" data-rename="${i}" aria-label="Rename ${esc(p.name)}">Rename</button><button type="button" data-over="${i}" aria-label="Overwrite ${esc(p.name)} with what you have now">${confirming === `over${i}` ? 'Tap again to overwrite' : 'Overwrite'}</button><button type="button" data-del="${i}" aria-label="Delete ${esc(p.name)}">${confirming === `del${i}` ? 'Tap again to delete' : 'Delete'}</button></div>`;
    return `<li class="bt-row${outcome?.slot === i ? ' on' : ''}"><span class="n">${i + 1}.</span><span class="nm">${esc(p.name)}</span>${preview(p)}<button type="button" class="go" data-swap="${i}" aria-label="Equip loadout ${esc(p.name)}">Equip loadout</button>${manage}</li>`;
  }

  function note() {
    if (!outcome?.missing.length) return '';
    return `Left out of this loadout:<ul>${outcome.missing.map(([k, n, why]) => `<li>${esc(name(k))}${n > 1 ? ` ×${n}` : ''}: ${esc(why)}</li>`).join('')}</ul>`;
  }

  function openLoadouts() {
    h.setCtx('loadouts');
    const online = h.online() && ids;
    const full = presets.length >= slotCount();
    const focused = document.activeElement && h.box.contains(document.activeElement) ? [...document.activeElement.attributes].find((a) => a.name.startsWith('data-') || a.name === 'id') : null;
    h.dialog(`<h2>Loadout presets</h2><p class="bt-sub">Bank quick-swap</p><div class="bt-inner">
      ${online ? `<ul class="bt-rows">${Array.from({ length: slotCount() }, (_, i) => row(i)).join('')}</ul><div class="bt-note" role="status">${note()}</div>
      <div class="bt-actions"><button type="button" id="bt-save" ${full ? 'disabled' : ''}>Save current preset</button><button type="button" id="bt-manage" aria-pressed="${managing}">Manage slots</button></div>
      <p class="bt-foot">Swapping banks everything you wear and carry, then takes out what the loadout asks for.</p>`
      : '<p class="bt-foot">Loadouts are kept with your online character. Log in to save and swap them.</p>'}</div>
      <button type="button" id="bt-back">Back to the bank</button>`, () => {
      const on = (attr, fn) => h.box.querySelectorAll(`[data-${attr}]`).forEach((b) => { b.onclick = () => fn(+b.dataset[attr]); });
      const send = (action, slot, text) => { confirming = ''; renaming = -1; outcome = null; h.send.preset(action, slot, text); };
      on('save', (i) => send('save', i));
      on('swap', (i) => send('swap', i));
      on('rename', (i) => { renaming = i; openLoadouts(); h.box.querySelector('#bt-name')?.focus(); });
      on('named', (i) => { send('rename', i, h.box.querySelector('#bt-name').value); openLoadouts(); });
      const twice = (key, act) => { if (confirming === key) return act(); confirming = key; openLoadouts(); };
      on('over', (i) => twice(`over${i}`, () => send('save', i, presets.find((x) => x.slot === i)?.name)));
      on('del', (i) => twice(`del${i}`, () => send('delete', i)));
      const nm = h.box.querySelector('#bt-name');
      if (nm) nm.onkeydown = (e) => { if (e.key === 'Enter') h.box.querySelector('[data-named]').click(); };
      const save = h.box.querySelector('#bt-save');
      if (save) save.onclick = () => { for (let i = 0; i < slotCount(); i++) if (!presets.some((x) => x.slot === i)) return send('save', i); };
      const manage = h.box.querySelector('#bt-manage');
      if (manage) manage.onclick = () => { managing = !managing; renaming = -1; confirming = ''; openLoadouts(); h.box.querySelector('#bt-manage').focus(); };
      const back = h.box.querySelector('#bt-back');
      back.onclick = () => { outcome = null; h.openBank(); };
      h.box.querySelector('.in>.row').prepend(back);
      if (focused) h.box.querySelector(`[${focused.name}="${focused.value}"]`)?.focus();
    });
  }

  return {
    has,
    openPanel,
    openLoadouts,
    use,
    refresh: paintBar,
    shown,
    setBar,
    /** Item keys the belt stands in for. */
    items: () => slots().map((s) => s.item),
    /** A packet from the server: `belt`, `prefs` or `presets`. */
    packet(p) {
      if (p.t === 'belt') { ids = p.slots; paintBar(); }
      else if (p.t === 'prefs') { quickbar = p.quickbar; paintBar(); }
      else if (p.t === 'presets') {
        presets = p.list;
        if (p.swapped !== undefined) outcome = { slot: p.swapped, missing: p.missing ?? [] };
        if (h.getCtx() === 'loadouts') openLoadouts();
      }
    },
    /** A new connection, or none: forget what the last server said. */
    reset() { ids = null; quickbar = null; presets = []; outcome = null; paintBar(); },
    /** True once this server is known to understand the new packets. */
    ready: () => h.online() && ids !== null,
  };
}
