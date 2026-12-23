// The header every page wears: server state, who is signed in, and the menu on a phone.
import { $, esc, health, logOut, onSession, session } from './api.js';

health.then((h) => {
  $('gem').classList.add(h?.ok ? 'on' : 'off');
  $('live').innerHTML = !h?.ok ? 'Server offline' : h.online ? `<b class="num">${h.online}</b> playing now` : 'Server online';
});
onSession(() => {
  const el = $('who');
  if (!session.access) { el.innerHTML = '<a class="btn small" href="/account">Log in</a>'; return; }
  el.innerHTML = `<a href="/account">${esc(session.name)}</a>`;
});
$('menu').onclick = () => { const open = $('nav').classList.toggle('open'); $('menu').setAttribute('aria-expanded', String(open)); };
document.querySelectorAll<HTMLElement>('[data-logout]').forEach((b) => { b.onclick = () => void logOut(); });

/* installing as an app: the button only shows where the browser offers it */
let offer: { prompt: () => void } | null = null;
const buttons = () => document.querySelectorAll<HTMLElement>('[data-install]');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as never; buttons().forEach((b) => { b.hidden = false; }); });
buttons().forEach((b) => { b.onclick = () => { offer?.prompt(); offer = null; buttons().forEach((x) => { x.hidden = true; }); }; });
