/* What hangs under and over a creature's health: its stagger bar, wearing down as it is struck, and the cast bar of
   a blow it is drawing up. A cast that can be broken pulses brass, for as long as the creature can be staggered. */
const W = 46;
function track(og, x, y, h) {
  og.fillStyle = 'rgba(8,8,12,.75)';
  og.beginPath();
  og.roundRect(x - W / 2 - 1, y - 1, W + 2, h + 2, (h + 2) / 2);
  og.fill();
}
function fill(og, x, y, h, part, colour) {
  if (part <= 0) return;
  og.fillStyle = colour;
  og.beginPath();
  og.roundRect(x - W / 2, y, Math.max(2, W * Math.min(1, part)), h, h / 2);
  og.fill();
}
/** `plated`: its stagger is already shown on the locked target's plate, so only the cast bar is drawn. */
export function staggerBars(og, m, at, now, plated = false) {
  if (!at) return; // behind the camera
  const [x, y] = at;
  const s = m.poise;
  if (s) {
    const reeling = s.broken > now;
    // an untouched bar comes back after a while, as the server's does
    if (!reeling && (s.broken || now - s.at > 7200)) m.poise = null;
    else if (!plated) {
      track(og, x, y + 8, 3);
      fill(og, x, y + 8, 3, reeling ? 1 : s.left / s.max, reeling ? (Math.floor(now / 150) % 2 ? '#fff0b8' : '#e8a22a') : '#b9bfc8');
      if (reeling) label(og, x, y + 20, 'STAGGERED', '#ffd66a');
    }
  }
  const c = m.cast;
  if (!c) return;
  if (now >= c.until) { m.cast = null; return; }
  const pulse = 0.5 + 0.5 * Math.sin(now / 90);
  track(og, x, y - 12, 6);
  fill(og, x, y - 12, 6, (now - c.from) / (c.until - c.from), `rgb(${200 + 55 * pulse | 0},${130 + 50 * pulse | 0},40)`);
  label(og, x, y - 21, c.name, '#ffd66a');
}
function label(og, x, y, text, colour) {
  const was = og.font;
  og.font = '700 11px Manrope,system-ui';
  og.lineWidth = 3;
  og.strokeStyle = '#140a04';
  og.textAlign = 'center';
  og.textBaseline = 'middle';
  og.strokeText(text, x, y);
  og.fillStyle = colour;
  og.fillText(text, x, y);
  og.font = was;
}
