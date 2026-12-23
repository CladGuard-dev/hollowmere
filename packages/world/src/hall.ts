import type { GeneratedWorld } from './generate.js';

/** The Revel Hall as the world lays it out, read back from the map so that no coordinate is written twice. */
export interface Hall {
  /** The outer walls, inclusive. */
  x0: number; y0: number; x1: number; y1: number;
  door: { x: number; y: number };
  chest: { x: number; y: number };
  lever: { x: number; y: number };
  barnaby: { x: number; y: number };
}

export function hallOf(data: GeneratedWorld): Hall | null {
  const house = data.houses.find((h) => h[5] === 'hall');
  if (!house) return null;
  const [x0, y0, x1, y1] = house;
  const at: Record<string, { x: number; y: number }> = {};
  let door: { x: number; y: number } | null = null;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const o = data.obj[y * data.W + x];
    if (o) at[o.t === 'npc' ? o.k ?? '' : o.t === 'revel' ? o.k ?? '' : ''] ??= { x, y };
    if (!door && (x === x0 || x === x1 || y === y0 || y === y1) && data.tiles[y * data.W + x] === 4) door = { x, y };
  }
  return { x0, y0, x1, y1, door: door!, chest: at.chest!, lever: at.lever!, barnaby: at.barnaby! };
}

/** On the hall's floor, the doorway included. */
export const inHall = (h: Hall | null, x: number, y: number, margin = 0) =>
  !!h && x >= h.x0 - margin && x <= h.x1 + margin && y >= h.y0 - margin && y <= h.y1 + margin;
