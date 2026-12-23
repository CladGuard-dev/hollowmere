import { z } from 'zod';

/** How many loadouts a character may keep, and how long a name may be. */
export const PRESET_SLOTS = 5;
/** The most anyone can hold: the server allows the extra ones by Renown (renown.ts). */
export const PRESET_SLOTS_MAX = 10;
export const PRESET_NAME_MAX = 24;
/** Named loot rules per list. Small enough that the whole filter fits in one client packet. */
export const LOOT_RULES_MAX = 20;

const key = z.string().regex(/^[a-z][a-z0-9_]*$/).max(40);
/** The ground loot filter. It only changes what the client draws; the server merely remembers it. */
export const lootFilterSchema = z.object({
  /** Hide stacks worth less than this many coins. 0 hides nothing. */
  minValue: z.number().int().min(0).max(10_000_000),
  /** A stack worth at least this, or any whip or orb, counts as a rare find. */
  rareValue: z.number().int().min(1).max(10_000_000),
  hide: z.array(key).max(LOOT_RULES_MAX),
  show: z.array(key).max(LOOT_RULES_MAX),
  highlight: z.boolean(),
  sound: z.boolean(),
});
export type LootFilter = z.infer<typeof lootFilterSchema>;
export const DEFAULT_LOOT_FILTER: LootFilter = { minValue: 0, rareValue: 500, hide: [], show: [], highlight: true, sound: true };
