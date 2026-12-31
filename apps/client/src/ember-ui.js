// The Ember Hour's badge beside the small map, and the calls to hub. The server says when it runs; this only
// counts down what it was last told. In streamer mode the badge stays and nothing pops up.
const CSS = `
#emberchip{position:absolute;right:136px;top:10px;z-index:4;min-height:40px;max-width:120px;padding:3px 9px 4px;text-align:center;cursor:pointer;border-radius:8px;border:2px solid #c59b52;color:#d9c79e;
  background:repeating-linear-gradient(92deg,#3c2717 0 3px,#432c1a 3px 7px,#352210 7px 10px,#3f2918 10px 15px);box-shadow:inset 0 0 0 2px #00000080,inset 0 0 10px #000a,0 4px 10px #000a;font:700 11px/1.25 Manrope,system-ui,sans-serif;white-space:nowrap}
#emberchip[hidden],#embercall[hidden]{display:none}
#emberchip b{display:block;font:800 12px Cinzel,Georgia,serif;color:#c59b52;letter-spacing:.3px;text-shadow:0 1px 2px #000}
#emberchip.lit{border-color:#e39b38;box-shadow:inset 0 0 0 2px #00000080,inset 0 0 14px #e39b3855,0 0 10px #e39b3877,0 4px 10px #000a;color:#ffe9bf}
#emberchip.lit b{color:#e39b38}
#embercall{position:absolute;left:50%;top:31%;transform:translateX(-50%);z-index:5;width:max-content;max-width:min(340px,86%);pointer-events:none;text-align:center;padding:8px 14px;border-radius:9px;border:2px solid #c59b52;background:#1d120af0;color:#f3e2bd;font:700 13px/1.35 Manrope,system-ui,sans-serif;box-shadow:0 0 18px #e39b3855}
#view:has(#emberchip:not([hidden])) #xpd{top:64px}
/* on a phone it is one low line in the band above the objective cards, so it never sits on them */
@media(max-width:820px),(max-height:520px){#emberchip{right:114px;top:4px;min-height:34px;max-width:none;padding:2px 9px}#emberchip b{display:inline;margin-right:6px}#view:has(#emberchip:not([hidden])) #xpd{top:58px}}
@media(max-width:400px){#emberchip{right:156px}}
`;

export const emberClock = (seconds) => {
  const m = Math.max(1, Math.ceil(seconds / 60));
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
};

export function makeEmberUI({ view, msg, streamer }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const chip = document.createElement('button'), call = document.createElement('div');
  chip.id = 'emberchip';
  chip.type = 'button';
  call.id = 'embercall';
  call.setAttribute('role', 'status');
  chip.hidden = call.hidden = true;
  view.append(chip, call);
  let now = null, gone = 0;

  function draw() {
    if (!now?.on) return void (chip.hidden = true);
    const past = (Date.now() - now.at) / 1000, left = (now.active ? now.endsIn : now.startsIn) - past;
    const text = `<b>Ember Hour</b>${now.active ? `${emberClock(left)} left` : `in ${emberClock(left)}`}`;
    if (chip.innerHTML !== text) chip.innerHTML = text;
    chip.classList.toggle('lit', now.active);
    chip.setAttribute('aria-label', chip.textContent.replace('Hour', 'Hour, '));
    chip.hidden = false;
  }
  function show(text) {
    call.textContent = text;
    call.hidden = false;
    clearTimeout(gone);
    gone = setTimeout(() => { call.hidden = true; }, 8000);
  }
  // asked for by a tap, so it shows in streamer mode too; the chat is too short on a phone to hold all of it
  chip.onclick = () => {
    if (!now) return;
    const text = now.active
      ? `The Ember Hour: ${now.newcomer ? 'half as much XP again, as you are new' : '30% more XP'}, better finds and fuller gathering until 8pm UK time.${now.label ? ` Now: ${now.label}.` : ''}`
      : 'The Ember Hour runs from 4pm to 8pm UK time every day: more XP, better finds and fuller gathering.';
    msg(text, 'good');
    show(text);
  };
  setInterval(draw, 5000);

  return {
    packet(p) {
      now = { ...p, at: Date.now() };
      draw();
      if (p.call) {
        msg(p.call, 'good');
        if (!streamer()) show(p.call); // streamer mode keeps the chat line and drops the pop-up
      }
    },
  };
}
