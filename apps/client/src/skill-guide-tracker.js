// "Track on screen": a small tag for up to two skills, kept on this device. It sits in the game view under
// the quest box, on the left, clear of the small map and round buttons (right) and the chat (bottom).
import { skillKey } from '@hollowmere/shared/skill-aliases';
import { formatTime } from './xp-rate.js';
import { emblemSVG } from './skill-guide-emblems.js';

const KEY = 'hm_skill_track';
export const MAX_TRACKED = 2;
const short = (n) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n / 10) * 10));

export function makeTracker({ view, stats, name, open, hidden }) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY) || '[]').map(skillKey).filter((k) => name(k)).slice(0, MAX_TRACKED); } catch {}
  const el = document.createElement('div');
  el.id = 'sgt';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Tracked skills');
  view.appendChild(el);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    if (b.dataset.drop) set(b.dataset.k, false);
    else open(b.dataset.k);
  });

  function build() {
    el.innerHTML = list.map((k) => `<div class="sgt" data-s="${k}"><button type="button" class="sgt-go" data-k="${k}"><span class="sgt-e">${emblemSVG(k, 22)}</span><span class="sgt-t"><span><b></b><em></em></span><i><u></u></i><small></small></span></button><button type="button" class="sgt-x" data-k="${k}" data-drop="1" aria-label="Stop tracking ${name(k)}">✕</button></div>`).join('');
    paint();
  }
  /** Below the quest box, and never down into the chat. */
  function place() {
    const top = view.getBoundingClientRect().top;
    const quest = view.querySelector('#track')?.getBoundingClientRect();
    let under = quest?.height ? quest.bottom - top + 6 : 44;
    // the Deepwild badge comes first: stand below it (its passing banner is drawn over the tracker anyway)
    const badge = view.querySelector('#dwbadge')?.getBoundingClientRect();
    if (badge?.height && badge.left < view.getBoundingClientRect().left + 290) under = Math.max(under, badge.bottom - top + 6);
    const chat = view.querySelector('#chat')?.getBoundingClientRect();
    const floor = chat?.height ? chat.top - top - 4 : view.clientHeight - 4;
    el.style.top = `${under}px`;
    // on a short screen the two stand side by side, and if even that will not fit they wait
    const room = floor - under;
    el.classList.toggle('row', room < list.length * 48);
    el.classList.toggle('tight', room < 44);
    // the round buttons hang under the small map: a row must stop short of them
    el.style.width = '';
    el.classList.remove('slim');
    const orbs = view.querySelector('#orbs')?.getBoundingClientRect();
    if (el.classList.contains('row') && orbs?.width && orbs.bottom - top > under) {
      const width = orbs.left - el.getBoundingClientRect().left - 6;
      if (el.scrollWidth > width) {
        // no room for the two crosses: a tap opens the guide, where the box unticks
        el.classList.add('slim');
        el.style.width = `${width}px`;
      }
    }
  }
  function paint() {
    el.hidden = !list.length || hidden();
    if (el.hidden) return;
    for (const box of el.children) {
      const k = box.dataset.s, s = stats(k);
      box.querySelector('b').textContent = name(k);
      box.querySelector('em').textContent = s.level;
      box.querySelector('u').style.width = `${Math.max(0, Math.min(1, s.part)) * 100}%`;
      const line = s.max ? 'Top level' : s.perHour === null ? '— XP/hr' : `${short(s.perHour)} XP/hr · ${s.paused ? 'paused' : formatTime(s.time)}`;
      box.querySelector('small').textContent = line;
      box.querySelector('.sgt-go').setAttribute('aria-label', `${name(k)} level ${s.level}, ${Math.floor(s.part * 100)} per cent to the next. ${line}. Open the guide`);
    }
    place();
  }
  function set(k, on) {
    list = list.filter((x) => x !== k);
    if (on) list = [...list, k].slice(-MAX_TRACKED);
    save();
    build();
  }
  build();
  setInterval(paint, 1000);
  addEventListener('resize', paint);
  return { set, paint, has: (k) => list.includes(k), list: () => [...list] };
}
