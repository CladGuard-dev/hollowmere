/** Teleport spells: one per settlement, each with its own Magic level.
 * The book's order is shuffled deterministically by settlement name — never
 * just biggest-first — and the levels spread evenly from 1 to 85 across it. */
export interface TeleportDef {
  name: string;
  type: 'village' | 'town' | 'city';
  level: number;
}

function nameHash(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function teleportTable(settlements: readonly { name: string; type: 'village' | 'town' | 'city' }[]): TeleportDef[] {
  const shuffled = [...settlements].sort((a, b) => nameHash(a.name) - nameHash(b.name) || a.name.localeCompare(b.name));
  const n = shuffled.length;
  return shuffled.map((s, i) => ({ name: s.name, type: s.type, level: n <= 1 ? 1 : 1 + Math.round((i * 84) / (n - 1)) }));
}

/** Home, open to everyone from the first day. */
export const TRAVEL_HOME = 'Hollowmere';
/** How long a journey without the Magic level rests afterwards. */
export const TRAVEL_REST_MS = 10 * 60_000;
