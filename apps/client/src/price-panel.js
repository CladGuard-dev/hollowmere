/*
 * Prices inside the Exchange's buy and sell screens: what a thing last traded at, on its row, and
 * the brokers' recorded price over time in a panel at the top. The record is the one the website
 * charts; nothing is filled in between its points.
 */
import { drawChart, stamp } from './site/price-chart.ts';

const HOW = { bought: 'bought from the brokers', sold: 'sold to the brokers', board: 'player to player, on the board' };
const RANGES = [7, 30, 90];
/** How long a fetched record is good for before the panel asks again. */
const FRESH = 60_000;

export function ago(seconds) {
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 172_800) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86_400)} days ago`;
}
const n = (v) => v.toLocaleString('en-GB');

/** `h`: { box, esc, name(key), icon(key), dealt(key), history(key, days), redraw(), now() } */
export function makePricePanel(h) {
  let item = null, days = 7, data = null, error = '', asked = 0, fetchedAt = 0, last = {}, got = 0;
  const now = () => h.now?.() ?? Date.now();
  const age = (l) => l[2] + (now() - got) / 1000;

  async function load() {
    const mine = ++asked, key = item, span = days;
    fetchedAt = now();
    try {
      const d = await h.history(key, span);
      if (mine !== asked) return;
      data = d; error = '';
    } catch (e) {
      if (mine !== asked) return;
      data = null; error = e?.message || 'The price record cannot be reached just now.';
    }
    paint();
  }

  const lastLine = (key) => {
    const l = last[key];
    return l ? `Last traded <b>${n(l[0])} coin${l[0] === 1 ? '' : 's'}</b> · ${ago(age(l))} · ${HOW[l[1]]}` : 'No trade recorded yet.';
  };

  /** The line that goes on an item's row, and opens its chart. */
  function hint(key) {
    if (!h.dealt(key)) return '';
    const l = last[key];
    const words = l ? `Last traded ${n(l[0])} · ${ago(age(l))}` : 'Price history';
    return `<button type="button" class="pplink" data-chart="${h.esc(key)}" aria-label="${h.esc(h.name(key))}: ${h.esc(words)}. Show the price chart">${words} <i aria-hidden="true">▸ chart</i></button>`;
  }

  function panel() {
    if (!item) return '';
    return `<section class="pp" aria-label="Price history">
      <div class="pphead"><img src="${h.icon(item)}" alt=""><h3>${h.esc(h.name(item))}</h3><button type="button" data-ppclose aria-label="Close the chart">✕</button></div>
      <p class="pplast">${lastLine(item)}</p>
      <div class="pptabs" role="group" aria-label="How far back">${RANGES.map((d) => `<button type="button" data-ppdays="${d}" aria-pressed="${d === days}">${d} days</button>`).join('')}</div>
      <div class="plot"><div class="ppplot"></div><p class="tip" role="status"></p></div>
      <p class="ppnote"></p></section>`;
  }

  function paint() {
    const el = h.box.querySelector('.pp');
    if (!el || !item) return;
    const plot = el.querySelector('.ppplot'), tip = el.querySelector('.tip'), note = el.querySelector('.ppnote');
    const ready = data && data.item === item && data.days === days, points = ready ? data.points : [];
    el.querySelector('.plot').hidden = !points.length;
    if (points.length) drawChart(plot, tip, h.name(item), points, data.bucketHours, data.days);
    note.textContent = error || (!ready ? 'Reading the price record…'
      : !points.length ? 'The brokers have no price written down for this yet.'
        : `Brokers' prices since ${stamp(points[0].t, data.bucketHours)}. High ${n(data.high)}, low ${n(data.low)}.`);
  }

  function show(key) {
    item = key; data = null; error = '';
    h.redraw();
    h.box.scrollTop = 0;
    load();
  }

  return {
    hint,
    html: panel,
    /** What the server last said about trades. */
    told(trades) { last = trades ?? {}; got = now(); },
    /** After the screen has been drawn afresh. */
    bind() {
      const box = h.box;
      box.querySelectorAll('[data-chart]').forEach((b) => { b.onclick = () => show(b.dataset.chart); });
      box.querySelectorAll('[data-ppclose]').forEach((b) => { b.onclick = () => { item = null; asked++; h.redraw(); }; });
      box.querySelectorAll('[data-ppdays]').forEach((b) => { b.onclick = () => { days = Number(b.dataset.ppdays); data = null; h.redraw(); load(); }; });
      if (!item) return;
      paint();
      if (now() - fetchedAt > FRESH) load();
    },
    close() { item = null; asked++; },
    showing: () => item,
  };
}
