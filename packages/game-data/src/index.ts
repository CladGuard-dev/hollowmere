import { z } from 'zod';
import { Achievement, Crop, Item, Npc, Quest, ResourceNode, Recipe, Shop, Skill, SkillActivity, TaskTemplate } from './schema.js';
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
  const activities = z.array(SkillActivity).parse(raw.activities);
  const shops = z.array(Shop).parse(raw.shops);
  const achievements = z.array(Achievement).parse(raw.achievements);
  const crops = z.array(Crop).parse(raw.crops);
  const quests = z.array(Quest).parse(raw.quests);
  const taskTemplates = z.array(TaskTemplate).parse(raw.taskTemplates);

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
  dupes(achievements, 'achievement');
  dupes(crops, 'crop');
  dupes(quests, 'quest');
  dupes(taskTemplates, 'task template');
  const need = (key: string, where: string) => {
    if (!itemMap.has(key)) problems.push(`${where} references unknown item ${key}`);
  };
  for (const n of npcs) for (const d of n.drops) {
    need(d.item, `npc ${n.key}`);
    if (d.min > d.max) problems.push(`npc ${n.key} drop ${d.item} has min > max`);
  }
  for (const n of nodes) need(n.product, `node ${n.key}`);
  for (const a of activities) if (!nodes.some((n) => n.key === a.node)) problems.push(`activity references unknown node ${a.node}`);
  for (const r of recipes) {
    for (const i of r.inputs) need(i.item, `recipe ${r.key}`);
    if (r.output) need(r.output.item, `recipe ${r.key}`);
    if (r.failItem) need(r.failItem, `recipe ${r.key}`);
  }
  for (const s of shops) for (const e of s.stock) need(e.item, `shop ${s.key}`);
  const cropMap = new Map(crops.map((c) => [c.key, c]));
  for (const c of crops) {
    need(c.seed, `crop ${c.key}`);
    need(c.produce, `crop ${c.key}`);
    if (c.minYield > c.maxYield) problems.push(`crop ${c.key} has minYield > maxYield`);
  }
  const questMap = new Map(quests.map((q) => [q.key, q]));
  for (const q of quests) for (const s of q.steps) {
    if (s.check.kind === 'have') need(s.check.item, `quest ${q.key}`);
    if (s.check.kind === 'deliver') for (const i of s.check.items) need(i.item, `quest ${q.key}`);
    for (const [item] of s.reward?.items ?? []) need(item, `quest ${q.key} reward`);
  }
  for (const t of taskTemplates) if (t.min > t.max) problems.push(`task template ${t.key} has min > max`);
  if (problems.length) throw new GameDataError(problems.join('\n'));

  return { skills, items, itemMap, npcs, nodes, activities, recipes, shops, achievements, crops, cropMap, quests, questMap, taskTemplates } as const;
}
export type GameData = ReturnType<typeof loadGameData>;
