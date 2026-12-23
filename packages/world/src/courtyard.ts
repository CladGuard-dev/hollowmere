import { COURT, type GeneratedWorld } from './generate.js';

/** Wayfarer's Reach, the walled starter courtyard, worked out from the map's own plan so no coordinate is written twice. */
export interface Courtyard {
  name: string;
  /** The outer walls, inclusive. */
  x0: number; y0: number; x1: number; y1: number;
  /** Where a new arrival stands, just south of the guide. */
  spawn: { x: number; y: number };
  gate: { x: number; y: number };
  /** Where the gate puts you: just outside it. */
  outside: { x: number; y: number };
  rats: { x: number; y: number }[];
  /** What each tutorial step points at. */
  marks: Record<'guide' | 'tree' | 'fire' | 'pond' | 'rock' | 'furnace' | 'anvil' | 'pen' | 'chest' | 'gate', [number, number]>;
}

export function courtyardOf(data: GeneratedWorld): Courtyard {
  const x = data.start.x + COURT.dx, y = data.start.y + COURT.dy;
  const at = (i: number, j: number): [number, number] => [x + i, y + j];
  const gate = { x: x + COURT.gateDx, y: y - COURT.north };
  return {
    name: COURT.name,
    x0: x - COURT.west, y0: y - COURT.north, x1: x + COURT.east, y1: y + COURT.south,
    spawn: { x, y: y + 2 },
    gate,
    outside: { x: gate.x, y: gate.y - 1 },
    rats: [[-1, -9], [1, -8], [1, -10]].map(([i, j]) => ({ x: x + i!, y: y + j! })),
    marks: { guide: at(0, 0), tree: at(5, 0), fire: at(3, 2), pond: at(5, 4), rock: at(-7, 0), furnace: at(-7, -3), anvil: at(-5, -3), pen: at(0, -8), chest: at(-5, -13), gate: [gate.x, gate.y] },
  };
}

/** Inside the walls. */
export const inCourtyard = (c: Courtyard, x: number, y: number, margin = 0) => x >= c.x0 - margin && x <= c.x1 + margin && y >= c.y0 - margin && y <= c.y1 + margin;
