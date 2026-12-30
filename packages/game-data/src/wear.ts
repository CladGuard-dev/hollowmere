/**
 * Wear on the strongest weapons and tools. It is counted by the server, per character and kind of item: a swing of a
 * weapon, or a thing gathered with a tool. Fully worn gear works worse and never breaks; an anvil puts it right.
 */
import type { GameData } from './index.js';

type Item = GameData['items'][number];
export const WEAR = { fromLevel: 60, swings: 5000, gathers: 3000, worn: 0.85, coinRate: 0.05, coinMin: 200, coinMax: 8000 } as const;

/** The uses that wear a piece out, or null for anything that does not wear. */
export function wearLimit(item: Item | undefined): number | null {
  if (!item || item.stackable) return null;
  if (item.tool) return item.tool.level >= WEAR.fromLevel ? WEAR.gathers : null;
  return item.equip?.slot === 'weapon' && item.equip.requires.some((r) => r.level >= WEAR.fromLevel) ? WEAR.swings : null;
}

/** The refined material a repair takes, at full wear: the piece's own metal or wood where it has one. */
function material(item: Item): { item: string; qty: number } {
  const look = item.look;
  if (look?.family === 'metal') return { item: `${look.material}_bar`, qty: 2 };
  if (look?.family === 'wood') return { item: `${look.material}_logs`, qty: 6 };
  return { item: 'voidalloy_bar', qty: look?.family === 'relic' ? 3 : 1 };
}

/**
 * What putting `worn` (0 to 1) right costs: coins and material in step with the wear, never less than a tenth of the
 * full price. `less` is a fee rule such as the Master Artificer's quarter off.
 */
export function repairCost(item: Item, worn: number, less: (n: number) => number = (n) => n) {
  const part = Math.max(0.1, Math.min(1, worn)), full = material(item);
  const coins = Math.min(WEAR.coinMax, Math.max(WEAR.coinMin, Math.round(item.value * WEAR.coinRate)));
  return { coins: less(Math.ceil(coins * part)), material: full.item, qty: less(Math.max(1, Math.ceil(full.qty * part))) };
}
