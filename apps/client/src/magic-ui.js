// The Spells tab's magic and the Focus orb. The server decides every cast; this shows what it says and asks
// for what the player taps.
import { ATTACK_SPELLS, GILDING_RATE, SHARD_OF, SIGILS, WICKS, WYRD_SPELLS, socketsFor, spellEffect, vialOf } from '@hollowmere/shared';

const EL_NAME = { fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth' };

export function makeMagicUI(env) {
  const { net, esc, level, count, staff, icon, itemName, pack, dialog, closeDlg, online, open, rerender } = env;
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

  function arcane() {
    const st = staff(), ml = level('magic'), el = st?.element;
    const shard = el && SHARD_OF[el];
    const head = !st ? 'Wield a staff with an orb to cast these.'
      : !el ? 'This staff has no orb. Socket one at an arcane altar to cast these.'
        : `${EL_NAME[el]} staff · ${esc(itemName(shard).toLowerCase())}s: <b data-shards="${shard}"></b>`;
    const row = (tier, name, req, right, note) => {
      const locked = ml < req;
      return `<button class="sk${state?.spell === tier ? ' on' : ''}" data-spell="${tier}" ${locked ? 'disabled' : ''}><div><span>${name}</span><b>${right}</b></div><div class="muted"><span>${locked ? `Magic ${req} needed` : note}</span></div></button>`;
    };
    return `<h3 class="admsec">Arcane book</h3><p class="muted">${head} · Focus <span data-focus></span></p>
      <div class="skl book">${row(0, 'Staff strike', 1, 'free', 'No shards, no Focus')}${ATTACK_SPELLS.map((s, i) => row(i + 1, el ? `${EL_NAME[el]} ${s.name}` : s.name, s.level, s.level,
        `${s.shards} shard${s.shards > 1 ? 's' : ''} · ${s.focus} Focus<br>${esc(spellEffect(i + 1, el || 'air'))}`)).join('')}</div>
      <p class="muted">Mine raw aether from a violet vein, then split it into shards at an elemental shrine.</p>`;
  }

  function wyrd() {
    const ml = level('magic');
    const rows = WYRD_SPELLS.map((s) => {
      const why = ml < s.level ? `Magic ${s.level} needed` : state?.gates[s.key];
      const price = [s.shards ? `${s.shards} astral` : 'No shards', s.focus ? `${s.focus} Focus` : ''].filter(Boolean).join(' · ');
      const note = why ? esc(why) : `${price}<br>${esc(s.text)}${s.key === 'homeward' ? ' <span data-home></span>' : ''}`;
      return `<button class="sk${why ? ' shut' : ''}" data-wyrd="${s.key}" ${why ? 'disabled' : ''}><div><span>${s.name}</span><b>${s.level}</b></div><div class="muted"><span>${note}</span></div></button>`;
    }).join('');
    const on = [state?.ward > 0 ? `Ward: ${state.ward} damage` : '', state && left(state.linkMs) > 0 ? 'Soul Link' : ''].filter(Boolean).join(' · ');
    return `<h3 class="admsec">Wyrd book</h3><p class="muted">Astral shards: <b data-shards="astral_shard"></b>${on ? ` · <b>${on}</b>` : ''}</p><div class="skl book">${rows}</div>`;
  }

  /** The staff's sockets and the wick on its crown. */
  function fittings() {
    const st = staff(), n = st ? socketsFor(st.tier) : 0, set = state?.sigils || [];
    const rows = set.map((k, i) => `<div class="li"><img src="${icon(k)}" alt=""><span><b>${esc(itemName(k))}</b><br><small class="muted">${i < n ? SIGILS[k].text : 'Asleep: this staff has no socket for it'}</small></span><button data-unsocket="${k}">Take out</button></div>`).join('');
    const room = !st ? 'Wield a staff to use them.' : n ? `This staff has ${n} socket${n > 1 ? 's' : ''}, ${Math.max(0, n - set.length)} empty.` : 'This staff has no sockets: yew or better holds sigils.';
    const wick = state?.wick && left(state.wickMs) > 0 ? `${esc(itemName(state.wick))} alight, <span data-wick></span> left.` : 'No wick alight.';
    return `<h3 class="admsec">Sigils, wick and vial</h3><p class="muted">${room} Tap a sigil in your pack to set it.</p>${rows ? `<div class="list">${rows}</div>` : ''}<p class="muted">${wick}<br>${state?.vial && left(state.vialMs) > 0 ? `${esc(itemName(state.vial))} on the orb, <span data-vial></span> left.` : 'No vial on the orb.'}</p>`;
  }

  /** Pick what to gild: everything in the pack that has a price, with what it would fetch. */
  function gild(key) {
    const rows = pack().map((s, slot) => s && { ...s, slot }).filter((s) => s && s.value > 0 && s.tradeable && s.id !== 'coins' && Math.floor(s.value * GILDING_RATE[key]) > 0);
    dialog(`<h2>${WYRD_SPELLS.find((s) => s.key === key).name}</h2><p class="muted">One item is turned to coins. It cannot be undone.</p><div class="list">${rows.map((s) => `<div class="li"><img src="${icon(s.id)}" alt=""><span><b>${esc(itemName(s.id))}</b><br><small class="muted">${Math.floor(s.value * GILDING_RATE[key])} coin${Math.floor(s.value * GILDING_RATE[key]) > 1 ? 's' : ''}</small></span><button data-gild="${s.slot}">Gild</button></div>`).join('') || '<p class="muted">Nothing in your pack would turn to gold.</p>'}</div>`,
      (box) => box.querySelectorAll('[data-gild]').forEach((b) => { b.onclick = () => { net.magic('cast', { key, slot: +b.dataset.gild }); closeDlg(); }; }));
  }

  return {
    get state() { return state; },
    left,
    html() {
      if (!online()) return '<p class="muted">Spells are cast when playing online.</p>';
      return arcane() + fittings() + wyrd();
    },
    /** Writes the Spells tab into `panel`, leaving it alone when nothing on it has changed, so a tap is never lost to a redraw mid-fight. */
    show(panel, extra, bindExtra) {
      const html = this.html() + extra;
      if (panel.__spells !== html || !panel.querySelector('[data-book]')) {
        panel.__spells = html;
        panel.innerHTML = `<div data-book></div>${html}`;
        this.bind(panel);
        bindExtra(panel);
      }
      paintOrb();
    },
    bind(panel) {
      panel.querySelectorAll('[data-spell]').forEach((b) => { b.onclick = () => net.magic('spell', { key: b.dataset.spell }); });
      panel.querySelectorAll('[data-unsocket]').forEach((b) => { b.onclick = () => net.magic('unsocket', { key: b.dataset.unsocket }); });
      panel.querySelectorAll('[data-wyrd]').forEach((b) => { b.onclick = () => (b.dataset.wyrd.endsWith('gilding') ? gild(b.dataset.wyrd) : net.magic('cast', { key: b.dataset.wyrd })); });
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
    useLabel: (id) => (SIGILS[id] ? 'Set in staff' : WICKS[id] ? 'Light' : vialOf(id) ? 'Coat staff orb' : null),
    /** The "Mend" line for a tap on another player, once the spell is within reach. */
    menu(player) {
      const s = WYRD_SPELLS.find((x) => x.key === 'mend');
      return state && level('magic') >= s.level ? [[`Mend <span class="np">${esc(player.name)}</span>`, () => net.magic('cast', { key: 'mend', target: player.id })]] : [];
    },
    reset() { state = null; orb.hidden = true; },
  };
}
