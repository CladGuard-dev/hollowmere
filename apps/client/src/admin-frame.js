/* The staff panel in the game is the admin page itself (/admin), framed over the game. Nothing is built twice. */
const CSS = `
#adm{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:#0a0806}
#adm .adm-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(6px + env(safe-area-inset-top)) 10px 6px;border-bottom:1px solid var(--brass2)}
#adm .adm-top b{font:700 16px Cinzel,serif;color:var(--gold)}
#adm .adm-top button{min-height:44px;min-width:96px}
#adm iframe{flex:1;width:100%;border:0;background:#0a0806}`;

/**
 * @param ui.api  (method, path, body) => Promise of the reply, signed as the player
 * @param ui.name () => the staff member's name
 * @param ui.page the page to show; only tests change it
 */
export function makeAdminFrame(ui) {
  const close = () => {
    document.getElementById('adm')?.remove();
    delete window.WYRDMERE_ADMIN;
  };
  /** `at` is a screen of the admin page, such as 'players' or 'player-12'. */
  const open = (at = 'today') => {
    close();
    if (!document.getElementById('adm-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'adm-css', textContent: CSS }));
    window.WYRDMERE_ADMIN = { api: ui.api, name: ui.name, close };
    const box = document.createElement('div');
    box.id = 'adm';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Staff panel');
    box.innerHTML = `<div class="adm-top"><b>Staff</b><button type="button">✕ Close</button></div><iframe title="Admin" src="${ui.page ?? '/admin.html'}#${at}"></iframe>`;
    box.querySelector('button').onclick = close;
    // the game's own keys (walking, chat) must not fire underneath
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    document.body.append(box);
    box.querySelector('button').focus();
  };
  return { open, close };
}
