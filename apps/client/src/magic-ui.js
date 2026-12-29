// The Spells tab and the Focus orb. The tab is one grid of icons (travel, then combat, then the Wyrd book):
// a tap casts, and press-and-hold, right-click or hover says what a spell is. The server decides every cast;
// this shows what it says and asks for what the player taps.
import { badgeHTML } from '@hollowmere/shared/badges';
import { attackIcon, wyrdIcon } from './spell-icons.js';
import { ATTACK_SPELLS, GILDING_RATE, SHARD_OF, SIGILS, WICKS, WYRD_SPELLS, socketsFor, spellEffect, vialOf } from '@hollowmere/shared';

const EL_NAME = { fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth' };

export function makeMagicUI(env) {
  const { net, esc, level, count, staff, icon, itemName, pack, dialog, closeDlg, online, open, rerender, holdForMenu } = env;
  /* what stands in place of the grid: null, 'staff', or the id of the spell whose card is up */
  let view = null, book = [], host = null, trip = null, hover = null;
  let state = null, at = 0;
  const orb = env.orbs.appendChild(document.createElement('button'));
  orb.className = 'orb'; orb.id = 'fcs'; orb.hidden = true;
  orb.setAttribute('aria-label', 'Focus and spells');
  orb.style.setProperty('--c', '#8a62d8');
  orb.onclick = () => open();

  const left = (ms) => Math.max(0, ms - (performance.now() - at));
  function paintOrb() {
    for (const e of document.querySelectorAll('[data-focus]')) e.textContent = state ? `${state.focus}/${state.max}` : '';
    for (const e of document.querySelectorAll('[data-shards]')) e.textContent = count(e.dataset.shards);
    for (const e of document.querySelectorAll('[data-home]')) e.textContent = state && left(state.homeMs) > 0 ? `Ready in ${Math.ceil(left(state.homeMs) / 60_000)} min.` : '';
    for (const e of document.querySelectorAll('[data-wick]')) e.textContent = state ? `${Math.ceil(left(state.wickMs) / 60_000)} min` : '';
    for (const e of document.querySelectorAll('[data-vial]')) e.textContent = state ? `${Math.ceil(left(state.vialMs) / 60_000)} min` : '';
    const show = online() && !!state && (!!staff() || state.focus < state.max);
    orb.hidden = !show;
    if (!show) return;
    orb.textContent = state.focus;
    orb.style.setProperty('--p', state.max ? (state.focus / state.max) * 100 : 0);
  }

  /* Every spell on the tab, as one list: what its icon is, what its card says, and what a tap does.
     `why` is why it cannot be cast now; a tap on such a spell opens its card instead. */
  function spells(travel) {
    const out = travel.spells.map((t) => ({ ...t, group: 'travel' }));
    if (!online()) return out;
    const st = staff(), el = st?.element, ml = level('magic');
    const shard = el && SHARD_OF[el];
    const short = (need) => (ml < need ? `You need Magic ${need}. You are ${ml}.` : null);
    out.push({ id: 'a0', group: 'combat', attr: 'data-spell="0"', icon: attackIcon(0, el), name: 'Staff strike', level: 1, cost: 'No shards, no Focus', text: 'Hit with the staff itself.', why: null, on: state?.spell === 0, act: () => net.magic('spell', { key: '0' }) });
    ATTACK_SPELLS.forEach((s, i) => {
      const tier = i + 1;
      out.push({ id: `a${tier}`, group: 'combat', attr: `data-spell="${tier}"`, icon: attackIcon(tier, el), name: el ? `${EL_NAME[el]} ${s.name}` : s.name, level: s.level,
        cost: `${s.shards} ${shard ? itemName(shard).toLowerCase() : 'shard'}${s.shards > 1 ? 's' : ''} · ${s.focus} Focus`,
        text: el ? spellEffect(tier, el) : 'Wield a staff with an orb to cast this.', why: short(s.level), on: state?.spell === tier, act: () => net.magic('spell', { key: String(tier) }) });
    });
    for (const s of WYRD_SPELLS) {
      const why = short(s.level) || state?.gates[s.key] || null;
      out.push({ id: s.key, group: 'wyrd', attr: `data-wyrd="${s.key}"`, icon: wyrdIcon(s.key), name: s.name, level: s.level,
        cost: [s.shards ? `${s.shards} astral shard${s.shards > 1 ? 's' : ''}` : 'No shards', s.focus ? `${s.focus} Focus` : ''].filter(Boolean).join(' · '),
        text: s.text, why, extra: s.key === 'homeward' ? '<span data-home></span>' : '',
        act: () => (s.key.endsWith('gilding') ? gild(s.key) : net.magic('cast', { key: s.key })) });
    }
    return out;
  }

  /** Under the grid: Focus and shards, or the spell the mouse is over. */
  function status() {
    if (!online()) return 'Combat and Wyrd spells are cast when playing online.';
    const el = staff()?.element, shard = el && SHARD_OF[el];
    const on = [state?.ward > 0 ? `Ward ${state.ward}` : '', state && left(state.linkMs) > 0 ? 'Soul Link' : ''].filter(Boolean).join(' · ');
    return `Focus <span data-focus></span>${shard ? ` · <b data-shards="${shard}"></b> ${esc(itemName(shard).toLowerCase())}s` : ''} · <b data-shards="astral_shard"></b> astral${on ? ` · <b>${on}</b>` : ''}`;
  }

  const about = (s) => `<p>${esc(s.cost)}<br>${esc(s.text)} ${s.extra || ''}</p>${s.why ? `<p class="why">${esc(s.why)}</p>` : ''}`;

  function grid() {
    const tile = (s) => `<button class="sp${s.why ? ' off' : ''}${s.on ? ' on' : ''}" ${s.attr} data-sp="${s.id}" aria-label="${esc(s.name)}"${s.why ? ' aria-disabled="true"' : ''}>${s.icon}${s.group === 'travel' ? `<small>${esc(s.label)}</small>` : ''}</button>`;
    const block = (group, title) => {
      const rows = book.filter((s) => s.group === group);
      return rows.length ? `<h3 class="admsec">${title}</h3><div class="spg spg-${group}">${rows.map(tile).join('')}</div>` : '';
    };
    return `<div class="spb">${block('travel', 'Travel')}${block('combat', 'Combat')}${block('wyrd', 'Wyrd')}
      <div class="spbar"><span>${status()}</span>${trip.hall ? '<button data-hall>Sovereign Hall</button>' : ''}${online() ? '<button data-staff>Staff</button>' : ''}</div>
      <div class="sptip" data-tip hidden></div></div>`;
  }

  function card(s) {
    return `<div class="spcard"><h3><span>${s.icon}${esc(s.name)}</span><b>${s.level}</b></h3>${about(s)}
      <div class="row">${s.why ? '' : '<button data-cast>Cast</button>'}<button data-back>Back</button></div></div>`;
  }

  /** The staff's sockets and the wick on its crown. */
  function fittings() {
    const st = staff(), n = st ? socketsFor(st.tier) : 0, set = state?.sigils || [];
    const rows = set.map((k, i) => `<div class="li"><img src="${icon(k)}" alt=""><span><b>${esc(itemName(k))}</b><br><small class="muted">${i < n ? SIGILS[k].text : 'Asleep: this staff has no socket for it'}</small></span><button data-unsocket="${k}">Take out</button></div>`).join('');
    const room = !st ? 'Wield a staff to use them.' : n ? `This staff has ${n} socket${n > 1 ? 's' : ''}, ${Math.max(0, n - set.length)} empty.` : 'This staff has no sockets: yew or better holds sigils.';
    const wick = state?.wick && left(state.wickMs) > 0 ? `${esc(itemName(state.wick))} alight, <span data-wick></span> left.` : 'No wick alight.';
    return `<h3 class="admsec">Sigils, wick and vial</h3><p class="muted">${room} Tap a sigil in your pack to set it.</p>${rows ? `<div class="list">${rows}</div>` : ''}<p class="muted">${wick}<br>${state?.vial && left(state.vialMs) > 0 ? `${esc(itemName(state.vial.replace(/^dip:/,'')))} on the ${state.vial.startsWith('dip:')?'weapon':'orb'}, <span data-vial></span> left.` : 'No vial on the orb.'}</p>`;
  }

  /** Pick what to gild: everything in the pack that has a price, with what it would fetch. */
  function gild(key) {
    const rows = pack().map((s, slot) => s && { ...s, slot }).filter((s) => s && s.value > 0 && s.tradeable && s.id !== 'coins' && Math.floor(s.value * GILDING_RATE[key]) > 0);
    dialog(`<h2>${WYRD_SPELLS.find((s) => s.key === key).name}</h2><p class="muted">One item is turned to coins. It cannot be undone.</p><div class="list">${rows.map((s) => `<div class="li"><img src="${icon(s.id)}" alt=""><span><b>${esc(itemName(s.id))}</b><br><small class="muted">${Math.floor(s.value * GILDING_RATE[key])} coin${Math.floor(s.value * GILDING_RATE[key]) > 1 ? 's' : ''}</small></span><button data-gild="${s.slot}">Gild</button></div>`).join('') || '<p class="muted">Nothing in your pack would turn to gold.</p>'}</div>`,
      (box) => box.querySelectorAll('[data-gild]').forEach((b) => { b.onclick = () => { net.magic('cast', { key, slot: +b.dataset.gild }); closeDlg(); }; }));
  }

  /* the mouse's version of press and hold: what the spell under it is, at the foot of the panel */
  function tip() {
    const box = host?.querySelector('[data-tip]');
    if (!box) return;
    const s = book.find((x) => x.id === hover);
    box.hidden = !s;
    const html = s ? `<b>${esc(s.name)}</b> · level ${s.level}${about(s)}` : '';
    if (box.__html !== html) { box.__html = html; box.innerHTML = html; if (s) paintOrb(); }
  }

  return {
    get state() { return state; },
    left,
    /** Writes the Spells tab into `panel`, leaving it alone when nothing on it has changed, so a tap is never lost to a redraw mid-fight.
        `travel` is {spells, hall, goHall}: the roads and teleports, which the game knows about. */
    show(panel, travel) {
      if (!panel.querySelector('[data-book]')) { view = null; hover = null; }
      host = panel; trip = travel; book = spells(travel);
      const held = view && view !== 'staff' ? book.find((s) => s.id === view) : null;
      const html = view === 'staff' && online() ? `<div class="spcard">${fittings()}<div class="row"><button data-back>Back</button></div></div>` : held ? card(held) : grid();
      if (panel.__spells !== html || !panel.querySelector('[data-book]')) {
        panel.__spells = html;
        panel.innerHTML = `<div data-book></div>${html}`;
        this.bind(panel);
      }
      tip();
      paintOrb();
    },
    bind(panel) {
      const go = (v) => { view = v; this.show(host, trip); host.scrollTop = 0; };
      panel.querySelectorAll('[data-sp]').forEach((b) => {
        const s = book.find((x) => x.id === b.dataset.sp);
        b.onclick = () => (s.why ? go(s.id) : s.act());
        b.oncontextmenu = (e) => { e.preventDefault(); go(s.id); };
        holdForMenu(b);
        b.onpointerenter = (e) => { if (e.pointerType === 'mouse') { hover = s.id; tip(); } };
        b.onpointerleave = () => { hover = null; tip(); };
      });
      const on = (sel, f) => { const b = panel.querySelector(sel); if (b) b.onclick = f; };
      on('[data-back]', () => go(null));
      on('[data-cast]', () => { const s = book.find((x) => x.id === view); go(null); s?.act(); });
      on('[data-staff]', () => go('staff'));
      on('[data-hall]', () => trip.goHall());
      panel.querySelectorAll('[data-unsocket]').forEach((b) => { b.onclick = () => net.magic('unsocket', { key: b.dataset.unsocket }); });
    },
    packet(p) {
      if (p.t !== 'magic') return false;
      const prev = state;
      state = p; at = performance.now();
      paintOrb();
      // Focus ticks over every second or so: only a change that shows elsewhere redraws the panel.
      const sig = (s) => s && [s.spell, s.sigils, s.wick, s.vial, s.ward, s.linkMs > 0, s.recall, JSON.stringify(s.gates)].join('|');
      if (sig(prev) !== sig(state)) rerender();
      return true;
    },
    refresh: paintOrb,
    wickLit: () => !!state?.wick && left(state.wickMs) > 0,
    /** The pack-menu line for a sigil, a wick or a vial, or null. */
    useLabel: (id) => (SIGILS[id] ? 'Set in staff' : WICKS[id] ? 'Light' : vialOf(id) ? 'Coat weapon' : null),
    /** The "Mend" line for a tap on another player, once the spell is within reach. */
    menu(player) {
      const s = WYRD_SPELLS.find((x) => x.key === 'mend');
      return state && level('magic') >= s.level ? [[`Mend <span class="np">${badgeHTML(player.staff)}${esc(player.name)}</span>`, () => net.magic('cast', { key: 'mend', target: player.id })]] : [];
    },
    reset() { state = null; orb.hidden = true; },
  };
}
