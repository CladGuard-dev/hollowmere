/* The staff panel in the game: quick jobs while playing. Reports, who is online, moderating one
   person and announcements; everything else is on the full page at /admin. Every button calls a
   staff route that checks the role and the rank again and writes it to the log. */
import { openStaffReports } from './staff-reports.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (ts) => new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short' });
const until = (ts) => day(ts) + ', ' + new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const CSS = `
.sp-top{display:flex;align-items:center;gap:8px}
.sp-top h2{margin:0;flex:1;min-width:0;overflow-wrap:anywhere}
#box .sp-top .xbtn{width:44px;height:44px}
#box .sp button{min-height:48px}
.sp input,.sp select{font:16px Manrope;min-height:48px;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid var(--brass2);background:#120c08;color:#fff;min-width:0;width:100%}
.sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0}
.sp-grid>:only-child,.sp-wide{grid-column:1/-1}
.sp-line{display:flex;gap:8px;margin:6px 0}
.sp-line button{flex:none}
.sp-list{display:flex;flex-direction:column;gap:6px;margin:6px 0}
#box .sp .sp-row{display:flex;align-items:center;gap:8px;text-align:left;width:100%;padding:8px 12px}
.sp-row span{flex:1;min-width:0;overflow-wrap:anywhere}
.sp-row small{display:block;font-size:12px;color:#b7a27a;font-weight:400}
#box .sp button.sp-bad{background:#4a1a15;border-color:#a8483c;color:#fff}
.sp-ask{border:1px solid #a8483c;border-radius:9px;padding:9px 11px;margin:8px 0;background:#2a100c}
.sp-ask p{margin:0 0 6px;overflow-wrap:anywhere}
.sp-say{min-height:20px;margin:6px 0 0;font-weight:700;color:var(--gold);overflow-wrap:anywhere}
.sp-say.bad{color:#ff8a80}
.sp summary{min-height:48px;display:flex;align-items:center;cursor:pointer;font:700 13px Cinzel,serif;color:var(--gold);letter-spacing:.07em}
.sp summary::after{content:"▸";margin-left:8px}.sp [open]>summary::after{content:"▾"}
.sp-hist{font-size:13px;margin:4px 0;overflow-wrap:anywhere}
.sp a{color:var(--ink2)}`;

const BANS = [['1 day', 24], ['7 days', 168], ['30 days', 720]];
const MUTES = [['1 hour', 1], ['1 day', 24], ['7 days', 168]];
const ROLE = { moderator: 'Mod', admin: 'Admin' };

/**
 * @param ui.dialog    the game's dialog(html, bind, wide)
 * @param ui.api       (method, path, body) => Promise of the reply
 * @param ui.role      () => 'moderator' | 'admin' | 'player'
 * @param ui.me        () => { id, name }
 * @param ui.reports   () => how many reports are open
 * @param ui.changed   (openCount) refreshes the badges
 * @param ui.viewPost  (threadId, postId) opens the forum there
 * @param ui.items     () => [{ key, name, icon }] for the owner's give list
 * @param ui.skills    [[id, name]]
 * @param ui.close     closes the dialog
 */
export function makeStaffPanel(ui) {
  const $ = (id) => document.getElementById(id);
  const staff = () => ui.role() === 'admin' || ui.role() === 'moderator';
  const owner = () => ui.role() === 'admin';
  let picked = [];

  const show = (title, html, back, bind) => {
    if (!$('sp-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'sp-css', textContent: CSS }));
    ui.dialog(`<div class="sp"><div class="sp-top">${back ? '<button id="sp-back">‹ Back</button>' : ''}<h2>${esc(title)}</h2><button data-close class="xbtn" aria-label="Close">✕</button></div>${html}</div>`, () => {
      if (back) $('sp-back').onclick = back;
      bind();
    });
  };
  const say = (text, bad) => { const el = $('sp-say'); if (el) { el.textContent = text; el.classList.toggle('bad', !!bad); } };
  /** Runs one call with its button off, and says how it went. */
  const attempt = async (button, call, done) => {
    button.disabled = true;
    say('');
    try {
      const reply = await call();
      if (button.isConnected) button.disabled = false;
      done(reply);
    } catch (e) {
      button.disabled = false;
      say(e.message, true);
    }
  };
  /** A second look before anything that is hard to take back. */
  const ask = (question, yes, run) => {
    const el = $('sp-ask');
    el.innerHTML = `<div class="sp-ask" role="alertdialog" aria-label="${esc(question)}"><p>${esc(question)}</p><div class="sp-grid"><button id="sp-no">Cancel</button><button id="sp-yes" class="sp-bad">${esc(yes)}</button></div></div>`;
    $('sp-no').onclick = () => { el.innerHTML = ''; };
    $('sp-yes').onclick = () => { const b = $('sp-yes'); run(b); };
    el.scrollIntoView({ block: 'nearest' });
  };

  const personRow = (p) => {
    const bits = [p.online ? [p.level ? `Level ${p.level}` : '', p.where].filter(Boolean).join(' · ') || 'Online' : p.lastSeen ? `Last seen ${day(p.lastSeen)}` : 'Offline', p.bannedUntil ? 'banned' : ''].filter(Boolean).join(' · ');
    return `<button class="sp-row" data-person="${p.accountId}"><span>${esc(p.name)}${p.accountId === ui.me().id ? ' (you)' : ''}<small>${ROLE[p.role] ? ROLE[p.role] + ' · ' : ''}${esc(bits)}</small></span><b aria-hidden="true">›</b></button>`;
  };

  function home() {
    if (!staff()) return;
    const n = ui.reports();
    show(owner() ? 'Admin panel' : 'Staff panel', `
      <div class="sp-grid"><button id="adm-reports" class="sel sp-wide">${n ? `Reports (${n} open)` : 'Reports'}</button></div>
      <h3 class="admsec">Announce</h3>
      <div class="sp-line"><input id="sp-ann" maxlength="200" placeholder="Message to every player" aria-label="Announcement"><button id="sp-annb">Send</button></div>
      <div id="sp-ask"></div><div class="sp-say" id="sp-say" role="status"></div>
      <h3 class="admsec">Players</h3>
      <div class="sp-line"><input id="sp-find" placeholder="Find anyone by name" aria-label="Find a player by name" enterkeyhint="search"><button id="sp-findb">Find</button></div>
      <div id="sp-people" class="sp-list"><p class="muted">Loading…</p></div>
      <p class="muted"><a href="/admin" target="_blank" rel="noopener">Open the full admin page</a> for ${owner() ? 'the chat log, forum, world events and how the game is doing' : 'the chat log and forum'}.</p>`, null, () => {
      $('adm-reports').onclick = () => openStaffReports({ dialog: ui.dialog, api: ui.api, myName: () => ui.me().name, changed: ui.changed, back: home, viewPost: ui.viewPost });
      $('sp-annb').onclick = () => {
        const text = $('sp-ann').value.trim();
        if (!text) return say('Type the message first.', true);
        ask(`Send to every player: “${text}”`, 'Announce', (b) => attempt(b, () => ui.api('POST', '/admin/announce', { text }), (r) => {
          $('sp-ask').innerHTML = '';
          $('sp-ann').value = '';
          say(`Announced to ${r.heard} player${r.heard === 1 ? '' : 's'}.`);
        }));
      };
      const list = $('sp-people');
      let asked = 0;
      const load = async () => {
        const q = $('sp-find').value.trim(), mine = ++asked;
        try {
          const r = await ui.api('GET', '/admin/players' + (q ? `?q=${encodeURIComponent(q)}` : ''));
          if (mine !== asked || !list.isConnected) return;
          const rows = q ? r.found : r.online;
          list.innerHTML = `<p class="muted">${q ? `${rows.length} found` : `${rows.length} online now`}</p>` + rows.map(personRow).join('');
        } catch (e) {
          if (list.isConnected) list.innerHTML = `<p class="sp-say bad">${esc(e.message)}</p>`;
        }
      };
      list.onclick = (e) => { const b = e.target.closest('[data-person]'); if (b) person(+b.dataset.person); };
      $('sp-findb').onclick = load;
      $('sp-find').onkeydown = (e) => { if (e.key === 'Enter') load(); };
      $('sp-find').oninput = () => { if (!$('sp-find').value) load(); };
      load();
    });
  }

  async function person(id, opts = {}) {
    if (!staff()) return;
    let p;
    show('Player', '<p class="muted" id="sp-say" role="status">Loading…</p>', home, () => {});
    const waiting = $('sp-say');
    try { p = await ui.api('GET', `/admin/players/${id}`); } catch (e) { return say(e.message, true); }
    if (!waiting.isConnected) return; // they have moved on
    const self = id === ui.me().id;
    const state = [p.online ? 'Online now' : 'Offline', `level ${p.level}`, p.where, ROLE[p.role], p.mutedUntil ? `muted until ${until(p.mutedUntil)}` : '', p.bannedUntil ? `banned until ${until(p.bannedUntil)}` : '', p.reports ? `${p.reports} report${p.reports === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    const btn = (act, label, cls = '') => `<button data-act="${act}" class="${cls}">${label}</button>`;
    const goes = [!self && p.online ? btn('go', 'Go to them') : '', p.canAct && p.online ? btn('bring', 'Bring to me') : '', p.canAct ? btn('home', 'Send home') : ''].join('');
    show(p.name, `<p class="muted">${esc(state)}</p>
      <div id="sp-ask"></div><div class="sp-say" id="sp-say" role="status">${esc(opts.said || '')}</div>
      ${p.canAct ? `<h3 class="admsec">Talk</h3>
      <div class="sp-line"><input id="sp-warn" maxlength="200" placeholder="Warning to ${esc(p.name)}" aria-label="Warning message"><button data-act="warn">Warn</button></div>
      <div class="sp-grid">${p.mutedUntil ? btn('unmute', 'Unmute') : ''}${btn('mute', p.mutedUntil ? 'Change mute…' : 'Mute…')}</div>` : ''}
      ${goes ? `<h3 class="admsec">Move</h3><div class="sp-grid">${goes}</div>` : ''}
      ${p.canAct ? `<h3 class="admsec">Remove</h3>
      <div class="sp-grid">${p.online ? btn('kick', 'Kick') : ''}${p.bannedUntil ? btn('unban', 'Unban') : btn('ban', 'Ban…', 'sp-bad')}</div>` : self ? '' : '<p class="muted">You can only moderate someone ranked below you.</p>'}
      ${owner() ? `<details id="sp-owner"${opts.tools ? ' open' : ''}><summary>OWNER TOOLS</summary>
        <div id="sp-picked" class="sp-list"></div>
        <input id="sp-item" placeholder="Search for an item to give" aria-label="Search items">
        <div id="sp-items" class="sp-list"></div>
        <div class="sp-grid"><button id="sp-give" class="sel sp-wide">Give selected items</button></div>
        <div class="sp-line"><select id="sp-skill" aria-label="Skill">${ui.skills.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select><input id="sp-lvl" type="number" min="1" max="99" value="1" aria-label="Level" style="width:76px;flex:none"><button id="sp-setlvl">Set level</button></div>
      </details>` : ''}
      ${p.history.length ? `<h3 class="admsec">History</h3>${p.history.slice(0, 5).map((h) => `<p class="sp-hist"><span class="muted">${day(h.at)}, ${esc(h.by)}:</span> ${esc(h.text)}</p>`).join('')}` : ''}`, home, () => bindPerson(p, id));
  }

  function bindPerson(p, id) {
    const again = (said, tools) => person(id, { said, tools });
    const post = (button, path, body, said) => attempt(button, () => ui.api('POST', path, { accountId: id, ...body }), (r) => again(typeof said === 'function' ? said(r) : said));
    /** Offers how long, then asks once more. */
    const lengths = (title, choices, run) => {
      $('sp-ask').innerHTML = `<div class="sp-ask"><p>${esc(title)}</p><div class="sp-grid">${choices.map(([label, h]) => `<button data-hours="${h}">${label}</button>`).join('')}<button data-hours="0">Cancel</button></div></div>`;
      $('sp-ask').querySelectorAll('[data-hours]').forEach((b) => { b.onclick = () => (+b.dataset.hours ? run(+b.dataset.hours, choices.find((c) => c[1] === +b.dataset.hours)[0]) : ($('sp-ask').innerHTML = '')); });
      $('sp-ask').scrollIntoView({ block: 'nearest' });
    };
    const acts = {
      warn: (b) => {
        const text = $('sp-warn').value.trim();
        if (!text) return say('Type the warning first.', true);
        post(b, '/admin/warn', { text }, (r) => (r.seen ? 'Warning sent.' : 'They will see it when they next log in.'));
      },
      mute: () => lengths(`Mute ${p.name} for how long?`, MUTES, (hours, label) => ask(`Mute ${p.name} for ${label}?`, 'Mute', (b) => post(b, '/admin/mute', { hours }, `Muted for ${label}.`))),
      unmute: (b) => post(b, '/admin/mute', { hours: 0 }, 'They can chat again.'),
      go: (b) => attempt(b, () => ui.api('POST', '/admin/move', { accountId: id, to: 'them' }), ui.close),
      bring: (b) => post(b, '/admin/move', { to: 'me' }, 'Brought to you.'),
      home: () => ask(`Send ${p.name} back to the village?`, 'Send home', (b) => post(b, '/admin/move', { to: 'home' }, 'Sent home.')),
      kick: () => ask(`Kick ${p.name} out of the game? They can log straight back in.`, 'Kick', (b) => post(b, '/admin/kick', {}, 'Kicked.')),
      ban: () => lengths(`Ban ${p.name} for how long?`, BANS, (hours, label) => ask(`Ban ${p.name} for ${label}? They are logged out at once.`, `Ban ${label}`, (b) => post(b, '/admin/ban', { hours, reason: 'Banned from the game panel' }, `Banned for ${label}.`))),
      unban: () => ask(`Unban ${p.name}?`, 'Unban', (b) => post(b, '/admin/unban', {}, 'Unbanned.')),
    };
    document.querySelectorAll('#box .sp [data-act]').forEach((b) => { b.onclick = () => acts[b.dataset.act](b); });
    if (owner()) bindOwner(p, id, again);
  }

  function bindOwner(p, id, again) {
    const items = ui.items(), byKey = new Map(items.map((i) => [i.key, i]));
    const drawPicked = () => {
      $('sp-picked').innerHTML = picked.map((s) => `<div class="sp-line"><span style="flex:1;min-width:0;align-self:center">${esc(byKey.get(s.key).name)}</span><input type="number" min="1" max="1000000" value="${s.qty}" data-qty="${s.key}" aria-label="Amount" style="width:90px;flex:none"><button data-del="${s.key}">Remove</button></div>`).join('');
      $('sp-picked').querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { picked = picked.filter((s) => s.key !== b.dataset.del); drawPicked(); }; });
      $('sp-picked').querySelectorAll('[data-qty]').forEach((i) => { i.onchange = () => { const s = picked.find((x) => x.key === i.dataset.qty); s.qty = Math.max(1, Math.min(1_000_000, Math.floor(+i.value) || 1)); i.value = s.qty; }; });
    };
    $('sp-item').oninput = () => {
      const q = $('sp-item').value.trim().toLowerCase(), list = $('sp-items');
      const found = q ? items.filter((i) => i.name.toLowerCase().includes(q) || i.key.includes(q)).sort((a, b) => a.name.localeCompare(b.name)) : [];
      list.innerHTML = found.slice(0, 30).map((i) => `<button class="sp-row" data-add="${i.key}"><img src="${i.icon()}" alt="" width="28" height="28"><span>${esc(i.name)}</span><b aria-hidden="true">+</b></button>`).join('')
        + (found.length > 30 ? `<p class="muted">${found.length - 30} more. Keep typing.</p>` : q && !found.length ? '<p class="muted">No items match.</p>' : '');
      list.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { if (!picked.some((s) => s.key === b.dataset.add)) picked.push({ key: b.dataset.add, qty: 1 }); $('sp-item').value = ''; list.innerHTML = ''; drawPicked(); }; });
    };
    $('sp-give').onclick = () => {
      if (!picked.length) return say('Search for an item and add it first.', true);
      ask(`Give ${p.name}: ${picked.map((s) => `${s.qty} × ${byKey.get(s.key).name}`).join(', ')}?`, 'Give', (b) => attempt(b, async () => {
        // one at a time, dropping each as it lands, so a refusal half way does not give the first ones twice
        while (picked.length) {
          const s = picked[0];
          await ui.api('POST', '/admin/give', { accountId: id, item: s.key, qty: s.qty });
          picked.shift();
          drawPicked();
        }
      }, () => again('Given.', true)));
    };
    $('sp-setlvl').onclick = () => {
      const skill = $('sp-skill').value, level = Math.max(1, Math.min(99, Math.floor(+$('sp-lvl').value) || 1)), name = $('sp-skill').selectedOptions[0].text;
      ask(`Set ${p.name}'s ${name} to ${level}?`, 'Set level', (b) => attempt(b, () => ui.api('POST', '/admin/level', { accountId: id, skill, level }), (r) => again(`${name} is now ${r.level}.`, true)));
    };
    drawPicked();
  }

  return { open: home, give: () => { picked = []; return person(ui.me().id, { tools: true }); } };
}
