/**
 * The economy's and progression's main numbers, in one place so they can be tuned together
 * (docs/ECONOMY.md). It is one object so that tests can switch a rule off.
 */
export const BALANCE = {
  /** Ticks to craft, fletch, forge or brew one thing: the same as smelting and cooking. 0 makes it at once. */
  makeTicks: 4,
  /**
   * How much of an action's XP is paid. All of it up to `xpEaseFrom`, easing by `xpEaseTo` to the skill's
   * own figure in `xpPay`, set so that level 99 takes about 100 hours of play in every skill.
   */
  xpEaseFrom: 10,
  xpEaseTo: 50,
  /* Farming waits on real crops, so it is paid the table's own 2.5 and takes as long as it did. */
  xpPay: {
    attack: 0.15, strength: 0.15, defence: 0.15, hitpoints: 0.46, ranged: 0.15, magic: 0.15,
    woodcutting: 0.046, mining: 0.064, fishing: 0.088, cooking: 0.13, firemaking: 0.072, smithing: 0.2,
    fletching: 0.21, crafting: 0.1, draughtcraft: 0.062, farming: 2.5,
    wardenry: 0.67, taming: 0.5, riding: 1.5, companion: 0.28,
  } as Record<string, number>,
  /** Quest XP is paid once, so it is cut less. */
  questXpRate: 0.5,
  /** What the Exchange brokers pay at par, as a share of an item's worth. A general store pays `storeBuyRate`. */
  brokerBidRate: 0.65,
  storeBuyRate: 0.5,
  /** A smelted bar, and anything forged from bars, is worth at least this much more than what went in. */
  barMarkup: 1.1,
  forgeMarkup: 1.05,
  /** A bow is worth this many times its logs. */
  bowMarkup: 2, 
  /* The merchants' daily purse: the worth of goods bought in full from one character, which grows with total level. */
  purseFull: 30_000, purseFrom: 300, pursePerLevel: 10,
};

/** The share of an action's XP that a character of this level in this skill is paid. */
export function xpRate(skill: string, level: number) {
  const end = BALANCE.xpPay[skill];
  if (end === undefined || level <= BALANCE.xpEaseFrom) return 1;
  return Math.pow(end, Math.min(1, (level - BALANCE.xpEaseFrom) / (BALANCE.xpEaseTo - BALANCE.xpEaseFrom)));
}

/** A blow's size follows how long the weapon takes to swing, so that stats and not speed decide the best weapon. */
export const swingScale = (speedTicks: number) => speedTicks / 4;

/** The worth of goods merchants buy in full from one character in a day: purseFull, and more for each total level past purseFrom. */
export const purseFull = (totalLevel: number) => BALANCE.purseFull + BALANCE.pursePerLevel * Math.max(0, totalLevel - BALANCE.purseFrom);
/**
 * Coins a character is paid for `gross` coins' worth of goods sold to merchants, having already sold `sold` coins'
 * worth today: in full up to `full`, a quarter up to three times that, a tenth up to ten times, then a hundredth.
 */
export function merchantPays(sold: number, gross: number, full: number) {
  const part = (from: number, to: number) => Math.max(0, Math.min(sold + gross, to) - Math.max(sold, from));
  return Math.floor(part(0, full) + part(full, 3 * full) / 4 + part(3 * full, 10 * full) / 10 + part(10 * full, Infinity) / 100 + 1e-9);
}
/** The share of the price merchants pay once `sold` coins' worth has gone to them today. */
export const merchantShare = (sold: number, full: number) => (sold < full ? 1 : sold < 3 * full ? 0.25 : sold < 10 * full ? 0.1 : 0.01);

/** The ranks of those who give coins away to the upkeep of the realm, by the total given. Past the last, each further doubling is another star. */
export const PATRON_RANKS: readonly [number, string][] = [[10_000, 'Almsgiver'], [50_000, 'Lamplighter'], [150_000, 'Bellfounder'], [400_000, 'Wallwright'], [1_000_000, 'Steward'], [2_500_000, 'Pillar of Wyrdmere']];
export function patronRank(given: number): { name: string | null; next: number } {
  const i = PATRON_RANKS.filter(([at]) => given >= at).length;
  if (i < PATRON_RANKS.length) return { name: i ? PATRON_RANKS[i - 1]![1] : null, next: PATRON_RANKS[i]![0] };
  const [top, name] = PATRON_RANKS[i - 1]!;
  const stars = Math.floor(Math.log2(given / top));
  return { name: stars ? `${name} (${stars} star${stars > 1 ? 's' : ''})` : name, next: top * 2 ** (stars + 1) };
}

/** Honing: a paid edge on a great weapon (level 60 and up) against creatures, for an hour. */
export const HONE = { minLevel: 60, bonus: 0.05, minutes: 60, cost: (level: number) => (level >= 90 ? 15_000 : level >= 75 ? 10_000 : 6_000) };
