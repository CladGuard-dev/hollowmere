// The Spells tab's magic and the Focus orb. The server decides every cast; this shows what it says and asks
// for what the player taps.
import { ATTACK_SPELLS, SHARD_OF, spellEffect } from '@hollowmere/shared';

const EL_NAME = { fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth' };

export function makeMagicUI(env) {
  const { net, esc, msg, level, count, staff, icon, itemName, online, open, rerender } = env;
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

  return {
    get state() { return state; },
    left,
    html() {
      if (!online()) return '<p class="muted">Spells are cast when playing online.</p>';
      return arcane();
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
    },
    packet(p) {
      if (p.t !== 'magic') return false;
      const prev = state;
      state = p; at = performance.now();
      paintOrb();
      // Focus ticks over every second or so: only a change that shows elsewhere redraws the panel.
      const sig = (s) => s && [s.spell, s.sigils, s.wick, s.vial, s.ward > 0, s.linkMs > 0, s.recall].join('|');
      if (sig(prev) !== sig(state)) rerender();
      return true;
    },
    refresh: paintOrb,
    reset() { state = null; orb.hidden = true; },
  };
}
