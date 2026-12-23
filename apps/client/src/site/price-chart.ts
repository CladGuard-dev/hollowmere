// A plain SVG price chart: what was recorded and nothing else. Gaps in the record stay gaps.
import { esc } from './api.js';

export interface Point { t: string; buy: number; sell: number; high: number; low: number; stock: number }
const n = (v: number) => v.toLocaleString('en-GB');
export const stamp = (t: string, hours: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', ...(hours < 24 ? { hour: '2-digit', minute: '2-digit' } : {}) });

/** A round step that gives about four lines across `span`; prices are whole coins. */
function step(span: number) {
  const raw = Math.max(1, span / 4), mag = 10 ** Math.floor(Math.log10(raw));
  return Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!);
}

export function drawChart(el: HTMLElement, tip: HTMLElement, name: string, points: Point[], bucketHours: number, days: number) {
  const W = Math.max(260, Math.floor(el.clientWidth)), H = W < 500 ? 230 : 300;
  const pad = { l: 56, r: 14, t: 14, b: 32 };
  const now = Date.now(), times = points.map((p) => Date.parse(p.t));
  // the axis starts where the record does, so a young record is not squeezed into one corner
  const start = Math.max(now - days * 86_400_000, (times[0] ?? now) - bucketHours * 3_600_000 / 2);
  const end = Math.max(now, start + 3_600_000);
  const values = points.flatMap((p) => [p.buy, p.sell]);
  const lo = values.length ? Math.min(...values) : 0, hi = values.length ? Math.max(...values) : 4;
  const s = step(hi - lo || Math.max(4, hi * 0.2));
  const y0 = Math.max(0, Math.floor(lo / s) * s - s), y1 = Math.ceil(hi / s) * s + s;
  const x = (t: number) => pad.l + ((t - start) / (end - start)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  let grid = '';
  for (let v = y0; v <= y1; v += s) grid += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${n(v)}</text>`;
  const ticks = W < 500 ? 2 : 4, short = end - start < 2 * 86_400_000;
  for (let i = 0; i <= ticks; i++) {
    const t = start + ((end - start) * i) / ticks;
    const label = new Date(t).toLocaleString('en-GB', short ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' });
    grid += `<text x="${x(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}">${label}</text>`;
  }
  // runs of neighbouring points; a missing stretch breaks the line
  const runs: number[][] = [];
  points.forEach((_, i) => { if (i && times[i]! - times[i - 1]! <= bucketHours * 3_600_000 * 1.5) runs.at(-1)!.push(i); else runs.push([i]); });
  const line = (run: number[], k: 'buy' | 'sell') => run.map((i, j) => `${j ? 'L' : 'M'}${x(times[i]!).toFixed(1)} ${y(points[i]![k]).toFixed(1)}`).join('');
  const dots = points.length <= 60;
  const series = runs.map((r) => (r.length > 1 ? `<path class="area" d="${line(r, 'buy')}L${x(times[r.at(-1)!]!).toFixed(1)} ${y(y0)}L${x(times[r[0]!]!).toFixed(1)} ${y(y0)}Z"/><path class="sell" d="${line(r, 'sell')}"/><path class="buy" d="${line(r, 'buy')}"/>` : '')
    + r.map((i) => (dots || r.length === 1 ? `<circle class="dot" cx="${x(times[i]!).toFixed(1)}" cy="${y(points[i]!.buy).toFixed(1)}" r="${r.length === 1 ? 6 : 3.5}"/>${r.length === 1 ? `<circle class="sdot" cx="${x(times[i]!).toFixed(1)}" cy="${y(points[i]!.sell).toFixed(1)}" r="5"/>` : ''}` : '')).join('')).join('');
  const label = points.length ? `${name}: price to buy over ${points.length} recorded point${points.length === 1 ? '' : 's'}, between ${n(Math.min(...points.map((p) => p.buy)))} and ${n(Math.max(...points.map((p) => p.buy)))} coins. Use the left and right arrow keys to read each one.` : `${name}: no prices recorded yet.`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}" ${points.length ? 'tabindex="0"' : ''}>
    <text class="axis" transform="translate(13 ${pad.t + (H - pad.t - pad.b) / 2}) rotate(-90)" text-anchor="middle">Coins</text>${grid}${series}
    <line class="cursor" y1="${pad.t}" y2="${H - pad.b}" hidden/><circle class="pick" r="6" hidden/></svg>`;
  tip.textContent = points.length ? 'Tap or hover over the chart to read a price.' : '';
  const svg = el.querySelector('svg')!, cursor = svg.querySelector('.cursor')!, pick = svg.querySelector('.pick')!;
  let at = points.length - 1;
  const read = (i: number) => {
    const p = points[i];
    if (!p) return;
    at = i;
    cursor.setAttribute('x1', String(x(times[i]!))); cursor.setAttribute('x2', String(x(times[i]!))); cursor.removeAttribute('hidden');
    pick.setAttribute('cx', String(x(times[i]!))); pick.setAttribute('cy', String(y(p.buy))); pick.removeAttribute('hidden');
    tip.textContent = `${stamp(p.t, bucketHours)}: ${n(p.buy)} to buy, ${n(p.sell)} you get, ${n(p.stock)} in stock`;
  };
  const near = (e: PointerEvent) => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    let best = 0;
    times.forEach((t, i) => { if (Math.abs(x(t) - px) < Math.abs(x(times[best]!) - px)) best = i; });
    read(best);
  };
  svg.addEventListener('pointermove', near);
  svg.addEventListener('pointerdown', near);
  svg.addEventListener('focus', () => read(at));
  svg.addEventListener('keydown', (e) => {
    const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? points.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    read(Math.max(0, Math.min(points.length - 1, to)));
  });
}
