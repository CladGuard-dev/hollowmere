/** Moving between the real buttons of whatever panel is open. No pointer is imitated: one button is chosen, and pressed. */
const PRESSABLE = 'button,a[href],input:not([type=hidden]),select,textarea,[role=button],[tabindex="0"]';
/** Panels that can lie over the game, the topmost first. */
const PANELS = ['#ctxlost', '#sheet.open', '#ctx.open', '#dwwarn.open', '.cru-veil.open', '#lb-veil.open', '#bigmap:not([hidden])', '#dlg.open', '#forum.open', '#sg', '#finale', '#intro.open', '#adm', '#login.open'];

const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
export function topPanel() {
  for (const p of PANELS) for (const el of document.querySelectorAll(p)) if (seen(el)) return el;
  return [...document.querySelectorAll('dialog[open],[role=dialog][aria-modal=true],[role=alertdialog]')].find(seen) ?? null;
}
/** A minigame's own buttons lie loose over the game, in no panel. Menu gathers them up so that they can be chosen between. */
const GAME_BUTTONS = ['#vig', '#vlt', '#gal', '#cvy', '#fw'].flatMap((g) => [`${g}-bar button`, `${g}-quit`, `${g}-leave`]).concat('#lb-chip').join(',');
export const gameButtons = {
  id: 'game-buttons',
  querySelectorAll: () => [...document.querySelectorAll(GAME_BUTTONS)],
  querySelector: () => null,
  contains: (el) => el.matches(GAME_BUTTONS),
};

export const pressables = (root) => [...root.querySelectorAll(PRESSABLE)].filter((el) => !el.disabled && seen(el));

const SHUTS = /^(✕|×|close|cancel|back|← ?back|turn back|fight on|not now|no)\b|^[✕×]/i;
/** The button that puts a panel away, if it has one. */
export const closer = (root) => root.querySelector('#dw-back,[data-no],[data-close],#fclose,#bmx') ?? pressables(root).find((b) => SHUTS.test(b.textContent.trim()) || /^close/i.test(b.getAttribute('aria-label') ?? ''));

export function makeFocus() {
  let el = null, at = 0, home = null;
  const mark = (to) => {
    if (to === el) return;
    el?.classList.remove('pad-on');
    el = to;
    if (el && home) at = Math.max(0, pressables(home).indexOf(el)); // so that a redraw under it finds the same place
    el?.classList.add('pad-on');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return {
    get el() { return el; },
    clear() { mark(null); home = null; },
    /** Keeps the choice alive while a panel redraws itself under it. */
    keep(root, first) {
      const list = pressables(root);
      if (home !== root || !el) { home = root; at = 0; // or a panel that opened before its contents came
        mark((first && root.querySelector(first)) || list.find((b) => !SHUTS.test(b.textContent.trim())) || list[0] || null); }
      else if (!el?.isConnected || !seen(el) || !root.contains(el)) mark(list[Math.min(at, list.length - 1)] ?? null);
      at = Math.max(0, list.indexOf(el));
      el?.classList.add('pad-on');
    },
    /** To the nearest button that way. */
    move(root, dx, dy) {
      if (!el) return this.keep(root);
      if (dx && el.matches('input[type=range]')) { el.value = Number(el.value) + dx * Number(el.step || 1); for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true })); return; }
      if (dx && el.tagName === 'SELECT') { el.selectedIndex = Math.min(el.length - 1, Math.max(0, el.selectedIndex + dx)); el.dispatchEvent(new Event('change', { bubbles: true })); return; }
      const a = el.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
      let best = null, far = 1e9;
      for (const b of pressables(root)) {
        if (b === el) continue;
        const r = b.getBoundingClientRect();
        /* from edge to edge along the push, and how far off to the side it lies */
        const ahead = dx > 0 ? r.left - a.right : dx < 0 ? a.left - r.right : dy > 0 ? r.top - a.bottom : a.top - r.bottom;
        if (ahead < -Math.min(dx ? a.width : a.height, dx ? r.width : r.height) * 0.5) continue;
        const along = dx ? (r.x + r.width / 2 - ax) * dx : (r.y + r.height / 2 - ay) * dy;
        if (along <= 1) continue;
        const side = dx ? Math.max(0, r.top - a.bottom, a.top - r.bottom) + Math.abs(r.y + r.height / 2 - ay) * 0.3 : Math.max(0, r.left - a.right, a.left - r.right) + Math.abs(r.x + r.width / 2 - ax) * 0.3;
        const d = Math.max(0, ahead) + side * (dx ? 4 : 2);
        if (d < far) { far = d; best = b; }
      }
      if (best) mark(best);
    },
    press() {
      if (!el) return;
      if (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea')) return el.focus();
      if (el.tagName === 'SELECT') return this.move(home, el.selectedIndex === el.length - 1 ? -el.length : 1, 0);
      el.click();
    },
    menu() { el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); },
  };
}
