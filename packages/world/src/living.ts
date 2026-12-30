// The living world (docs/LIVING_WORLD.md): where the dark and the weather bite, what guards against them,
// and where the ferries and wagons call. Server and client read the same figures.
import { REGION, type GeneratedWorld } from './generate.js';
import { COURT } from './generate.js';
import { inPalehythe } from './palehythe.js';

export type Exposure = 'dark' | 'cold' | 'mire';
/** Below this combat level the dark and the weather do nothing at all: first quests are never punished. */
export const EXPOSURE_COMBAT = 30;
/** How far a town's own fires reach past its last house. */
export const HEARTH_REACH = 24;
/** What the dark and the weather cost someone unprepared: a tenth off their aim, and running tires faster. No damage. */
export const EXPOSURE = { aim: 0.9, gait: 1.5, notice: 2 };
/** Worn things that give light enough to see by in the Deepwild. */
export const LIGHTS: ReadonlySet<string> = new Set(['tallow_lantern', 'festival_lantern', 'wardstone_lamp', 'drowners_lamp', 'lanternjaw_lure', 'warrant_lantern', 'wickmans_lantern', 'gloomstone_lantern_torc', 'walking_hearth']);
/** A hidden patch in the dark gives this many, is picked out in one go, and is this long in coming back. */
export const HIDDEN = { yield: 2, respawnTicks: 1000 };
/** Worn things that keep the cold and damp out by themselves. */
export const WARM_GEAR: ReadonlySet<string> = new Set(['walking_hearth']);

/** What the open country at this tile does to the unprepared, if anything. */
export function exposureAt(data: GeneratedWorld, x: number, y: number): Exposure | null {
  if (x < 0 || y < 0 || x >= data.W || y >= data.H || inPalehythe(x, y)) return null;
  // the courtyard, the Sanctum and anything else laid on the sea have no weather of their own
  const sx = data.start.x + COURT.dx, sy = data.start.y + COURT.dy;
  if (x >= sx - COURT.west - 1 && x <= sx + COURT.east + 1 && y >= sy - COURT.north - 1 && y <= sy + COURT.south + 1) return null;
  if (y < data.deepwildY) return 'dark';
  const k = data.region[y * data.W + x];
  const kind = k === REGION.HIGHLANDS || k === REGION.CRAGS ? 'cold' : k === REGION.MARSH ? 'mire' : null;
  if (!kind) return null;
  return data.settlements.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 <= (s.r + HEARTH_REACH) ** 2) ? null : kind;
}

export type TransitKind = 'wagon' | 'ferry';
/** The lines. A stop takes you to any other stop on a line it is on. */
export const TRANSIT: readonly { kind: TransitKind; name: string; stops: readonly string[] }[] = [
  { kind: 'wagon', name: 'North road wagon', stops: ['Hollowmere', 'Brackenford', 'Kestrelgate'] },
  { kind: 'wagon', name: 'East road wagon', stops: ['Hollowmere', 'Thistlecombe', 'Aldermere'] },
  { kind: 'wagon', name: 'West road wagon', stops: ['Hollowmere', 'Embervale', 'Duskwater'] },
  { kind: 'ferry', name: 'South coast ferry', stops: ['Fernwick', 'Reedholm', 'Cinderlea', 'Varnholt'] },
];
/** Both kinds leave on the clock, this far apart. */
export const DEPART_MS = 60_000;
/** Milliseconds until the next departure of this kind. Ferries sail half a turn after the wagons roll. */
export function untilDeparture(kind: TransitKind, now: number) {
  const off = kind === 'ferry' ? DEPART_MS / 2 : 0;
  return DEPART_MS - (((now - off) % DEPART_MS) + DEPART_MS) % DEPART_MS;
}
export const stopsFrom = (kind: TransitKind, home: string) => [...new Set(TRANSIT.filter((l) => l.kind === kind && l.stops.includes(home)).flatMap((l) => l.stops))].filter((s) => s !== home);
