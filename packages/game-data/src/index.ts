import { z } from 'zod';
import { Item, Npc, ResourceNode, Recipe, Shop, Skill } from './schema.js';
import * as raw from './data.js';

export * from './schema.js';
export { BASELINE, ELEMENTS, FABRICS, HIDES, METALS, TIER_LEVELS, WOODS, scale } from './gear.js';

export class GameDataError extends Error {}

/** Parses every registry and checks that all cross-references resolve. Throws on any problem. */
export function loadGameData() {
  const skills = z.array(Skill).parse(raw.skills);
  const items = z.array(Item).parse(raw.items);
  const npcs = z.array(Npc).parse(raw.npcs);
  const nodes = z.array(ResourceNode).parse(raw.nodes);
  const recipes = z.array(Recipe).parse(raw.recipes);
  const shops = z.array(Shop).parse(raw.shops);

  const itemMap = new Map(items.map((i) => [i.key, i]));
  const problems: string[] = [];
  const dupes = (list: { key: string }[], what: string) => {
    const seen = new Set<string>();
    for (const e of list) {
      if (seen.has(e.key)) problems.push(`duplicate ${what} key ${e.key}`);
      seen.add(e.key);
    }
  };
  dupes(items, 'item');
  dupes(npcs, 'npc');
  dupes(nodes, 'node');
  dupes(recipes, 'recipe');
  dupes(shops, 'shop');
  const need = (key: string, where: string) => {
    if (!itemMap.has(key)) problems.push(`${where} references unknown item ${key}`);
  };
  for (const n of npcs) for (const d of n.drops) {
    need(d.item, `npc ${n.key}`);
    if (d.min > d.max) problems.push(`npc ${n.key} drop ${d.item} has min > max`);
  }
  for (const n of nodes) need(n.product, `node ${n.key}`);
  for (const r of recipes) {
    for (const i of r.inputs) need(i.item, `recipe ${r.key}`);
    if (r.output) need(r.output.item, `recipe ${r.key}`);
    if (r.failItem) need(r.failItem, `recipe ${r.key}`);
  }
  for (const s of shops) for (const e of s.stock) need(e.item, `shop ${s.key}`);
  if (problems.length) throw new GameDataError(problems.join('\n'));

  return { skills, items, itemMap, npcs, nodes, recipes, shops } as const;
}
export type GameData = ReturnType<typeof loadGameData>;
