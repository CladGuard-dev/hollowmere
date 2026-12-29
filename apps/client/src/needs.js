// What a character has towards a requirement, across the pack, what is worn, the toolbelt and the bank, and
// where to go about it. It only reads: the server still decides whether anything can be started or handed in.

/** Green 'have', amber 'bank' or 'craft', red 'none'. */
export const TONE = { have: 'yes', bank: 'stored', craft: 'stored', none: 'no' };
const MARK = { yes: '✓', stored: '◆', no: '✗' };

export function makeNeeds(host) {
  const { GD } = host;
  const carried = (keys) => host.carried().reduce((a, [k, n]) => a + (keys.includes(k) ? n : 0), 0);
  const banked = (keys) => keys.reduce((a, k) => a + (host.banked(k) || 0), 0);

  /** A recipe for one of these that could be made now from what is carried and banked, or null. */
  function craftable(keys, short) {
    for (const r of GD.recipes) {
      if (!r.output || !keys.includes(r.output.item) || host.level(r.skill) < r.level) continue;
      const times = Math.ceil(short / r.output.qty);
      if (r.inputs.every((i) => carried([i.item]) + banked([i.item]) >= i.qty * times)) return { ...r, times };
    }
    return null;
  }

  /**
   * Where `qty` of any one of `keys` stands. `belt` says the toolbelt counts, which it does for tools but
   * not for goods to be handed over.
   */
  function state(keys, qty = 1, { belt = false } = {}) {
    const held = carried(keys), away = banked(keys);
    if (held >= qty) return { state: 'have', held, away };
    if (belt && host.belt().some((k) => keys.includes(k))) return { state: 'have', held, away, belt: true };
    if (held + away >= qty) return { state: 'bank', held, away };
    const recipe = craftable(keys, qty - held - away);
    return recipe ? { state: 'craft', held, away, recipe } : { state: 'none', held, away };
  }

  /** Where to go about it: { at, label, hint }. `at` is null when there is nowhere to send anyone. */
  function spot(result, keys, qty = 1) {
    if (result.state === 'bank') return host.bank();
    if (result.state === 'craft') {
      const r = result.recipe;
      // Materials still in the bank come out first; after that it is the bench.
      if (r.inputs.some((i) => carried([i.item]) < i.qty * r.times)) return host.bank();
      return r.station === 'pack' ? { at: null, label: '', hint: 'Make it from your pack' } : host.bench(r.station);
    }
    if (result.state === 'none') return host.source(keys[0], qty);
    return { at: null, label: '', hint: '' };
  }

  return { state, spot };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * One line of a checklist. `note` sits at the right, `hint` underneath, and `go` (a number the page's own
 * click handler knows) adds the button that marks the way there.
 */
export function needRow(tone, text, { note = '', hint = '', go = null } = {}) {
  return `<li class="dd-${tone}"><i aria-hidden="true">${MARK[tone]}</i><span>${esc(text)}${hint ? `<em class="dd-hint">${esc(hint)}</em>` : ''}</span>${note ? `<small>${esc(note)}</small>` : ''}${go === null ? '' : `<button class="dd-pin" data-go="${go}" aria-label="Mark the way: ${esc(text)}">Show</button>`}</li>`;
}
