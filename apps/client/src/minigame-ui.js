/**
 * What every minigame shows the same way: the camp panel with its stall, and the match card written as a
 * page of the Chronicle. Words passed as `name`, `say`, `line`, `label` and `over` are escaped here; `note`,
 * `sub`, `purse`, `title`, button labels, row values and `of` are HTML, so escape any player's name in them.
 */
const CSS = `
.cru-wood{color:#eadfc8;background:linear-gradient(#241a12,#120d09);border:2px solid #7a5a32;box-shadow:0 0 0 2px #000,0 14px 40px #000c;font:600 13.5px/1.4 Manrope,system-ui,sans-serif}
.cru-btn{min-height:40px;padding:6px 10px;border-radius:8px;border:1px solid #8a6a3a;background:linear-gradient(#3a2c1c,#221a10);color:#f2e4c6;font:700 13px Cinzel,serif}
.cru-btn:disabled{opacity:.45}
.cru-btn.red{border-color:#b0452f;background:linear-gradient(#6a2014,#3c100a);color:#ffe6da}
.cru-btn.on{border-color:#ffc864;box-shadow:0 0 0 1px #000,0 0 10px #ffb04066}
.cru-veil{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;padding:10px;background:#050302b8}
.cru-veil.open{display:flex}
.cru-card{width:min(420px,100%);max-height:calc(100dvh - 20px);overflow:auto;border-radius:12px;padding:12px 14px 14px}
.cru-card h2{margin:0;text-align:center;font:700 21px/1.2 Cinzel,serif;color:#f0cf8e}
.cru-card h3{margin:12px 0 6px;font:700 14px Cinzel,serif;color:#d9b878;border-bottom:1px solid #5a4224}
.cru-card p{margin:6px 0}
.cru-sub{text-align:center;color:#a8987c;font-size:12.5px;letter-spacing:.06em}
.cru-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #3a2c1a}
.cru-row span{flex:1;min-width:0}.cru-row small{display:block;color:#a8987c}
.cru-row .cru-btn{flex:none;min-width:86px}
.cru-btns{display:flex;gap:8px;margin-top:10px}.cru-btns .cru-btn{flex:1;min-height:46px}
.cru-coin{display:inline-block;width:18px;height:18px;margin-right:4px;vertical-align:-4px}
.cru-art{flex:none;width:46px;height:46px;padding:2px;box-sizing:border-box;border-radius:9px;border:1px solid #6a4e2a;background:radial-gradient(circle,#3a2c1c,#140e09)}
.cru-marks{display:flex;align-items:center;justify-content:center;gap:8px;margin:12px 0 2px;font:700 17px Cinzel,serif;color:#f0cf8e}.cru-marks .cru-coin{width:34px;height:34px;margin:0}
/* the match card is a page out of the Chronicle */
.cru-page{width:min(400px,100%);max-height:calc(100dvh - 20px);overflow:auto;box-sizing:border-box;padding:14px 22px 16px;color:#2e1d0c;border-radius:4px;border:1px solid #5a3e1c;
  background:radial-gradient(ellipse at 50% 40%,#f0e2bd,#dcc590 68%,#a98a55);box-shadow:inset 0 0 0 5px #0000,inset 0 0 0 6px #7a5a2c99,inset 0 0 36px #5a3a1488,0 16px 44px #000d;font:600 14px/1.45 Manrope,system-ui,sans-serif}
.cru-page img.seal{display:block;width:84px;height:84px;margin:0 auto 2px}
.cru-page .over{text-align:center;font:700 11.5px Cinzel,serif;letter-spacing:.22em;color:#7a5428;text-transform:uppercase}
.cru-page h2{margin:4px 0 0;text-align:center;font:700 25px/1.15 Cinzel,serif;color:#3a1c08}
.cru-page h2 small{display:block;font-size:14px;letter-spacing:.3em;color:#8a2a14}
.cru-page .of{text-align:center;font-style:italic;color:#6a4a28;margin-bottom:8px;border-bottom:3px double #7a5a2c;padding-bottom:8px}
.cru-page .row{display:flex;align-items:baseline;gap:6px;padding:4px 0}.cru-page .row i.dots{flex:1;border-bottom:2px dotted #7a5a2c88}.cru-page .row b{font:700 15px Cinzel,serif;text-align:right}
.cru-page .cru-btn{width:100%;min-height:46px;margin-top:12px}
`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A hidden full-screen layer on the page; add the class `open` to show it. */
export function veil(id) {
  if (!document.getElementById('cru-css-shared')) {
    const style = document.createElement('style');
    style.id = 'cru-css-shared';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const el = document.createElement('div');
  el.id = id;
  el.className = 'cru-veil';
  document.body.appendChild(el);
  return el;
}

/**
 * The camp panel. `buttons`: [{label, on, press}] after a Close button. `purse`: {icon, text} for the currency.
 * `sections`: [{title, rows:[{icon, name, line, button:{label, off, press}}]}].
 */
export function showCamp(el, { name, sub, say, note, under, buttons = [], purse, sections = [] }) {
  const presses = [];
  const btn = (b, cls = '') => `<button class="cru-btn ${cls}" data-press="${presses.push(b.press) - 1}"${b.off ? ' disabled' : ''}>${b.label}</button>`;
  const row = (r) => `<div class="cru-row">${r.icon ? `<img class="cru-art" src="${r.icon}" alt="">` : ''}<span><b>${esc(r.name)}</b><small>${esc(r.line)}</small></span>${btn(r.button)}</div>`;
  el.innerHTML = `<div class="cru-card cru-wood" role="dialog" aria-modal="true" aria-label="${esc(name)}">
    <h2>${esc(name)}</h2>${sub.map((s) => `<div class="cru-sub">${s}</div>`).join('')}
    <p>"${esc(say)}"</p>
    <p>${note}</p>
    ${under ? `<p class="cru-sub">${esc(under)}</p>` : ''}
    <div class="cru-btns"><button class="cru-btn" data-close>Close</button>${buttons.map((b) => btn(b, b.on ? 'on' : '')).join('')}</div>
    ${purse ? `<div class="cru-marks"><img class="cru-coin" src="${purse.icon}" alt=""> ${purse.text}</div>` : ''}
    ${sections.map((s) => `${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.rows.map(row).join('')}`).join('')}
  </div>`;
  el.querySelector('[data-close]').onclick = () => el.classList.remove('open');
  el.querySelectorAll('[data-press]').forEach((b) => (b.onclick = () => presses[Number(b.dataset.press)]()));
}

/** The match card. `headline` sits small over `title`; `rows`: [[label, value]]. Opens it. */
export function showResult(el, { seal, over, headline, title, of, rows, button = 'Back to camp' }) {
  el.innerHTML = `<div class="cru-page" role="dialog" aria-modal="true" aria-label="Match summary">
    <img class="seal" src="${seal}" alt=""><div class="over">${esc(over)}</div>
    <h2><small>${headline}</small>${title}</h2>
    <div class="of">${of}</div>
    ${rows.map(([k, v]) => `<div class="row"><span>${k}</span><i class="dots"></i><b>${v}</b></div>`).join('')}
    <button class="cru-btn on">${esc(button)}</button></div>`;
  el.querySelector('button').onclick = () => el.classList.remove('open');
  el.classList.add('open');
}
