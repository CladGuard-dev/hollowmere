// The Wyrdmere Charter and Royal Writs: the screen John drew. It only shows what the server says and asks
// for things; every rule is the server's. Nothing here appears while the Charter is switched off.
import './charter.css';
import { EVERYONE, FREE, FREE_NOW, NO_WRITS, PATRON, PRICE } from './charter-copy.js';

const WRITS = ['royal_writ_14d', 'royal_writ_30d'];
const DAYS = { royal_writ_14d: 14, royal_writ_30d: 30 };

export function makeCharter(host) {
  const { esc, msg } = host;
  let mine = null, gifting = false, typed = '';
  const active = () => !!mine && mine.until > Date.now();
  const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const list = (lines) => `<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>`;
  const slot = (key) => host.slotOf(key);
  const send = (action, at, to) => host.send(action, at, to);

  function status() {
    if (active()) {
      const days = Math.ceil((mine.until - Date.now()) / 86_400_000);
      return `<p class="ch-state ch-on">You are a <b>Charter Patron</b> until ${date(mine.until)} (${days} day${days === 1 ? '' : 's'} left).</p>`;
    }
    return `<p class="ch-state">You are a <b>Wayfarer</b>${mine.until ? `. Your Charter ran out on ${date(mine.until)}; nothing you earned is lost` : ''}.</p>`;
  }

  function buying() {
    if (!mine.pay) return '';
    const charter = mine.subscribed
      ? '<button class="ch-buy" data-manage>Manage or cancel your monthly payment</button>'
      : `<button class="ch-buy" data-pay="charter">Take up the Charter · ${PRICE.charter} a month</button>`;
    return `${charter}<div class="ch-two"><button data-pay="writ30">Buy a 30-day Writ · ${PRICE.writ30}</button><button data-pay="writ14">Buy a 14-day Writ · ${PRICE.writ14}</button></div>
      <p class="ch-note">One Charter for each account. Cancel at any time. Under 18, ask whoever pays the bill first.</p>
      <p class="ch-test">Test payments only. No real money is taken.</p>`;
  }

  function html() {
    const held = WRITS.filter((k) => host.count(k) > 0), shards = host.count('writ_shard');
    const redeem = held.length
      ? held.map((k) => `<button class="ch-btn" data-redeem="${k}"><b>Redeem ${DAYS[k]} days</b><small>${host.count(k)} in your pack</small></button>`).join('')
      : '<button class="ch-btn" disabled><b>Redeem</b><small>14 or 30 days of the Charter</small></button>';
    const give = gifting
      ? `<form class="ch-gift" data-giftform><input id="ch-to" maxlength="20" placeholder="Their name, exactly" value="${esc(typed)}" aria-label="Who to send the Writ to" autocomplete="off">${held.map((k) => `<button type="submit" data-giftdays="${k}">Send ${DAYS[k]}-day</button>`).join('')}<button type="button" data-nogift>Back</button></form>`
      : `<button class="ch-btn" data-gift ${held.length ? '' : 'disabled'}><b>Gift</b><small>Send to a friend or clanmate</small></button>`;
    return `<div class="ch">
      <h2 class="ch-title">Wyrdmere<span>The Charter &amp; Royal Writs</span></h2>
      ${status()}
      <div class="ch-cols">
        <section class="ch-panel"><h3>Wayfarer <i>(free)</i> and Charter <i>(patron)</i></h3>
          <div class="ch-card"><h4>Wayfarer</h4>${list(FREE)}</div>
          <div class="ch-card ch-gold"><h4>Charter Patron</h4>${list(PATRON)}</div>
          ${buying()}
        </section>
        <section class="ch-panel"><h3>Royal Writs <i>(14 or 30 days)</i></h3>
          <div class="ch-writ"><img src="${host.icon('royal_writ_30d')}" alt=""><p>A sealed Writ carries Charter time. Keep it, give it, or sell it.</p></div>
          ${redeem}${give}
          <button class="ch-btn" data-exchange><b>Exchange</b><small>Sell or buy on the board for coins</small></button>
          <p class="ch-seal">A 10% wax seal on every sale is taken in coins and destroyed</p>
          <div class="ch-shards"><b>10 Writ Shards make 1 thirty-day Writ</b><small>Shards cannot be traded. You have ${shards} in your pack.</small>
            <button data-craft ${shards >= 10 ? '' : 'disabled'}>Seal a Writ</button></div>
          <div class="ch-guard"><b>Money buys no power</b>Writs never give Renown, skip deeds or get anyone past the 10 Renown trade gate.${host.renown() < 10 ? ` You have ${host.renown()} Renown.` : ''}</div>
        </section>
      </div>
      <p class="ch-foot">No lootboxes · No XP lamps · No stat boosts · Account-wide</p>
    </div>`;
  }

  function bind(box) {
    for (const b of box.querySelectorAll('[data-redeem]')) b.onclick = () => {
      // a second press, because a Writ once opened cannot be sealed again
      if (b.dataset.sure) return send('redeem', slot(b.dataset.redeem));
      b.dataset.sure = '1';
      b.querySelector('b').textContent = 'Press again to break the seal';
    };
    const gift = box.querySelector('[data-gift]');
    if (gift) gift.onclick = () => { gifting = true; draw(); host.box().querySelector('#ch-to')?.focus(); };
    const form = box.querySelector('[data-giftform]');
    if (form) {
      const to = form.querySelector('#ch-to');
      to.oninput = () => { typed = to.value; };
      box.querySelector('[data-nogift]').onclick = () => { gifting = false; draw(); };
      form.onsubmit = (e) => {
        e.preventDefault();
        const key = e.submitter?.dataset.giftdays;
        if (!key) return;
        if (!to.value.trim()) return msg('Who is it for?', 'bad');
        send('gift', slot(key), to.value.trim());
        gifting = false;
        typed = '';
      };
    }
    box.querySelector('[data-exchange]').onclick = () => msg('Take your Writ to an Exchange board in a market town. List it there, or buy one that is listed.');
    const craft = box.querySelector('[data-craft]');
    if (craft) craft.onclick = () => send('craft', slot('writ_shard'));
    for (const b of box.querySelectorAll('[data-pay],[data-manage]')) b.onclick = async () => {
      b.disabled = true;
      try {
        await host.pay(b.dataset.pay);
      } catch (e) {
        b.disabled = false;
        msg(e?.message || 'That did not go through. Nothing was taken.', 'bad');
      }
    };
  }

  /* While membership is free the whole system is on show, but nothing can be bought, redeemed or sent. */
  function freeHtml() {
    const off = (name) => `<button class="ch-btn" disabled><b>${name}</b><small>${NO_WRITS}</small></button>`;
    return `<div class="ch">
      <h2 class="ch-title">Wyrdmere<span>The Charter &amp; Royal Writs</span></h2>
      <p class="ch-state ch-on">You are a <b>Charter Patron</b>. ${FREE_NOW}</p>
      <div class="ch-cols">
        <section class="ch-panel"><h3>The Charter <i>(free)</i></h3>
          <div class="ch-card ch-gold"><h4>Everyone has</h4>${list(EVERYONE)}</div>
        </section>
        <section class="ch-panel"><h3>Royal Writs <i>(14 or 30 days)</i></h3>
          <div class="ch-writ"><img src="${host.icon('royal_writ_30d')}" alt=""><p>A sealed Writ carries Charter time. <b>${NO_WRITS}.</b></p></div>
          ${off('Redeem')}${off('Gift')}${off('Exchange')}
        </section>
      </div>
      <p class="ch-foot">No lootboxes · No XP lamps · No stat boosts · Account-wide</p>
    </div>`;
  }

  function draw() {
    if (mine.free) host.dialog(freeHtml(), () => {});
    else host.dialog(html(), bind);
  }

  return {
    /** The server's word on this account. */
    told(packet) { mine = packet; if (host.showing()) draw(); },
    /** The pack changed: an open screen catches up, unless a name is being typed. */
    refresh() { if (host.showing() && !host.box().querySelector('input:focus')) draw(); },
    get on() { return !!mine; },
    get state() { return mine; },
    active,
    open(toGift = false) { if (!mine) return; gifting = toGift; draw(); },
  };
}
