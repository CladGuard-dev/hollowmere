/*
 * The inn and the village well. The server enforces these and the client quotes them. Food is sold at the
 * general store's own price (the game data), so buying here can never be turned into coins.
 */
export const INN = { restCoins: 15, hearthstoneFavour: 4, tomeFavour: 10 } as const;
/** A drink at a well: a little health, and not again for this long. */
export const WELL = { heal: 2, everyMs: 20_000 } as const;
/** What a tome teaches, before the pace of the skill's level is applied (xpRate). */
export const tomeXp = (level: number) => level * 80 + 200;
