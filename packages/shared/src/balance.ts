/**
 * The economy's and progression's main numbers, in one place so they can be tuned together
 * (docs/ECONOMY.md). It is one object so that tests can switch a rule off.
 */
export const BALANCE = {
  /** Ticks to craft, fletch, forge or brew one thing: the same as smelting and cooking. 0 makes it at once. */
  makeTicks: 4,
  /**
   * How much of an action's XP is paid. All of it up to `xpEaseFrom`, easing down to the skill's figure
   * by `xpEaseTo`. Level 99 then takes about 50 hours of play in the quickest skills.
   */
  xpEaseFrom: 10,
  xpEaseTo: 50,
  /** Gathering and making. */
  xpRate: 0.06,
  /** Combat, magic included: these have nothing to fetch or bank, but start far slower. */
  combatXpRate: 0.15,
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
};

/** Already slow by their nature: crops take real time, and Wardenry is paid per creature on a contract. */
const FULL_RATE = new Set(['farming', 'wardenry']);
const COMBAT = new Set(['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic']);

/** The share of an action's XP that a character of this level in this skill is paid. */
export function xpRate(skill: string, level: number) {
  if (FULL_RATE.has(skill) || level <= BALANCE.xpEaseFrom) return 1;
  const low = COMBAT.has(skill) ? BALANCE.combatXpRate : BALANCE.xpRate;
  return Math.pow(low, Math.min(1, (level - BALANCE.xpEaseFrom) / (BALANCE.xpEaseTo - BALANCE.xpEaseFrom)));
}

/** A blow's size follows how long the weapon takes to swing, so that stats and not speed decide the best weapon. */
export const swingScale = (speedTicks: number) => speedTicks / 4;
