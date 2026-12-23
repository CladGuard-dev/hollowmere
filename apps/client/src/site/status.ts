// Asks the server how it is, every half minute while the page is in view.
import './shell.js';
import { $, base, type Health } from './api.js';

type Tick = { p50: number; p95: number; ticks: number };
const EVERY = 30_000;
const STEP_MS = 600; // one beat of the world's clock

function lasted(seconds: number) {
  const m = Math.floor(seconds / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const n = (v: number, word: string) => `${v} ${word}${v === 1 ? '' : 's'}`;
  return d ? `${n(d, 'day')} and ${n(h % 24, 'hour')}` : h ? `${n(h, 'hour')} and ${n(m % 60, 'minute')}` : m ? n(m, 'minute') : 'less than a minute';
}
const ms = (v: number) => (v < 1 ? 'under 1 millisecond' : `${Math.round(v)} milliseconds`);
function row(id: string, state: 'up' | 'down' | 'unknown') {
  $(id).innerHTML = state === 'up' ? '<i class="gem on"></i> Working' : state === 'down' ? '<i class="gem off"></i> Not working' : '<i class="gem"></i> Unknown';
}

let timer: ReturnType<typeof setTimeout> | undefined, asking = false;
async function check() {
  if (asking) return;
  asking = true;
  clearTimeout(timer);
  const sent = performance.now();
  // a 503 still says which part is down; no answer at all leaves h null
  const h = await fetch(base + '/healthz', { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    .then((r) => r.json() as Promise<Health & { tick?: Tick }>).then((d) => (typeof d?.ok === 'boolean' ? d : null)).catch(() => null);
  const took = Math.round(performance.now() - sent);
  const overall = !h ? 'The game cannot be reached just now.' : h.ok ? 'The realm is open. All is working.' : 'The game is answering, but something is wrong.';
  // only speak up when it changes, so a screen reader is not told the same thing every half minute
  if ($('s-overall').textContent !== overall) $('s-overall').textContent = overall;
  $('s-gem').className = `gem ${h?.ok ? 'on' : 'off'}`;
  row('s-game', h ? 'up' : 'down');
  row('s-db', !h ? 'unknown' : h.db ? 'up' : 'down');
  row('s-redis', !h ? 'unknown' : h.redis ? 'up' : 'down');
  $('s-online').textContent = h ? String(h.online) : '–';
  $('s-tick').textContent = !h?.tick ? 'No answer from the world.'
    : `The world moves in beats of ${STEP_MS / 1000} seconds. Lately a beat has usually taken the server ${ms(h.tick.p50)} to work out, and 95 in 100 took ${h.tick.p95 < 1 ? 'under 1 millisecond' : `no more than ${ms(h.tick.p95)}`}. `
      + `${h.tick.p95 < STEP_MS / 2 ? 'It is keeping good time.' : 'It is struggling to keep up.'} It has been running for ${lasted(h.tick.ticks * STEP_MS / 1000)}.`;
  $('s-when').textContent = `Checked at ${new Date().toLocaleTimeString('en-GB')}${h ? `, answered in ${took} ms` : ''}. This page checks again every half minute.`;
  asking = false;
  if (!document.hidden) timer = setTimeout(check, EVERY);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else void check(); });
$('s-now').onclick = () => void check();
void check();
