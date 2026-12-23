import type { GameData } from '@hollowmere/game-data';

/** Every number that decides how a drop party plays. Ticks are 600 ms. */
export const REVEL = {
  /** What the chest must be worth, at shop value, before the lever will move. */
  MIN_PARTY_VALUE: 1000,
  /** One party in this long, unless staff pull the lever. */
  COOLDOWN_MS: 10 * 60_000,
  COUNTDOWN_TICKS: 100, // 60 s
  /** Balloons come down one after another over this long. */
  DROP_TICKS: 67, // 40 s
  /** A balloon cannot be burst until it is down. */
  FALL_TICKS: 5,
  /** Leftovers burst by themselves this long after landing. */
  LINGER_TICKS: 200, // 2 min
  MIN_BALLOONS: 20,
  MAX_BALLOONS: 60,
  /** Balloons holding something: how many the chest is shared out towards, and the most. */
  SHARE_BALLOONS: 36,
  MAX_LOOT_BALLOONS: 48,
  /** A balloon worth this much (or holding a crown) is golden. */
  GOLD_VALUE: 1000,
  /**
   * The Hall's own crackers: a fixed number of rolls a party, whatever is in the chest, so that neither coins
   * nor a fuller chest buys a better chance. On average one cracker a party.
   */
  CRACKER_ROLLS: 10,
  CRACKER_CHANCE: 0.1,
  /** Barnaby's welcome, once per account. */
  GIFT_CRACKERS: 3,
  /** Chest limits: kinds of thing, and single (unstackable) things in all. */
  MAX_KINDS: 60,
  MAX_LOOSE: 120,
  GIVE_EVERY_MS: 700,
  BURST_EVERY_TICKS: 1,
  /** How far from the chest, lever or host still counts as being at it. */
  REACH: 3,
  /** A cracker request stands this long. */
  ASK_TICKS: 50,
} as const;

export const CRACKER = 'revel_cracker';
export const YULE_CRACKER = 'yule_cracker';
export const YULE_CROWN_CHANCE = 0.1;
export const MOTTOES = ['A cold hearth is a lonely hearth.', 'Why did the imp steal the bell? It liked the ring of it.', 'Never trust a snowman with your matches.', 'What burns all night and never complains? Not your uncle.', 'He who eats the last pie washes the tin.'] as const;
/** What the loser of a cracker pull gets: [item, smallest, largest]. */
export const PRIZES: readonly (readonly [string, number, number])[] = [['coins', 15, 60], ['cooked_minnow', 1, 2], ['baked_potato', 1, 1], ['rough_gem', 1, 1]];
const PRIZE_ODDS = [0.55, 0.2, 0.2, 0.05];
export const CROWN_KEYS = ['holly_crown', 'antler_crown', 'star_crown', 'ember_crown', 'frost_crown', 'raven_crown'] as const;

export interface Share { item: string; qty: number; /** added by the Hall itself, never returned to the chest */ hall?: true }
export interface Loot { gold: boolean; stacks: Share[] }

export function pickPrize(game: GameData, rand: () => number) {
  let roll = rand();
  let i = 0;
  while (i < PRIZES.length - 1 && roll >= PRIZE_ODDS[i]!) roll -= PRIZE_ODDS[i++]!;
  const [key, lo, hi] = PRIZES[i]!;
  const item = game.itemMap.has(key) ? key : 'coins';
  return { item, qty: lo + Math.floor(rand() * (hi - lo + 1)) };
}

export const worth = (game: GameData, stacks: readonly { item: string; qty: number }[]) =>
  stacks.reduce((a, s) => a + (game.itemMap.get(s.item)?.value ?? 0) * s.qty, 0);

function shuffle<T>(list: T[], rand: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/**
 * Shares the chest out among balloons. Nothing is made or lost: single things travel whole, stacks are cut
 * into near-equal parts (more parts for the stacks worth more), and empty balloons of confetti make up the sky.
 */
export function shareOut(game: GameData, chest: readonly { item: string; qty: number }[], rand: () => number): Loot[] {
  const stacks = chest.filter((s) => s.qty > 0);
  const loose = stacks.filter((s) => !game.itemMap.get(s.item)?.stackable);
  const piles = stacks.filter((s) => game.itemMap.get(s.item)?.stackable);
  const parcels: Share[] = [];
  for (const s of loose) for (let i = 0; i < s.qty; i++) parcels.push({ item: s.item, qty: 1 });
  const spare = Math.max(0, REVEL.SHARE_BALLOONS - parcels.length - piles.length);
  const total = worth(game, piles) || 1;
  for (const s of piles) {
    const n = Math.min(s.qty, 1 + Math.floor((spare * worth(game, [s])) / total));
    const each = Math.floor(s.qty / n), over = s.qty % n;
    for (let i = 0; i < n; i++) parcels.push({ item: s.item, qty: each + (i < over ? 1 : 0) });
  }
  // dearest first, so that when parcels must share a balloon the dear ones are spread out
  shuffle(parcels, rand).sort((a, b) => worth(game, [b]) - worth(game, [a]));
  const loot: Share[][] = Array.from({ length: Math.min(parcels.length, REVEL.MAX_LOOT_BALLOONS) }, () => []);
  parcels.forEach((p, i) => loot[i % loot.length]!.push(p));
  const count = Math.max(REVEL.MIN_BALLOONS, Math.min(REVEL.MAX_BALLOONS, Math.ceil(loot.length * 1.25)));
  while (loot.length < count) loot.push([]);
  for (let i = 0; i < REVEL.CRACKER_ROLLS; i++) if (rand() < REVEL.CRACKER_CHANCE) loot[Math.floor(rand() * loot.length)]!.push({ item: CRACKER, qty: 1, hall: true });
  return shuffle(loot.map((s) => ({ gold: worth(game, s) >= REVEL.GOLD_VALUE || s.some((x) => (CROWN_KEYS as readonly string[]).includes(x.item)), stacks: s })), rand);
}
