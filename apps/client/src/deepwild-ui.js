/**
 * The Deepwild on screen: the warning at the line, the notice as it is crossed, and the depth badge
 * worn while inside. DOM only; game.js decides when.
 */
import { DEEPWILD_TELEPORT_MAX_LEVEL, deepwildRange } from '@hollowmere/shared';

/* A cracked, long-jawed skull cut from flat facets: our own, drawn here so it needs no download. */
const SKULL = `<svg viewBox="0 0 32 32" aria-hidden="true">
<path fill="#d8d0bc" d="M16 2 25 5 29 12 28 19 23 22 22 29 19 30 16 28 13 30 10 29 9 22 4 19 3 12 7 5Z"/>
<path fill="#a89e88" d="M16 2 25 5 29 12 28 19 23 22 22 29 19 30 16 28Z"/>
<path fill="#120c0a" d="M7 13 13 14 14 18 10 20 7 18ZM25 13 19 14 18 18 22 20 25 18ZM16 19 18.5 23.5 16 22.5 13.5 23.5Z"/>
<path stroke="#120c0a" stroke-width="1.2" fill="none" d="M18 2.6 16.5 7 19 9 17.5 12M12.5 26v3M16 25.5v2.8M19.5 26v3"/></svg>`;

const CSS = `
#dwbadge{position:absolute;right:10px;top:192px;display:none;align-items:center;gap:6px;min-width:110px;padding:4px 8px 4px 5px;border-radius:8px;pointer-events:none;z-index:3;
  background:#100b0ae6;border:2px solid #6d5a44;box-shadow:0 0 0 1px #000,0 4px 12px #000a;font:800 12.5px/1.25 Manrope,system-ui,sans-serif;color:#efe6d2;white-space:nowrap}
#dwbadge.on{display:flex}
#dwbadge svg{width:26px;height:26px;flex:none}
#dwbadge b{display:block;font:700 12.5px/1.2 Cinzel,serif;letter-spacing:.02em}
#dwbadge span{display:block;color:#f0b27a;font-variant-numeric:tabular-nums}
#dwbadge.d2{border-color:#a0401f;background:#1a0b08ee}
#dwbadge.d2 span{color:#ff9466}
#dwbadge.d3{border-color:#d0261a;background:#240605f2;box-shadow:0 0 0 1px #000,0 0 14px #c0140c88}
#dwbadge.d3 span{color:#ff6a55}
#dwbadge.d3 svg{filter:drop-shadow(0 0 3px #ff3a20)}
#dwbadge.pulse{animation:dwp .7s ease-out}
@keyframes dwp{0%{transform:scale(1)}30%{transform:scale(1.16);filter:brightness(1.7)}100%{transform:scale(1)}}
#dwnote{position:absolute;left:0;right:0;top:46%;padding:10px 12px 11px;text-align:center;pointer-events:none;opacity:0;z-index:3;
  background:linear-gradient(90deg,#0000,#140504f0 14%,#140504f0 86%,#0000);border-block:1px solid #8a2a1c;
  font:700 clamp(19px,5.6vw,30px)/1.15 Cinzel,serif;letter-spacing:.07em;color:#f2e4cc;text-shadow:0 2px 3px #000}
#dwnote small{display:block;margin-top:3px;font:800 13px Manrope,system-ui,sans-serif;letter-spacing:.12em;color:#ff8468}
#dwnote.safe{background:linear-gradient(90deg,#0000,#0b1210ee 14%,#0b1210ee 86%,#0000);border-color:#4d6a55}
#dwnote.show{animation:dwn 2.8s ease-out}
@keyframes dwn{0%{opacity:0;transform:scaleY(.2)}8%{opacity:1;transform:scaleY(1)}78%{opacity:1}100%{opacity:0}}
#dwwarn{position:fixed;inset:0;z-index:8;display:none;align-items:center;justify-content:center;padding:12px;background:#050202c4}
#dwwarn.open{display:flex}
#dwwarn .card{width:min(380px,100%);max-height:calc(100dvh - 24px);overflow:auto;padding:14px 16px 16px;border-radius:12px;color:#eadfc8;
  background:linear-gradient(#1c0d0a,#0e0807);border:2px solid #8a2a1c;box-shadow:0 0 0 3px #000,0 0 40px #7a0f0888,0 18px 50px #000;font:600 14px/1.4 Manrope,system-ui,sans-serif}
#dwwarn svg{display:block;width:46px;height:46px;margin:0 auto 6px}
#dwwarn h2{text-align:center;font:700 20px/1.2 Cinzel,serif;color:#ff9a7a;margin:0 0 10px}
#dwwarn ul{margin:0 0 10px;padding-left:18px}#dwwarn li{margin:5px 0}#dwwarn li::marker{color:#c4432c}
#dwwarn label{display:flex;gap:10px;align-items:center;min-height:40px;color:#bcae94;cursor:pointer}
#dwwarn input{width:20px;height:20px;accent-color:#a4341f;flex:none}
#dwwarn .btns{display:flex;gap:10px;margin-top:6px}
#dwwarn button{flex:1;min-height:48px;border-radius:9px;font:700 16px Cinzel,serif}
#dw-back{background:linear-gradient(#3b4438,#262d24);border:1px solid #6f7d66;color:#e6eadc}
#dw-enter{background:linear-gradient(#7a2416,#4a130c);border:1px solid #c0503a;color:#ffe7dc}
@media(max-width:820px){#dwbadge{top:158px}}
@media(max-height:520px){#dwwarn .card{width:min(520px,100%);padding:8px 14px 10px;font-size:13px}#dwwarn svg{display:none}#dwwarn h2{font-size:16px;margin-bottom:6px}
#dwwarn ul{margin-bottom:4px}#dwwarn li{margin:2px 0}#dwwarn label{min-height:32px}#dwwarn button{min-height:40px}}
`;

export function makeDeepwildUI(view) {
  const add = (parent, tag, id, html = '') => {
    const el = document.createElement(tag);
    if (id) el.id = id;
    el.innerHTML = html;
    parent.appendChild(el);
    return el;
  };
  add(document.head, 'style', 'dwcss', CSS);
  const badge = add(view, 'div', 'dwbadge', `${SKULL}<div><b></b><span></span></div>`);
  const note = add(view, 'div', 'dwnote');
  const warn = add(document.body, 'div', 'dwwarn', `<div class="card" role="alertdialog" aria-modal="true" aria-labelledby="dw-title">${SKULL}
    <h2 id="dw-title">You are about to enter the Deepwild</h2>
    <ul><li>Other players may attack you here. The further north, the wider the gap in levels.</li>
    <li>If you fall you drop <b>your whole pack</b>.</li><li>What you are wearing stays on you.</li>
    <li>Teleports fail beyond Deepwild level ${DEEPWILD_TELEPORT_MAX_LEVEL}.</li></ul>
    <label><input type="checkbox" id="dw-never">Don't warn me again</label>
    <div class="btns"><button id="dw-back">Turn back</button><button id="dw-enter">Enter</button></div></div>`);
  const title = badge.querySelector('b'), range = badge.querySelector('span'), never = warn.querySelector('#dw-never');
  let shown = '', depth = 0, answer = null;
  const close = (enter) => {
    warn.classList.remove('open');
    const done = answer;
    answer = null;
    done?.(enter, never.checked);
  };
  warn.querySelector('#dw-back').onclick = () => close(false);
  warn.querySelector('#dw-enter').onclick = () => close(true);
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  return {
    get open() { return warn.classList.contains('open'); },
    /** Puts the warning up; `done(enter, never)` once answered. A second call only replaces the callback. */
    ask(done) {
      answer = done;
      never.checked = false;
      warn.classList.add('open');
    },
    /** Takes the warning down unanswered (a fight has started: nothing may stand in the way). */
    dismiss() { answer = null; warn.classList.remove('open'); },
    /** Takes down the panel and the notice at once. */
    clear() { this.dismiss(); note.classList.remove('show'); },
    /** The full-width notice as the line is crossed. */
    notice(level) {
      note.classList.toggle('safe', !level);
      note.innerHTML = level ? `THE DEEPWILD<small>LEVEL ${level}</small>` : 'You are safe again';
      replay(note, 'show');
    },
    /** Keeps the badge current; cheap enough to call every frame. */
    badge(level, combat) {
      const key = level > 0 ? `${level}:${combat}` : '';
      if (key === shown) return;
      shown = key;
      const r = deepwildRange(combat, level);
      badge.classList.toggle('on', !!r);
      if (!r) { depth = 0; return; }
      title.textContent = `Deepwild ${level}`;
      range.textContent = `Lv ${r.min}-${r.max}`;
      badge.classList.toggle('d2', level > 10 && level <= 25);
      badge.classList.toggle('d3', level > 25);
      badge.setAttribute('aria-label', `Deepwild level ${level}. Players of combat level ${r.min} to ${r.max} can attack you.`);
      if (level !== depth) replay(badge, 'pulse');
      depth = level;
    },
  };
}
