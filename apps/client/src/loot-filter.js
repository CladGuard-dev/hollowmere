// The ground loot filter: what is drawn, what glows and what rings. It only changes the picture on this screen;
// the server neither knows nor cares, and a long press on a tile still lists everything lying there.
import { DEFAULT_LOOT_FILTER, LOOT_RULES_MAX } from '@hollowmere/shared';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clampNum = (v, lo, hi, or) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; };

/**
 * What to do with one thing on the ground. `it` is {key, value, qty, quest, untradeable, kept, prized}: `kept`
 * is your own (dropped, or fallen when you died), and `prized` is a kind that is rare whatever it is worth.
 */
export function classify(filter, it) {
  const worth = it.value * it.qty;
  const rare = it.key !== 'coins' ? it.prized || worth >= filter.rareValue : worth >= filter.rareValue;
  if (it.kept || it.quest || it.untradeable || filter.show.includes(it.key)) return { hidden: false, rare };
  return { hidden: filter.hide.includes(it.key) || (filter.minValue > 0 && worth < filter.minValue), rare };
}

export const ruleCount = (f) => f.hide.length + f.show.length + (f.minValue > 0 ? 1 : 0) + (f.highlight ? 1 : 0) + (f.sound ? 1 : 0);

/** A stored or received filter made whole, so that a part missing never stops the game. */
export function tidy(f) {
  const d = DEFAULT_LOOT_FILTER, list = (v) => (Array.isArray(v) ? [...new Set(v.filter((k) => typeof k === 'string' && /^[a-z0-9_]{1,40}$/.test(k)))].slice(0, LOOT_RULES_MAX) : []);
  return {
    minValue: clampNum(f?.minValue, 0, 10_000_000, d.minValue),
    rareValue: clampNum(f?.rareValue, 1, 10_000_000, d.rareValue),
    hide: list(f?.hide), show: list(f?.show),
    highlight: typeof f?.highlight === 'boolean' ? f.highlight : d.highlight,
    sound: typeof f?.sound === 'boolean' ? f.sound : d.sound,
  };
}

export function makeLootFilter(h) {
  const stored = () => { try { return tidy(JSON.parse(localStorage.getItem('hm_loot') || 'null')); } catch { return tidy(null); } };
  let filter = stored(), error = '';

  function save(next) {
    filter = tidy(next);
    try { localStorage.setItem('hm_loot', JSON.stringify(filter)); } catch { /* private mode */ }
    if (h.canSync()) h.send(filter);
    h.changed();
  }

  /** Items by the name a player sees; two kinds with one name are both matched. */
  const byName = (text) => { const t = text.trim().toLowerCase(); return t ? h.catalogue().filter(([, n]) => n.toLowerCase() === t).map(([k]) => k) : []; };

  const chips = (which) => filter[which].length
    ? `<ul class="bt-chips">${filter[which].map((k) => `<li><button type="button" data-drop="${which}:${k}" aria-label="Remove the rule for ${esc(h.name(k))}">${esc(h.name(k))} ✕</button></li>`).join('')}</ul>`
    : '<p class="muted">None.</p>';

  function open() {
    h.setCtx('loot');
    const names = [...new Set(h.catalogue().map(([, n]) => n))].sort((a, b) => a.localeCompare(b));
    const check = (id, on, text) => `<label class="bt-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${text}</label>`;
    h.dialog(`<h2>Ground loot filter</h2><p class="bt-sub">What shows on the ground</p><div class="bt-inner">
      <div class="bt-opts">
        ${check('lf-low', filter.minValue > 0, 'Hide low-value things')}
        ${check('lf-rare', filter.highlight, 'Highlight rare finds')}
        ${check('lf-sound', filter.sound, 'Play a sound on a rare drop')}
      </div>
      <div class="bt-nums">
        <label>Low value: under <input type="number" id="lf-min" min="1" max="10000000" inputmode="numeric" value="${filter.minValue || 10}"> coins</label>
        <label>Rare: from <input type="number" id="lf-rareat" min="1" max="10000000" inputmode="numeric" value="${filter.rareValue}"> coins</label>
      </div>
      <p class="bt-head"><label for="lf-name">Custom loot rule</label></p>
      <div class="bt-rule"><input type="text" id="lf-name" list="lf-names" autocomplete="off" maxlength="60" placeholder="Enter an item name"><datalist id="lf-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist><button type="button" data-add="hide">Always hide</button><button type="button" data-add="show">Always show</button></div>
      <div class="bt-note" role="status">${esc(error)}</div>
      <p class="bt-head">Always hidden</p>${chips('hide')}<p class="bt-head">Always shown</p>${chips('show')}
      <p class="bt-count" role="status">Active: ${ruleCount(filter)} ${ruleCount(filter) === 1 ? 'rule' : 'rules'}</p>
      <p class="bt-foot">Your own drops, what you lose on death and quest items are never hidden. Long-press a spot to see everything there.</p></div>`, () => {
      const $ = (s) => h.box.querySelector(s);
      const again = (focus) => { open(); h.box.querySelector(focus)?.focus(); };
      const min = () => clampNum($('#lf-min').value, 1, 10_000_000, 10);
      $('#lf-low').onchange = (e) => { error = ''; save({ ...filter, minValue: e.target.checked ? min() : 0 }); again('#lf-low'); };
      $('#lf-min').onchange = () => { error = ''; save({ ...filter, minValue: $('#lf-low').checked ? min() : 0 }); };
      $('#lf-rare').onchange = (e) => { save({ ...filter, highlight: e.target.checked }); again('#lf-rare'); };
      $('#lf-rareat').onchange = () => save({ ...filter, rareValue: clampNum($('#lf-rareat').value, 1, 10_000_000, filter.rareValue) });
      $('#lf-sound').onchange = (e) => { save({ ...filter, sound: e.target.checked }); again('#lf-sound'); };
      const add = (which) => {
        const keys = byName($('#lf-name').value), other = which === 'hide' ? 'show' : 'hide';
        error = !keys.length ? 'No item goes by that name. Pick one from the suggestions.' : filter[which].length + keys.length > LOOT_RULES_MAX ? `That list is full (${LOOT_RULES_MAX}).` : '';
        if (!error) save({ ...filter, [which]: [...filter[which], ...keys], [other]: filter[other].filter((k) => !keys.includes(k)) });
        again('#lf-name');
      };
      h.box.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => add(b.dataset.add); });
      $('#lf-name').onkeydown = (e) => { if (e.key === 'Enter') add('hide'); };
      h.box.querySelectorAll('[data-drop]').forEach((b) => { b.onclick = () => { const [which, k] = b.dataset.drop.split(':'); error = ''; save({ ...filter, [which]: filter[which].filter((x) => x !== k) }); again('#lf-name'); }; });
    });
  }

  return {
    open: () => { error = ''; open(); },
    get: () => filter,
    /** What the server holds for this character; null means they have never chosen. */
    load(remote) { filter = remote ? tidy(remote) : stored(); h.changed(); },
  };
}
