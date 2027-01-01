/**
 * The Deepwild on screen: the warning at the line, the notice as it is crossed, and the depth badge
 * worn while inside. DOM only; game.js decides when.
 */
import { TIER_NAMES, deepwildRange, depthTier } from '@hollowmere/shared';

/* A cracked, long-jawed skull cut from flat facets: our own, drawn here so it needs no download. */
const SKULL = `<svg viewBox="0 0 32 32" aria-hidden="true">
<path fill="#d8d0bc" d="M16 2 25 5 29 12 28 19 23 22 22 29 19 30 16 28 13 30 10 29 9 22 4 19 3 12 7 5Z"/>
<path fill="#a89e88" d="M16 2 25 5 29 12 28 19 23 22 22 29 19 30 16 28Z"/>
<path fill="#120c0a" d="M7 13 13 14 14 18 10 20 7 18ZM25 13 19 14 18 18 22 20 25 18ZM16 19 18.5 23.5 16 22.5 13.5 23.5Z"/>
<path stroke="#120c0a" stroke-width="1.2" fill="none" d="M18 2.6 16.5 7 19 9 17.5 12M12.5 26v3M16 25.5v2.8M19.5 26v3"/></svg>`;

/* One sword for duel ground, two crossed for open war. */
const sword = (turn) => `<path transform="rotate(${turn} 16 16)" fill="#e8e0cc" stroke="#120c0a" stroke-width="1.2" d="M15 3 16 1.5 17 3 18 21H22V24H17.5V29H14.5V24H10V21H14Z"/>`;
const SINGLE = `<svg viewBox="0 0 32 32" aria-hidden="true">${sword(45)}</svg>`;
const MULTI = `<svg viewBox="0 0 32 32" aria-hidden="true">${sword(45)}${sword(-45)}</svg>`;

/* The Depth Ring: five arcs round the little map, one for each tier, lit as far as you have gone. */
const arc = (i) => {
  const at = (deg) => [50 + 47 * Math.cos((deg * Math.PI) / 180), 50 + 47 * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(2)).join(' ');
  const from = -88 + i * 72, to = from + 68, mid = from + 34;
  const [tx, ty] = [50 + 47 * Math.cos((mid * Math.PI) / 180), 50 + 47 * Math.sin((mid * Math.PI) / 180)];
  return `<g class="t${i + 1}"><path d="M${at(from)}A47 47 0 0 1 ${at(to)}"/><circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="5.6"/><text x="${tx.toFixed(1)}" y="${(ty + 2.9).toFixed(1)}">${i + 1}</text></g>`;
};
const RING = `<svg viewBox="-4 -4 108 108" aria-hidden="true">${[0, 1, 2, 3, 4].map(arc).join('')}</svg>`;

const CSS = `
#dwring{position:absolute;right:4px;top:4px;width:140px;height:140px;pointer-events:none;display:none;z-index:2}
#dwring.on{display:block}
#dwring svg{width:100%;height:100%;overflow:visible}
#dwring path{fill:none;stroke:#3a302a;stroke-width:5}
#dwring circle{fill:#14100e;stroke:#5a4a3a;stroke-width:1}
#dwring text{fill:#8a7a66;font:800 8px Manrope,system-ui,sans-serif;text-anchor:middle}
#dwring .past path{stroke:#8a4a22}#dwring .past text{fill:#d8a070}
#dwring .here path{stroke:#ff8a2a;filter:drop-shadow(0 0 3px #ff6a10)}
#dwring .here circle{fill:#ff8a2a;stroke:#ffe0a0}#dwring .here text{fill:#1a0c04}
body.deepwild #compass{right:150px}
#dwbadge em{display:block;white-space:pre;font-style:normal;color:#d8c8a8;font-size:11.5px}
#dwbadge em.skulled{color:#ffb24a}#dwbadge em.red{color:#ff5a44}
#dwgrip{pointer-events:auto;position:absolute;right:10px;top:250px;display:none;min-width:110px;min-height:44px;padding:4px 10px;border-radius:8px;z-index:3;
  background:#100b0ae6;border:2px solid #6d5a44;color:#efe6d2;font:800 12.5px/1.2 Manrope,system-ui,sans-serif}
#dwgrip.on{display:block}
#dwgrip.held{border-color:#e8b04a;box-shadow:0 0 12px #e8901088;color:#ffd890}
#dwgrip i{display:block;height:4px;margin-top:4px;border-radius:2px;background:linear-gradient(90deg,#e8b04a var(--g),#2a211a var(--g))}
#dwchan{position:absolute;left:50%;top:60%;transform:translateX(-50%);display:none;width:210px;padding:6px 10px 8px;border-radius:8px;text-align:center;pointer-events:none;z-index:3;
  background:#100b0af0;border:2px solid #b07a3a;color:#ffe2b0;font:800 13px Manrope,system-ui,sans-serif}
#dwchan.on{display:block}
#dwchan i{display:block;height:5px;margin-top:5px;border-radius:3px;background:#2a1c10;overflow:hidden}
#dwchan i::after{content:'';display:block;height:100%;background:#ff9a3a;transform-origin:left;animation:dwc var(--s) linear forwards}
@keyframes dwc{from{transform:scaleX(0)}to{transform:scaleX(1)}}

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
@media(max-width:820px){#dwbadge{top:96px;right:auto;left:10px}#dwring{width:118px;height:118px}#dwgrip{top:186px;right:auto;left:10px}#dwchan{left:40%;width:180px}body.deepwild #compass{right:126px}}
/* a phone on its side: the ring shrinks to the small map, and the badge and Death Grip move off the emotes to the left */
@media(max-height:520px){#dwring{width:118px;height:118px}#dwbadge{top:96px;right:auto;left:10px}#dwgrip{top:154px;right:auto;left:10px}body.deepwild #compass{right:126px}}
@media(max-height:520px){#dwwarn .card{width:min(520px,100%);padding:8px 14px 10px;font-size:13px}#dwwarn svg{display:none}#dwwarn h2{font-size:16px;margin-bottom:6px}
#dwwarn ul{margin-bottom:4px}#dwwarn li{margin:2px 0}#dwwarn label{min-height:32px}#dwwarn button{min-height:40px}}
`;

export function makeDeepwildUI(view, { grip = () => {} } = {}) {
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
    <li>If a player brings you down you keep only your <b>three most valuable things</b>. Everything else, <b>worn or carried</b>, is theirs.</li>
    <li>Strike first and you are Blood-marked: you keep nothing you do not grip.</li>
    <li>From the Ruins inward a teleport takes a moment, and a blow breaks it.</li>
    <li>Until you hold a trade pass (10 Renown), no player can touch you, nor you them.</li></ul>
    <label><input type="checkbox" id="dw-never">Don't warn me again</label>
    <div class="btns"><button id="dw-back">Turn back</button><button id="dw-enter">Enter</button></div></div>`);
  const ring = add(view, 'div', 'dwring', RING);
  const hold = add(view, 'button', 'dwgrip', '<span></span><i></i>');
  const chan = add(view, 'div', 'dwchan', 'Drawing the spell…<i></i>');
  hold.onclick = () => grip(!hold.classList.contains('held'));
  let pk = null;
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
      note.innerHTML = level ? `THE DEEPWILD<small>${TIER_NAMES[depthTier(level)].toUpperCase()}</small>` : 'You are safe again';
      replay(note, 'show');
    },
    /** What the server says of this player: mode, marks, grip, a channel under way. */
    state(s) {
      const was = pk?.channelS ?? 0;
      pk = s;
      shown = null;
      if (s.channelS && !was) { chan.style.setProperty('--s', `${s.channelS}s`); replay(chan, 'on'); }
      if (!s.channelS) chan.classList.remove('on');
      hold.classList.toggle('on', s.tier > 0 && !s.safe);
      hold.classList.toggle('held', s.grip);
      hold.querySelector('span').textContent = s.grip ? 'Death Grip held' : 'Death Grip';
      hold.style.setProperty('--g', `${s.grit}%`);
      hold.setAttribute('aria-pressed', String(s.grip));
    },
    reset() { pk = null; shown = null; chan.classList.remove('on'); hold.classList.remove('on'); },
    /** Keeps the badge and ring current; cheap enough to call every frame. */
    badge(level, combat) {
      const mark = pk?.skull ?? 'NONE';
      const key = `${level}:${combat}:${pk?.safe}:${pk?.multi}:${mark}:${pk?.skullS}:${pk?.hot}`;
      if (key === shown) return;
      shown = key;
      const r = deepwildRange(combat, level);
      const tier = depthTier(level);
      const marked = mark === 'NONE' ? '' : mark === 'RED_SKULLED' ? 'Red Oath' : `Blood-mark ${Math.ceil((pk?.skullS ?? 0) / 60)}m`;
      badge.classList.toggle('on', !!r || !!marked);
      ring.classList.toggle('on', !!r);
      ring.querySelectorAll('g').forEach((g, i) => { g.classList.toggle('here', i + 1 === tier); g.classList.toggle('past', i + 1 < tier); });
      const multi = !!pk?.multi, ground = multi ? 'Open war' : 'Duel ground';
      badge.querySelector('svg').outerHTML = !r ? SKULL : multi ? MULTI : SINGLE;
      title.textContent = r ? TIER_NAMES[tier] : 'Marked';
      range.textContent = r && !pk?.safe ? (tier === 5 ? 'Any level' : `Lv ${r.min}-${r.max}`) : '';
      let note2 = badge.querySelector('em');
      if (!note2) { note2 = document.createElement('em'); badge.querySelector('div').appendChild(note2); }
      note2.textContent = [r ? (pk?.safe ? 'No player fights' : ground) : '', marked].filter(Boolean).join('\n');
      note2.className = mark === 'RED_SKULLED' ? 'red' : mark === 'SKULLED' ? 'skulled' : '';
      badge.classList.toggle('d2', tier === 3);
      badge.classList.toggle('d3', tier > 3);
      badge.setAttribute('aria-label', r ? `${TIER_NAMES[tier]}, depth ${tier}. ${ground}. Players of combat level ${r.min} to ${r.max} can attack you.` : marked);
      if (tier !== depth) replay(badge, 'pulse');
      depth = tier;
    },
  };
}
