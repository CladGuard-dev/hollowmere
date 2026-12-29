// The Wyrdmere Charter and Royal Writs on the account page: the same account and the same payment path as the
// game, so nothing here decides anything.
import { $, api, onSession, problem, session } from './api.js';
import { EVERYONE, FREE_NOW, NO_WRITS, PATRON, PRICE } from '../charter-copy.js';
import './account-charter.css';

const MARKUP = `
<section class="panel charter" id="charter" aria-labelledby="chartertitle" hidden>
  <h2 id="chartertitle">The Wyrdmere Charter</h2>
  <p class="chstate center" id="ch-state"></p>
  <p class="center dim" id="ch-when"></p>
  <ul id="ch-perks"></ul>
  <button type="button" class="btn gold wide" id="ch-join" data-pay="charter"></button>
  <button type="button" class="btn wide" id="ch-manage">Manage or cancel</button>
  <div class="chwrits">
    <h3>Royal Writs</h3>
    <p>A sealed Writ carries Charter time. You can keep it, give it or sell it.</p>
    <p id="ch-where"></p>
    <div><button type="button" class="btn" data-pay="writ30"></button><button type="button" class="btn" data-pay="writ14"></button></div>
  </div>
  <p class="note center" id="ch-note" role="alert"></p>
  <p class="dim center">One Charter for each account. Cancel at any time. Under 18, ask whoever pays the bill first.</p>
  <p class="chtest center">Test payments only. No real money is taken.</p>
</section>`;

interface Charter { free?: boolean; until: number; subscribed: boolean; renews: number | null; ends: number | null; barred: boolean; character: string | null }
// read before anything can change the address: Stripe sends a buyer back with ?paid=1
const paid = new URLSearchParams(location.search).has('paid');
const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
let asked = 0;

/** Puts the section into `at`, and keeps it in step with whoever is signed in. Empty while the Charter is off. */
export function mountCharter(at: HTMLElement) {
  at.innerHTML = '<p class="note center paidnote" id="paidnote" role="status" hidden></p><div id="ch-box"></div>';

  async function leave(button: HTMLButtonElement, path: '/charter/checkout' | '/charter/portal', body: object) {
    button.disabled = true;
    $('ch-note').textContent = '';
    try {
      location.assign((await api<{ url: string }>('POST', path, { ...body, from: 'site' })).url);
    } catch (e) {
      button.disabled = false;
      $('ch-note').className = 'note center bad';
      $('ch-note').textContent = problem(e);
    }
  }
  /* Drawn afresh for every answer: the free view takes parts out, and the next person to sign in here may need them. */
  function fresh() {
    $('ch-box').innerHTML = MARKUP;
    const payButtons = [...$('ch-box').querySelectorAll<HTMLButtonElement>('[data-pay]')];
    $('ch-perks').replaceChildren(...PATRON.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    for (const b of payButtons) {
      const product = b.dataset.pay as keyof typeof PRICE;
      b.textContent = product === 'charter' ? `Join · ${PRICE.charter} a month` : `${product === 'writ30' ? '30' : '14'}-day Writ · ${PRICE[product]}`;
      b.onclick = () => void leave(b, '/charter/checkout', { product });
    }
    $<HTMLButtonElement>('ch-manage').onclick = () => void leave($<HTMLButtonElement>('ch-manage'), '/charter/portal', {});
  }
  fresh();
  // coming back with the browser's Back button must not find the buttons still greyed
  addEventListener('pageshow', () => { for (const b of $('ch-box').querySelectorAll('button')) b.disabled = false; });

  /* The page has a place and a jump link for this; both stay away while there is nothing to show. */
  const reveal = (on: boolean) => {
    $('charter').hidden = !on;
    at.hidden = !on;
    const jump = document.getElementById('jump-charter');
    if (jump) jump.hidden = !on;
  };
  reveal(false);

  /** While membership is free there is nothing to buy or manage, so those parts leave the page altogether. */
  function showFree() {
    $('ch-state').textContent = FREE_NOW;
    $('ch-when').textContent = '';
    $('ch-perks').replaceChildren(...EVERYONE.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    const writs = document.querySelector<HTMLElement>('.chwrits')!;
    writs.replaceChildren(Object.assign(document.createElement('h3'), { textContent: 'Royal Writs' }), Object.assign(document.createElement('p'), { textContent: NO_WRITS }));
    for (const el of $('charter').querySelectorAll('button, .dim.center:not(#ch-when), .chtest')) el.remove();
    $('paidnote').hidden = true;
    reveal(true);
  }

  /** Asks the server where this account stands. With the Charter switched off there is no such address, and nothing shows. */
  async function showCharter() {
    const mine = ++asked;
    let c: Charter;
    try { c = await api<Charter>('GET', '/charter/me'); }
    catch { if (mine === asked) reveal(false); return; }
    if (mine === asked && session.access && c?.free) { fresh(); return showFree(); }
    if (mine !== asked || !session.access || typeof c?.until !== 'number') return;
    fresh();
    const active = c.until > Date.now();
    $('ch-state').textContent = active ? `Your Charter is active until ${date(c.until)}.` : c.until ? `Your Charter ran out on ${date(c.until)}. Nothing you earned is lost.` : 'You are a Wayfarer: the Charter is not active.';
    $('ch-when').textContent = !c.subscribed ? (active ? 'There is no monthly payment, so it will not renew.' : '')
      : c.ends ? `Cancelled. No more payments will be taken, and it ends on ${date(c.ends)}.`
        : c.renews ? `It renews on ${date(c.renews)} for ${PRICE.charter}.` : `It renews each month for ${PRICE.charter}.`;
    $('ch-where').textContent = `A Writ you buy here goes to the bank of ${c.character ?? 'your character'}, even if the pack or the bank is full. Collect it at any bank in the game.`;
    $('ch-join').hidden = c.subscribed || c.barred;
    $('ch-manage').hidden = !c.subscribed;
    document.querySelector<HTMLElement>('.chwrits')!.hidden = c.barred;
    $('ch-note').className = 'note center';
    if (c.barred) $('ch-note').textContent = 'A payment on this account was returned. Write to support before buying again.';
    reveal(true);
  }

  onSession(() => {
    if (!session.access) { asked++; reveal(false); $('paidnote').hidden = true; return; }
    void showCharter();
    if (paid) {
      $('paidnote').hidden = false;
      $('paidnote').textContent = 'Thank you. Your payment can take a minute to show here.';
      // Stripe's word to the game server can land just after the buyer does
      for (const s of [3, 10, 30]) setTimeout(() => { if (session.access) void showCharter(); }, s * 1000);
    }
  });
}
