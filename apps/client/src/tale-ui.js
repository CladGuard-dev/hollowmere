// Your Tale, a part of the Journal: pages about what this character has done. The server writes them
// (engine/tales.ts); this only shows them.
import './tale.css';

export function makeTale({ esc, online }) {
  let title = 'Your Tale', writing = false, pages = null;
  const day = (at) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

  return {
    packet(p) { title = p.title; writing = p.writing; pages = p.pages; },
    /** The button's word: the pages take their true name once the story is finished. */
    tab: () => (title === 'Your Tale' ? 'Tale' : 'Chronicle'),
    html() {
      if (!online()) return '<p class="muted">Your Tale is written when you play online.</p>';
      const head = `<h3 class="tale-h">${esc(title)}</h3>`;
      if (!pages) return `${head}<p class="muted">Turning the pages…</p>`;
      const wait = writing ? '<p class="muted" role="status">The ink is still wet. Stay a moment.</p>' : '';
      if (!pages.length && !writing) return `${head}<p class="muted">Nothing yet worth the ink. Finish a quest, find a new town, or survive something you should not have.</p>`;
      return head + wait + pages.map((pg) => `<article class="tale-page"><h4>${esc(day(pg.at))}</h4>${pg.body.split(/\n+/).map((para) => `<p>${esc(para)}</p>`).join('')}${pg.ai ? '<small class="muted">Written by AI from what you did.</small>' : ''}</article>`).join('')
        + '<p class="muted">At most one new page a day, and only when there is something to tell.</p>';
    },
  };
}
