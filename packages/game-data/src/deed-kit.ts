import type { z } from 'zod';
import type { Deed, DeedStep } from './schema.js';

/** Short hands for writing the longer deeds, so that each one reads as its own list of steps. */
export type DeedIn = z.input<typeof Deed>;
type Step = z.input<typeof DeedStep>;
type Items = [string, number][];
/** A person, written "kind@Settlement". */
type Who = `${string}@${string}`;

const who = (w: Who) => {
  const [npc, home] = w.split('@') as [string, string];
  return { npc, home };
};
const stat = (key: string, gte: number, text: string): Step => ({ text, check: { kind: 'stat', stat: key, gte } });

export const mine = (node: string, n: number, text: string) => stat(`gather_${node}`, n, text);
export const kill = (monster: string, n: number, text: string) => stat(`kill_${monster}`, n, text);
export const fires = (n: number, text: string) => stat('fires', n, text);
/** Made at an anvil, loom, altar, shrine or from the pack: the recipe's own key. */
export const make = (recipe: string, n: number, text: string) => stat(`make_${recipe}`, n, text);
export const smelt = (bar: string, n: number, text: string) => stat(`smelt_${bar}`, n, text);
export const cook = (food: string, n: number, text: string) => stat(`cook_${food}`, n, text);
export const talk = (w: Who, text: string, ...lines: string[]): Step => ({ text, check: { kind: 'talk', ...who(w) }, lines });
export const give = (w: Who, items: Items, text: string, ...lines: string[]): Step =>
  ({ text, check: { kind: 'deliver', ...who(w), items: items.map(([item, qty]) => ({ item, qty })) }, lines });

interface Spec {
  id: string; name: string; giver: Who; offer: string[];
  skills?: [string, number][];
  combat?: number; after?: string[];
  /** Tools to bring, as [kind, label]. */
  tools?: [string, string][];
  steps: Step[];
  xp: [string, number][]; coins: number; loot?: Items;
}

function deed(tier: 'tale' | 'saga', s: Spec): DeedIn {
  // Anything a later step asks to be handed over is listed up front, so the journal can tick it.
  const bring = s.steps.flatMap((x) => (x.check.kind === 'deliver' ? x.check.items : []));
  return {
    id: s.id, name: s.name, tier, giver: who(s.giver), offer: s.offer,
    requires: { skills: (s.skills ?? []) as never, ...(s.combat ? { combat: s.combat } : {}), deeds: s.after ?? [] },
    items: [...(s.tools ?? []).map(([tool, label]) => ({ tool: tool as never, label })), ...bring],
    steps: s.steps,
    reward: { xp: s.xp as never, coins: s.coins, items: s.loot ?? [] },
  };
}
export const tale = (s: Spec) => deed('tale', s);
export const saga = (s: Spec) => deed('saga', s);
