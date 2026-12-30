// Gallows Run: the timed mount race. What the server and the client must agree on besides the course itself,
// which is in @hollowmere/world. The server runs every ride from the rider's reins and decides the time.

export const GALLOWS_NPC = { key: 'crane', name: 'Hob Crane', title: 'Steward of the Gallows Run', hub: 'Fernwick' } as const;
/** Counted down on the rider's screen before the gallop. */
export const GALLOWS_COUNTDOWN_MS = 3000;
/** A ride not finished by now is called off. */
export const GALLOWS_LIMIT_S = 180;
/** Medals by time, best first. Each earns a colour of hoof-fire for good: looks only. */
export const GALLOWS_MEDALS = [
  { rank: 3, name: 'Gallows Gold', ms: 58_000, trail: 'witchfire', colour: '#9a62ff' },
  { rank: 2, name: 'Grave Silver', ms: 64_000, trail: 'gravelight', colour: '#3ad88a' },
  { rank: 1, name: 'Cold Iron', ms: 75_000, trail: 'embers', colour: '#ff7a24' },
] as const;
export type GallowsTrail = 'none' | 'embers' | 'gravelight' | 'witchfire';
export const medalFor = (ms: number) => GALLOWS_MEDALS.find((m) => ms <= m.ms)?.rank ?? 0;
/** The mount lent to those who own none. Everyone gallops at the same pace whatever they sit on. */
export const GALLOWS_LOAN = 'fernwick_stag';

/** The board's week: the date of its Monday (UTC, which is UK time in winter). */
export function gallowsWeek(now: number): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export const raceTime = (ms: number) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`;
