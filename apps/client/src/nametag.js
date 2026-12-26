/**
 * The line over a player's head: staff badge, then name, drawn as one centred line. Other titles that go in
 * front of a name belong here too, each in a colour of its own (red and blue are the staff's).
 */
import { BADGES, SHIELD, staffRole } from '@hollowmere/shared/badges';

const paths = new Map();
const path = (d) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d);
const ICON = 15, GAP = 4;

/** How wide the line will be in the context's current font. */
export function nameWidth(g, name, role) {
  const b = BADGES[staffRole(role)];
  return g.measureText(name).width + (b ? ICON + 2 + g.measureText(b.word).width + GAP : 0);
}

/** Draws it centred on x, on the baseline y. The context's font, outline and text colour are the caller's. */
export function drawName(g, x, y, name, role) {
  const b = BADGES[staffRole(role)];
  if (!b) { g.strokeText(name, x, y); g.fillText(name, x, y); return; }
  const align = g.textAlign, fill = g.fillStyle, width = g.lineWidth, stroke = g.strokeStyle;
  g.textAlign = 'left';
  let at = x - nameWidth(g, name, role) / 2;
  g.save();
  g.translate(at, y - 12); g.scale(ICON / 16, ICON / 16);
  g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = '#000d'; g.stroke(path(SHIELD));
  g.fillStyle = b.metal; g.fill(path(SHIELD));
  g.lineWidth = 1.2; g.strokeStyle = b.rim; g.stroke(path(SHIELD));
  g.fillStyle = '#1a1008'; g.fill(path(b.emblem), 'evenodd');
  g.restore();
  at += ICON + 2;
  g.lineWidth = width; g.strokeStyle = stroke;
  g.strokeText(b.word, at, y); g.fillStyle = b.colour; g.fillText(b.word, at, y);
  at += g.measureText(b.word).width + GAP;
  g.fillStyle = fill; g.strokeText(name, at, y); g.fillText(name, at, y);
  g.textAlign = align;
}
