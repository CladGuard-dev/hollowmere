/*
 * The Kinship Ledger (friends), the Ward List and Missives (private messages). Draws and asks; the server
 * decides. Streamer mode (Settings) keeps names, realm and message text off the screen and leaves a count.
 */
import './social.css';

const FRESH_MS = 30_000, POLL_MS = 5_000;
/* marks the two places where a friend is in danger */
const SKULL = '<svg class="kskull" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12 2C6.500 2 3 5.700 3 10.500c0 2.800 1.300 4.700 3 5.800V20c0 1 .8 2 2 2h1v-3h2v3h2v-3h2v3h1c1.200 0 2-1 2-2v-3.700c1.700-1.100 3-3 3-5.800C21 5.700 17.500 2 12 2zM8.300 9a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zm7.400 0a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zM12 13.800l-1.400 2.700h2.800z"/></svg>';
const PRIVACY = [['ON', 'On', 'Open', 'Anyone who adds you can see when you are online.'], ['KIN_ONLY', 'Kin only', 'Friends', 'Only those you have added can see you.'], ['VEILED', 'Veiled', 'Invisible', 'You appear offline and no Missives reach you.']];

const ago = (ms) => { const m = Math.floor((Date.now() - ms) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };

/**
 * @param h  {net, view, chat, input, log, esc, msg, streamer(), myId(), sheet(person, choices), report(name, id),
 *            hold(el), openChat()}
 */
export function createSocialUI(h) {
  const { net, esc } = h;
  const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  let state = null, ward = [], added = [], realm = '';
  const talks = new Map(); // partner id -> {name, lines}
  const unread = new Map();
  let last = null, to = null; // who last wrote to you; who the chat box is writing to
  let tab = 'kin', picked = null, reading = null, poll = 0;

  const me = () => String(h.myId());
  const partner = (m) => (m.senderAccountId === me() ? [+m.recipientAccountId, m.recipientDisplayName] : [+m.senderAccountId, m.senderDisplayName]);
  const warded = (id) => ward.some(([w]) => w === id);
  const onLedger = (id) => !!state?.friends.some((f) => +f.targetAccountId === id);
  const isMutual = (id) => !!state?.friends.some((f) => +f.targetAccountId === id && f.isMutual);
  const hidden = () => h.streamer();
  /** A name as it may be shown: streamer mode keeps them off the screen. */
  const shown = (name) => (hidden() ? 'Hidden' : name);
  const send = (a, o = {}) => net.social(a, o);

  /* ----- the chat: a button in its bar, the privacy selector under it, and who is being written to ----- */
  const button = make('button', { type: 'button', id: 'kinbtn', hidden: true, textContent: 'Kin' });
  button.setAttribute('aria-label', 'Kinship Ledger');
  h.chat.querySelector('[data-f=min]').before(button);
  h.chat.querySelector('[data-f=min]').style.marginLeft = '0';
  button.style.marginLeft = 'auto';
  const chip = make('div', { id: 'mischip', hidden: true });
  h.input.before(chip);
  const foot = make('div', { id: 'kinfoot', hidden: true });
  h.chat.append(foot);
  const over = make('div', { id: 'missives' });
  over.setAttribute('aria-live', 'polite');
  h.view.append(over);
  const root = make('div', { id: 'kin' });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Kinship Ledger');
  document.body.append(root);
  // keys pressed in here are not the game's
  root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  root.addEventListener('click', (e) => { if (e.target === root) close(); });

  const count = () => [...unread.values()].reduce((a, b) => a + b, 0);
  function badge() {
    const n = count();
    if (n) button.dataset.n = n > 99 ? '99+' : n;
    else delete button.dataset.n;
    button.setAttribute('aria-label', n ? `Kinship Ledger, ${n} unread Missive${n === 1 ? '' : 's'}` : 'Kinship Ledger');
  }
  function read(id) {
    if (!unread.delete(id)) return;
    send('read', { id });
    badge();
  }

  const selector = (long) => `<div class="kp" role="group" aria-label="Who can see you and write to you">${PRIVACY.map(([k, label, word]) =>
    `<button type="button" data-privacy="${k}" aria-pressed="${state?.privacyMode === k}"><b>${label}</b>${long ? `<small>${word}</small>` : ''}</button>`).join('')}</div>`;
  function bindSelector(el) {
    el.querySelectorAll('[data-privacy]').forEach((b) => { b.onclick = () => send('set', { privacy: b.dataset.privacy }); });
  }
  function drawFoot() {
    foot.innerHTML = `${selector(false)}<button type="button" class="ksplit" aria-pressed="${!!state?.splitChatEnabled}" title="Show Missives above the chat">Split</button>`;
    bindSelector(foot);
    foot.querySelector('.ksplit').onclick = () => send('set', { splitChat: !state.splitChatEnabled });
  }

  /* ----- writing ----- */
  function compose(id, name) {
    if (warded(id)) return h.msg(`${shown(name)} is on your Ward List.`, 'bad');
    to = { id, name };
    close();
    h.openChat();
    chip.hidden = false;
    chip.innerHTML = `<span>Missive to <b>${esc(shown(name))}</b></span><button type="button" aria-label="Stop writing Missives">✕</button>`;
    chip.querySelector('button').onclick = () => { stop(); h.input.focus(); };
    h.input.placeholder = 'Write a Missive';
    h.input.focus();
    if (id !== undefined) read(id);
  }
  /** One typed line to whoever is being written to: by id, or by name from a chat line. */
  const write = (who, text) => send('send', { ...(who.id === undefined ? { name: who.name } : { id: who.id }), text: text.slice(0, 120) });
  function stop() {
    to = null;
    chip.hidden = true;
    h.input.placeholder = 'Say something (start with /g for world chat)';
  }
  const reply = () => { if (last) compose(last.id, last.name); };
  /** Takes what was typed in the chat box, if it was meant for one person. */
  function typed(text) {
    const r = /^\/r\s+(.+)$/i.exec(text);
    if (r && last) { write(last, r[1]); return true; }
    if (!to || text.startsWith('/')) return false;
    write(to, text);
    return true;
  }
  h.input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && to) { e.stopPropagation(); stop(); } });
  // Tab replies to the last one to write. R does too while their Missive is unread, and is Ride otherwise.
  addEventListener('keydown', (e) => {
    if (!state || !last || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
    if (e.target !== document.body && e.target.tagName !== 'CANVAS') return;
    if (document.querySelector('#dlg.open, #kin.open, #forum.open, #rpt')) return;
    if (e.key === 'Tab' || (e.key.toLowerCase() === 'r' && unread.has(last.id))) {
      e.preventDefault();
      e.stopPropagation();
      reply();
    }
  }, true);

  /* ----- one person's choices, on a hold or a right click ----- */
  const person = (id, name) => h.sheet({ n: shown(name) }, [
    ['Reply', () => compose(id, name)],
    ...(onLedger(id) ? [] : [['Add to Kinship Ledger', () => send('add', { id })]]),
    [warded(id) ? 'Take off Ward List' : 'Add to Ward List', () => send(warded(id) ? 'unward' : 'ward', { id })],
    ['Report', () => h.report(name, id)],
    ['Cancel', () => {}]]);

  /* ----- the split chat above the chat box ----- */
  function place() {
    const v = h.view.getBoundingClientRect(), c = h.chat.getBoundingClientRect();
    over.style.bottom = `${Math.max(8, v.bottom - c.top + 4)}px`;
  }
  new ResizeObserver(() => place()).observe(h.chat);
  const line = (m) => {
    const [id, name] = partner(m), mine = m.senderAccountId === me();
    const b = make('button', { type: 'button', className: 'ml' });
    b.innerHTML = `<span><b>[${mine ? 'To' : 'From'} ${esc(name)}]:</b> ${esc(m.body)}</span>`;
    b.onclick = () => compose(id, name);
    b.oncontextmenu = () => person(id, name);
    h.hold(b);
    return b;
  };
  /* A desktop floats the last three above the chat. A phone has no room there without covering health and the
     quick buttons, so the newest sits inside the chat box, in place of log lines, with a count of the rest. */
  const small = matchMedia('(max-width:820px),(max-height:520px)');
  function drawOver() {
    const phone = small.matches;
    if (phone && over.parentNode !== h.chat) h.chat.querySelector('#chatlog').before(over);
    else if (!phone && over.parentNode !== h.view) h.view.append(over);
    over.replaceChildren();
    const t = Date.now();
    const fresh = !state?.splitChatEnabled || hidden() ? [] : [...talks.values()].flatMap((x) => x.lines).filter((m) => t - m.sentAtMs < FRESH_MS && !warded(partner(m)[0]))
      .sort((a, b) => a.sentAtMs - b.sentAtMs);
    over.append(...fresh.slice(phone ? -1 : -3).map(line));
    if (phone && fresh.length > 1) over.append(make('small', { textContent: `+${fresh.length - 1}` }));
    h.chat.classList.toggle('hasmis', phone && fresh.length > 0);
    if (!phone) place();
  }
  small.addEventListener('change', () => drawOver());
  setInterval(() => { if (over.firstChild) drawOver(); }, 5_000);

  function keep(m) {
    const [id, name] = partner(m);
    const talk = talks.get(id) ?? talks.set(id, { name, lines: [] }).get(id);
    talk.lines.push(m);
    if (talk.lines.length > 50) talk.lines.shift();
    return [id, name];
  }
  function arrived(m) {
    const [id, name] = keep(m);
    if (m.senderAccountId !== me()) {
      last = { id, name };
      if (reading === id && root.classList.contains('open')) send('read', { id });
      else if (to?.id !== id && to?.name.toLowerCase() !== name.toLowerCase()) { unread.set(id, (unread.get(id) ?? 0) + 1); badge(); }
    } else read(id);
    // without the split window they sit in the chat itself, unless the screen is being shown to others
    if (state && !state.splitChatEnabled && !hidden()) h.msg(`[${m.senderAccountId === me() ? 'To' : 'From'} ${name}]: ${m.body}`, 'mis', m.senderAccountId === me() ? '' : name);
    drawOver();
    if (root.classList.contains('open') && tab === 'talk') draw();
  }

  /* ----- the ledger ----- */
  const statusWord = (f) => (f.zone === 'deepwild' ? 'In Deepwild' : f.zone === 'crucible' ? 'In Crucible' : { ONLINE: 'Online', AWAY: 'Away', OFFLINE: 'Offline' }[f.status]);
  const where = (f) => (f.status === 'OFFLINE' ? (f.lastSeenAtMs ? `Last seen ${ago(f.lastSeenAtMs)}` : '') : hidden() ? '' : `${f.realmLabel} • ${f.activityLabel}`);
  const rank = { ONLINE: 0, AWAY: 1, OFFLINE: 2 };
  const friends = () => [...(state?.friends ?? [])].sort((a, b) => rank[a.status] - rank[b.status] || a.displayName.localeCompare(b.displayName));

  function body() {
    if (tab === 'kin') {
      const list = friends();
      const asking = added.map(([id, name], i) => `<div class="kr asks"><b class="kn">${esc(hidden() ? `Player ${i + 1}` : name)}</b><span class="kt"><button type="button" data-addback="${id}">Add back</button><button type="button" class="red" data-addward="${id}">Ward</button></span><span class="kw">Added you. Add them back to send Missives.</span></div>`).join('');
      return `<div class="klist">${asking}${list.map((f, i) => `<button type="button" class="kr ${f.status.toLowerCase()} ${f.zone ?? ''}" data-kin="${f.targetAccountId}" aria-pressed="${picked === +f.targetAccountId}">
          <i class="kdot"></i><b class="kn">${esc(hidden() ? `Kin ${i + 1}` : f.displayName)}</b><span class="kt">${f.zone ? SKULL : ''}<em class="kb">${statusWord(f)}</em></span>
          <span class="kw">${esc(where(f))}${where(f) ? ' • ' : ''}${f.isMutual ? 'Mutual kin' : 'Not added you back'}</span></button>`).join('') || (asking ? '' : '<p class="knone">Nobody is written here yet. Add a friend by their character name. Missives pass once you have both added each other.</p>')}</div>
        <form class="kadd"><input maxlength="20" placeholder="Character name" aria-label="Character name" autocomplete="off"><button type="submit">+ Add friend</button></form>
        <div class="ka"><button type="button" data-do="whisper"${picked && isMutual(picked) ? '' : ' disabled'}>Whisper</button><button type="button" data-do="remove" class="red"${picked && onLedger(picked) ? '' : ' disabled'}>Remove</button><button type="button" data-do="more"${picked && onLedger(picked) ? '' : ' disabled'}>More…</button></div>
        <p class="kcap">Ledger capacity: ${list.length} / 200</p>`;
    }
    if (tab === 'talk') {
      if (hidden()) return `<p class="knone">Missives are hidden while streamer mode is on.${count() ? ` ${count()} unread.` : ''}</p>`;
      if (reading !== null && talks.has(reading)) {
        const t = talks.get(reading);
        return `<div class="khead"><button type="button" data-do="back">‹ All</button><b>${esc(t.name)}</b><button type="button" data-do="more">More…</button></div>
          <div class="klist kmsgs"></div><div class="ka"><button type="button" data-do="whisper">Reply</button></div>`;
      }
      const list = [...talks].sort((a, b) => b[1].lines.at(-1).sentAtMs - a[1].lines.at(-1).sentAtMs);
      return `<div class="klist">${list.map(([id, t]) => { const m = t.lines.at(-1); return `<button type="button" class="kr talk" data-talk="${id}"><b class="kn">${esc(t.name)}</b>${unread.has(id) ? `<em class="kb new">${unread.get(id)} new</em>` : `<em class="kb">${ago(m.sentAtMs)}</em>`}<span class="kw">${m.senderAccountId === me() ? 'You: ' : ''}${esc(m.body)}</span></button>`; }).join('') || '<p class="knone">No Missives yet. They are kept only while you play, the last 50 with each person.</p>'}</div>`;
    }
    return `<div class="klist">${ward.map(([id, name], i) => `<div class="kr"><b class="kn">${esc(hidden() ? `Warded ${i + 1}` : name)}</b><button type="button" data-unward="${id}">Take off</button></div>`).join('') || '<p class="knone">Nobody is warded.</p>'}</div>
      <form class="kadd"><input maxlength="20" placeholder="Character name" aria-label="Character name" autocomplete="off"><button type="submit" class="red">Ward</button></form>
      <p class="kcap">${ward.length} / 100. Their chat, Missives and offers never reach you.</p>`;
  }

  function draw() {
    if (!state || !root.classList.contains('open')) return;
    const typing = root.querySelector('.kadd input'), value = typing?.value ?? '', focused = document.activeElement === typing, scroll = root.querySelector('.klist')?.scrollTop ?? 0;
    const tabs = [['kin', `Kin ${state.friends.length}`], ['talk', `Missives${count() ? ` (${count()})` : ''}`], ['ward', `Ward list ${ward.length}`]];
    root.innerHTML = `<div class="kbox"><div class="ktop"><h2>Kinship Ledger</h2><button type="button" data-do="close" aria-label="Close">✕</button></div>
      <div class="ktabs" role="tablist">${tabs.map(([k, label]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${label}</button>`).join('')}</div>
      ${body()}
      <div class="kfoot">${selector(true)}<p>${PRIVACY.find(([k]) => k === state.privacyMode)[3]}</p>
        <label><input type="checkbox" data-set="splitChat"${state.splitChatEnabled ? ' checked' : ''}> Split chat: Missives in their own window</label>
        <label><input type="checkbox" data-set="shareLocation"${state.shareExactLocationWithKin ? ' checked' : ''}> Let my kin see my Deepwild depth</label></div></div>`;
    const q = (s) => root.querySelectorAll(s);
    q('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; reading = null; draw(); }; });
    q('[data-kin]').forEach((b) => { b.onclick = () => { picked = +b.dataset.kin; draw(); }; });
    q('[data-talk]').forEach((b) => { b.onclick = () => { reading = +b.dataset.talk; read(reading); draw(); }; });
    q('[data-addback]').forEach((b) => { b.onclick = () => send('add', { id: +b.dataset.addback }); });
    q('[data-addward]').forEach((b) => { b.onclick = () => send('ward', { id: +b.dataset.addward }); });
    q('[data-unward]').forEach((b) => { b.onclick = () => send('unward', { id: +b.dataset.unward }); });
    q('[data-set]').forEach((c) => { c.onchange = () => send('set', { [c.dataset.set]: c.checked }); });
    bindSelector(root);
    const id = tab === 'talk' ? reading : picked;
    const name = () => talks.get(id)?.name ?? state.friends.find((f) => +f.targetAccountId === id)?.displayName ?? '';
    q('[data-do]').forEach((b) => { b.onclick = () => ({ close, back: () => { reading = null; draw(); }, whisper: () => compose(id, name()), remove: () => { send('remove', { id }); picked = null; }, more: () => { const n = name(); close(); person(id, n); } })[b.dataset.do](); });
    const msgs = root.querySelector('.kmsgs');
    if (msgs) { msgs.append(...talks.get(reading).lines.map(line)); msgs.scrollTop = msgs.scrollHeight; }
    else if (root.querySelector('.klist')) root.querySelector('.klist').scrollTop = scroll;
    const form = root.querySelector('.kadd');
    if (form) {
      const input = form.querySelector('input');
      input.value = value;
      if (focused) input.focus();
      form.onsubmit = (e) => { e.preventDefault(); const n = input.value.trim(); if (!n) return; send(tab === 'ward' ? 'ward' : 'add', { name: n }); input.value = ''; };
    }
  }

  function open() {
    if (!state) return;
    root.classList.add('open');
    if (count()) tab = 'talk';
    draw();
    send('open');
    clearInterval(poll);
    poll = setInterval(() => send('open'), POLL_MS);
    root.querySelector('[data-do=close]')?.focus();
  }
  function close() {
    root.classList.remove('open');
    clearInterval(poll);
    reading = null;
  }
  button.onclick = open;

  /* a packet from the server; true if it was ours */
  function packet(p) {
    if (p.t === 'missive') { arrived(p.m); return true; }
    if (p.t !== 'social') return false;
    const before = state && JSON.stringify([state, ward, added]);
    state = p.state;
    ward = p.ward;
    added = p.added;
    realm = p.realm;
    if (p.history) {
      talks.clear();
      unread.clear();
      last = null;
      for (const m of p.history) {
        const [id, name] = keep(m);
        if (m.senderAccountId !== me()) { last = { id, name }; if (!m.read) unread.set(id, (unread.get(id) ?? 0) + 1); }
      }
    }
    button.hidden = foot.hidden = false;
    badge();
    // not redrawn for nothing: the poll would otherwise take a press away from under a finger
    if (JSON.stringify([state, ward, added]) !== before) { drawFoot(); draw(); }
    drawOver();
    return true;
  }
  function reset() {
    state = null; ward = []; added = []; last = null; picked = null;
    talks.clear();
    unread.clear();
    stop();
    close();
    badge();
    button.hidden = foot.hidden = true;
    over.replaceChildren();
  }

  return {
    packet, reset, typed, reply, open, compose, person, warded,
    /** Streamer mode was switched: take names off, or put them back. */
    redraw() { if (to) { chip.querySelector('b').textContent = shown(to.name); } drawOver(); draw(); },
    lastName: () => (state && last ? shown(last.name) : null),
    get ready() { return !!state; },
    get realm() { return realm; },
    add: (o) => send('add', o),
    ward: (o) => send(o.id !== undefined && warded(o.id) ? 'unward' : 'ward', o),
    /** /mute and /unmute in the chat box are the Ward List when online. */
    mute(name, on) {
      if (!state) return false;
      if (on) send('ward', { name });
      else { const w = ward.find(([, n]) => n.toLowerCase() === name.toLowerCase()); if (w) send('unward', { id: w[0] }); }
      return true;
    },
  };
}
