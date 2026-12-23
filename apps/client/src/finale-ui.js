// The closing scene: the screen darkens at the edges, the island's deeds are read out down it, and the cape
// is named. The hall and its rising pages are drawn behind by game.js; this is only the words.
const CSS = `
#finale{position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;
  padding:calc(env(safe-area-inset-top) + 7vh) 16px calc(env(safe-area-inset-bottom) + 3vh);color:#f5efeb;cursor:pointer;
  background:linear-gradient(rgba(14,9,7,.92),rgba(14,9,7,.35) 26%,rgba(14,9,7,0) 44%,rgba(14,9,7,0) 62%,rgba(14,9,7,.94));animation:fin-in 1.6s ease both}
#finale h2{margin:0;font:700 clamp(27px,8vw,52px)/1.15 Cinzel,Georgia,serif;color:#e8bd5e;text-shadow:0 2px 12px #000}
#finale p{margin:8px 0 0;font:600 15px/1.5 Cinzel,Georgia,serif;text-shadow:0 1px 6px #000}
#finale .fin-roll{height:18vh;overflow:hidden;width:min(440px,100%);mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent);-webkit-mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent)}
#finale ul{list-style:none;margin:0;padding:18vh 0 0;font:600 14px/1.9 Cinzel,Georgia,serif;color:#c9b48c;animation:fin-roll var(--roll) linear forwards}
#finale button{margin-top:10px;min-height:46px;padding:8px 28px;font:700 15px Cinzel,Georgia,serif;color:#f5efeb;background:linear-gradient(#4a321f,#22160e);border:2px solid #c59b52;border-radius:6px;cursor:pointer}
/* nothing of the game's own screen shows through: only the 3D view stays, and it takes the whole window */
body.finale-on #app{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
body.finale-on #side,body.finale-on #view>:not(#cv){display:none!important}
body.finale-on>:not(#app):not(#finale){visibility:hidden}
@keyframes fin-in{from{opacity:0}}
@keyframes fin-roll{to{transform:translateY(-100%)}}`;

export function showFinale({ name, deeds, esc, onClose }) {
  document.getElementById('finale')?.remove();
  if (!document.getElementById('finale-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'finale-css', textContent: CSS }));
  const el = document.createElement('div');
  el.id = 'finale';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `<div><h2>Chronicle of Wyrdmere</h2><p>${esc(name)}, the last name is written.</p></div>
    <div style="width:100%;display:flex;flex-direction:column;align-items:center">
      <div class="fin-roll"><ul style="--roll:${Math.max(12, deeds.length * 0.5)}s">${deeds.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
      <p>The Wyrdmere Chronicle Cape is yours. The Sovereign Hall is open to you.</p>
      <button type="button">Close the book</button></div>`;
  const close = () => { el.remove(); document.body.classList.remove('finale-on'); onClose(); };
  el.querySelector('button').onclick = close;
  document.body.classList.add('finale-on');
  document.body.append(el);
}
