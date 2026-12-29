// Wardenry: the contract you carry, the Warden Masters and the Bounty Ledger. The server decides every
// part of it; this draws what it says and asks for things. game.js hands in the few things only it knows.
import { BLOCK_COST, MASTERS, SATCHEL_SIZE, SIGNATURE, SKIP_COST, masterOf, streakMultiplier, targetOf } from '@hollowmere/game-data';
import { RENOWN_AT, blockSlots } from '@hollowmere/shared';
import { TONE, needRow } from './needs.js';
import './wardenry.css';

const SIZE = 192;
const BLOCK_SLOT_RENOWN = [RENOWN_AT.hearth, RENOWN_AT.seasoned, RENOWN_AT.seasoned];
/** Drawings for the signature gear that is carried rather than worn. */
const draw = (d) => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
const GLYPH = {
  ledger: draw('<path d="M7 5h17v22H7zM11 5v22"/><path d="M15 11h6M15 15h6M15 19h4"/>'),
  hook: draw('<path d="M20 4v15a7 7 0 0 1-14 1l4 2"/><path d="M20 4h4M24 20l4 3-4 4-4-4z"/>'),
  satchel: draw('<path d="M6 13h20v13H6zM11 13V9a5 5 0 0 1 10 0v4"/><path d="M6 18h20M16 16v5"/>'),
  bell: draw('<path d="M8 23c2-2 2-5 2-9a6 6 0 0 1 12 0c0 4 0 7 2 9z"/><path d="M16 8V5M14 27a2 2 0 0 0 4 0"/>'),
};
const PIECE = { visor: 'wardens_visor', mantle: 'trophy_mantle' };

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
  /** What answers the target's weakness: a staff with that orb, wherever it is. */
  function bring(weak) {
    if (!weak || !host.needs) return '';
    const keys = GD.items.filter((i) => i.equip?.weaponType === 'staff' && i.equip.element === weak).map((i) => i.key);
    if (!keys.length) return '';
    const r = host.needs.state(keys, 1), at = r.state === 'have' ? null : host.needs.spot(r, keys, 1);
    const note = r.state === 'have' ? 'carried' : r.state === 'bank' ? 'in your bank' : r.state === 'craft' ? 'can be made' : 'optional';
    const hint = r.state === 'none' ? `Put a ${weak} orb in a staff at an arcane altar` : at?.hint ?? '';
    return `<h4 class="wd-h">Bring</h4><ul class="dd-ticks">${needRow(TONE[r.state], `A ${weak} staff`, { note, hint, go: at?.at ? 0 : null })}</ul>`;
  }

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
      ${bring(weak)}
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
    return `<h4 class="wd-h">Warden Masters</h4><ul class="wd-masters">${MASTERS.map((m) => `<li class="${refused.has(m.id) ? 'wd-no' : ''}"><b>${esc(m.name)}</b><small>${esc(m.home)}${m.combat ? ` · Combat ${m.combat}` : ''}${m.renown ? ` · ${m.renown} Renown` : ''}</small><span class="wd-acts">${host.wearing('trophy_mantle') ? `<button data-wd="travel" data-master="${m.id}">Travel</button>` : ''}<button data-wd="where" data-master="${m.id}">Pin</button></span></li>`).join('')}</ul>`;
  }

  /** The six pieces a warden earns. Buying and claiming are done standing before a master. */
  function gear() {
    const cards = SIGNATURE.map((g) => {
      const have = g.id === 'mantle' ? host.has('trophy_mantle') : mine.perks.includes(g.id);
      const foot = have ? '<em class="wd-have">Yours</em>'
        : g.cost ? (visiting ? `<button data-wd="buy" data-key="${g.id}"${mine.marks < g.cost ? ' disabled' : ''}>${g.cost} marks</button>` : `<em>${g.cost} marks · from a master</em>`)
          : g.id === 'mantle' && visiting && host.level('wardenry') >= 99 ? '<button data-wd="claim">Claim</button>' : `<em>${esc(g.how)}</em>`;
      const art = PIECE[g.id] ? `<img src="${host.icon(PIECE[g.id])}" alt="">` : GLYPH[g.id];
      return `<div class="wd-piece${have ? ' wd-own' : ''}"><i>${art}</i><b>${esc(g.name)}</b><small>${esc(g.what)}</small>${foot}</div>`;
    });
    return `<h4 class="wd-h">Signature items &amp; unlocks</h4><div class="wd-gear">${cards.join('')}</div>`;
  }

  function satchel() {
    if (!mine.perks.includes('satchel')) return '';
    const held = mine.satchel.reduce((a, [, n]) => a + n, 0);
    return `<h4 class="wd-h">Vial satchel · ${held}/${SATCHEL_SIZE}</h4><ul class="wd-masters">${mine.satchel.map(([k, n]) => `<li><b>${esc(host.itemName(k))} ×${n}</b><span class="wd-acts"><button data-wd="coat" data-key="${k}">Coat</button><button data-wd="unstow" data-key="${k}">Take</button></span></li>`).join('')}</ul><button data-wd="stow">Put my vials away</button>`;
  }

  /** The Bounty Ledger, as a page of the journal. */
  function html() {
    if (!host.online()) return '<p class="muted">Warden contracts are given out when you are playing online.</p>';
    if (!mine) return '<p class="muted">The ledger is still being fetched.</p>';
    return `<div class="wd">${purse()}${contractCard()}${blocks()}${satchel()}${gear()}${mastersList()}</div>`;
  }

  function bind(el) {
    el.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => {
        const weak = weakness(mine.contract?.key);
        const keys = GD.items.filter((i) => i.equip?.weaponType === 'staff' && i.equip.element === weak).map((i) => i.key);
        if (visiting) host.close();
        host.follow({ keys, qty: 1 });
      };
    });
    el.querySelectorAll('[data-wd]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.wd;
        if (act === 'pin') { if (visiting) host.close(); return pin(true); }
        if (act === 'where') {
          const m = masterOf(b.dataset.master), at = host.locate({ npc: 'warden', home: m.home });
          return at ? host.pin({ x: at[0], y: at[1], label: m.name, warden: true }, true) : host.msg('That place is not on your map.', 'bad');
        }
        if (act === 'take') return host.send('take', visiting);
        if (act === 'travel') { if (visiting) host.close(); return host.send('travel', b.dataset.master); }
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
    host.dialog(`<h2>${esc(m.name)}</h2><p class="wd-greet">“${esc(m.greet)}”</p><div class="wd">${purse()}${offer}${mine.contract ? contractCard() : ''}${blocks()}${satchel()}${gear()}</div>`, (el) => bind(el), id);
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
