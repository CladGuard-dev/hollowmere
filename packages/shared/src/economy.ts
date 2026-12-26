/*
 * The economy's safeguards, in one place (docs/ECONOMY.md). The server enforces them; the client quotes them.
 */

/** The Exchange's cut of every completed sale, in basis points: 150 is 1.5%. Coins taken feed the item sink. */
export const EXCHANGE_TAX_BP = 150;
/** The rate as it is written on screen. */
export const EXCHANGE_TAX_TEXT = `${EXCHANGE_TAX_BP / 100}%`;

/**
 * The item sink trims gluts of high-tier gear and tools. Each round it destroys what the brokers hold above `keep`
 * of an item, and with the tax it has collected it buys cheap board listings of the same things and destroys those.
 */
export const SINK = { enabled: true, minTier: 5, keep: 5, everyMinutes: 60, perRound: 5, payRate: 0.9, buyListings: false } as const;

/**
 * What a new account must reach, once, to be trusted: then every limit below is lifted for good. Accounts that had
 * already played when this arrived are trusted already. When there are enough quests, this becomes 10 Renown and
 * totalLevel 0.
 */
export const STANDING = { renown: 3, totalLevel: 75 } as const;

/** Board listings at once, for a new account and for a trusted one. */
export const LISTING_SLOTS = { fresh: 3, trusted: 10 } as const;

/** Sanity limits for everyone. */
export const ECONOMY_LIMITS = {
  /** Goods put up on or taken down from the board in a minute. */
  listingsPerMinute: 12,
  /** Buys and sales, with the brokers or off the board, in a minute. */
  dealsPerMinute: 60,
  /** Requests to trade sent in a minute. */
  tradeRequestsPerMinute: 6,
  /** The most that may be asked for one item: this many times its worth, or `priceFloor` if that is more. */
  priceMultiple: 100,
  /** Most that may be asked for a Royal Writ, which has no shop worth to measure by. */
  writCeiling: 10_000_000,
  priceFloor: 1000,
  /** One click gathers for this long at most. */
  gatherMinutes: 10,
} as const;
