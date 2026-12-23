// Wardenry: the contract you carry, the Warden Masters and the Bounty Ledger. The server decides every
// part of it; this draws what it says and asks for things. game.js hands in the few things only it knows.
import { BLOCK_COST, BLOCK_SLOT_RENOWN, MASTERS, SKIP_COST, blockSlots, masterOf, streakMultiplier, targetOf } from '@hollowmere/game-data';
import './wardenry.css';

const SIZE = 192;

export function makeWardenry(host) {
  const { GD, esc } = host;
  let mine = null, visiting = null, pinned = false;
  const faces = new Map();

  const npc = (key) => GD.npcs.find((n) => n.key === key);
  const weakness = (key) => npc(key)?.weakness;
  const titleOf = (c) => targetOf(c.master, c.key)?.title ?? c.key;

  /** A head-and-shoulders picture of a creature, drawn once from the model the world uses. */
  function face(kind) {
    let url = faces.get(kind);
    if (url !== undefined) return url;
    url = '';
    try { url = host.portrait(kind, SIZE); } catch (e) { console.warn('portrait not drawn:', kind, e); }
    faces.set(kind, url);
    return url;
  }

  /* ----- the pin ----- */
  function pin(show) {
    const c = mine?.contract;
    if (!c?.at) return host.msg('That ground is not on your map.', 'bad');
    pinned = true;
    host.pin({ x: c.at[0], y: c.at[1], label: titleOf(c), warden: true }, show);
  }

  function packet(p) {
    const was = mine?.contract, now = p.contract;
    mine = p;
    // A new contract pins itself; a finished or returned one takes its pin with it.
    if (now && (!was || was.key !== now.key || was.master !== now.master)) pin(false);
    else if (!now && pinned) { pinned = false; host.unpin(); }
    host.changed();
    if (p.open) talk(p.open);
    else if (visiting && host.showing(visiting)) talk(visiting);
  }

  /* ----- the panel ----- */
  function contractCard() {
    const c = mine.contract;
    if (!c) return `<div class="wd-card wd-none"><p>You carry no contract. ${mine.done ? 'A Warden Master will have another.' : 'Warden Garrick in Thistlecombe will start you off.'}</p></div>`;
    const m = masterOf(c.master), t = targetOf(c.master, c.key), weak = weakness(c.key), reward = m.marks * streakMultiplier(mine.streak + 1);
    const done = c.total - c.left;
    return `<div class="wd-card">
      <h4>Active contract</h4>
      <div class="wd-top"><img class="wd-face" src="${face(c.key)}" alt="">
        <div class="wd-what"><b>${esc(t.title)}</b><span class="wd-left"><em>${c.left}</em> / ${c.total} remaining</span><i class="wd-bar"><i style="width:${(done / c.total) * 100}%"></i></i></div></div>
      <dl>
        ${weak ? `<dt>Target weakness</dt><dd><span class="wd-el wd-${weak}">${weak}</span><small>${esc(t.tip)}</small></dd>` : `<dt>Note</dt><dd><small>${esc(t.tip)}</small></dd>`}
        <dt>Reward</dt><dd><b class="wd-marks">${reward} Bounty Marks</b></dd>
        <dt>Streak</dt><dd><b>${mine.streak}</b></dd>
        <dt>Assigned by</dt><dd>${esc(m.name.replace('Warden ', ''))} (${esc(m.home)})</dd>
      </dl>
      <button class="wd-go" data-wd="pin">Pin on minimap</button>
      <div class="wd-row"><button data-wd="skip"${mine.marks < SKIP_COST ? ' disabled' : ''}>Pass on · ${SKIP_COST} marks</button><button data-wd="cancel">Throw back · ends streak</button></div>
    </div>`;
  }

  function blocks() {
    const have = blockSlots(mine.renown);
    const slot = (i) => {
      const key = mine.blocked[i];
      if (key) {
        const t = MASTERS.flatMap((m) => m.targets).find((x) => x.kinds[0] === key);
        return `<button class="wd-slot wd-full" data-wd="unblock" data-key="${key}"><b>${esc(t?.title ?? key)}</b><small>Tap to lift</small></button>`;
      }
      if (i >= have) return `<div class="wd-slot wd-locked"><b aria-hidden="true">🔒</b><small>${BLOCK_SLOT_RENOWN[i]} Renown</small></div>`;
      return `<button class="wd-slot" data-wd="block"${mine.contract && mine.marks >= BLOCK_COST ? '' : ' disabled'}><b>Empty</b><small>Strike current · ${BLOCK_COST}</small></button>`;
    };
    return `<h4 class="wd-h">Block slots</h4><div class="wd-slots">${[0, 1, 2].map(slot).join('')}</div>`;
  }

  const purse = () => `<div class="wd-purse"><span><em>${mine.marks}</em> Bounty Marks</span><span><em>${mine.done}</em> contracts done</span></div>`;

  function mastersList() {
    const refused = new Map(mine.refusals);
    return `<h4 class="wd-h">Warden Masters</h4><ul class="wd-masters">${MASTERS.map((m) => `<li class="${refused.has(m.id) ? 'wd-no' : ''}"><b>${esc(m.name)}</b><small>${esc(m.home)}${m.combat ? ` · Combat ${m.combat}` : ''}${m.renown ? ` · ${m.renown} Renown` : ''}</small><button data-wd="where" data-master="${m.id}">Pin</button></li>`).join('')}</ul>`;
  }

  /** The Bounty Ledger, as a page of the journal. */
  function html() {
    if (!host.online()) return '<p class="muted">Warden contracts are given out when you are playing online.</p>';
    if (!mine) return '<p class="muted">The ledger is still being fetched.</p>';
    return `<div class="wd">${purse()}${contractCard()}${blocks()}${mastersList()}</div>`;
  }

  function bind(el) {
    el.querySelectorAll('[data-wd]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.wd;
        if (act === 'pin') { if (visiting) host.close(); return pin(true); }
        if (act === 'where') {
          const m = masterOf(b.dataset.master), at = host.locate({ npc: 'warden', home: m.home });
          return at ? host.pin({ x: at[0], y: at[1], label: m.name, warden: true }, true) : host.msg('That place is not on your map.', 'bad');
        }
        if (act === 'take') return host.send('take', visiting);
        host.send(act, undefined, b.dataset.key);
      };
    });
  }

  /* ----- standing before a master ----- */
  function talk(id) {
    const m = masterOf(id);
    if (!m || !mine) return;
    visiting = id;
    const no = mine.refusals.find(([k]) => k === id)?.[1];
    const offer = mine.contract ? '' : no ? `<p class="wd-refuse">${esc(no)}</p>` : '<button class="wd-go" data-wd="take">Take a contract</button>';
    host.dialog(`<h2>${esc(m.name)}</h2><p class="wd-greet">“${esc(m.greet)}”</p><div class="wd">${purse()}${offer}${mine.contract ? contractCard() : ''}${blocks()}</div>`, (el) => bind(el), id);
  }

  return {
    packet, html, bind, pin,
    /** Speaking to a master: ask the server, which answers with their page. */
    open(o) { host.send('open', o.master); },
    line() {
      const c = mine?.contract;
      return c ? `<div class="tk t2 tw"><small>Contract</small>${esc(titleOf(c))} <span>${c.total - c.left}/${c.total}</span><i style="width:${((c.total - c.left) / c.total) * 100}%"></i></div>` : '';
    },
    reset() { mine = null; visiting = null; pinned = false; },
    state: () => mine,
  };
}
