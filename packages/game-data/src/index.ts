import { BALANCE } from '@hollowmere/shared';
import { z } from 'zod';
import { Achievement, Crop, Deed, Item, Npc, Quest, ResourceNode, Recipe, Shop, Skill, SkillActivity, TaskTemplate } from './schema.js';
import * as raw from './data.js';
import { deeds as rawDeeds } from './deeds.js';
import { bosses } from './bosses.js';
import { JEWEL_UPGRADES } from './jewels.js';
import { WEAR_STEP, baseKey, partUsed, usesLeft, validUses, wornPct } from './uses.js';
import { wearLimit } from './wear.js';
import { UNLOCKS } from './unlocks.js';
import { finaleDeed, finaleItems, finaleReady } from './finale.js';

export * from './schema.js';
export { WEAR, repairCost, wearLimit } from './wear.js';
export { WEAR_STEP, keyWithWear, unworn, wornPct, JEWEL_USES, baseKey, keyWithUses, partUsed, usesLeft, usesText, type JewelUses } from './uses.js';
/** A hand-over too big to carry at once (more slots than a pack with tools in it has): what is in the bank counts too. */
export { REAPER_SCYTHE } from './staff.js';
export const bulkHandOver = (items: readonly { item: string; qty: number }[], stackable: (key: string) => boolean) =>
  items.reduce((a, i) => a + (stackable(i.item) ? 1 : i.qty), 0) > 24;

export { BEFORE_FINALE, CAPE, CAPE_TRIMMED, FINALE_ID, finaleReady } from './finale.js';
export { CHAPTER_END } from './palehythe.js';
export { BOOST_MINUTES, BREWS, HERBS, potionText, type PotionEffect } from './draughtcraft.js';
export { COURT_DEED, COURT_GUIDE, COURT_HINTS, MAX_RENOWN, RENOWN_BY_TIER, deedNeeds, type DeedNeed, type DeedStanding } from './deeds.js';
export { standingRule, starterRenown } from './gate.js';
export * from './beasts.js';
export { EFFECT_TEXT, FINDS, PERK_CAPS, WORK_SETS, type WorkSet, WARE_ART, WARE_SKILL, perkText, wareItems, type Find, type PerkKind } from './wares.js';
export { JEWELS, JEWEL_ART, JEWEL_DROPS, JEWEL_SKILL, type Jewel, type JewelShape, type JewelSource } from './jewels.js';
export { BASELINE, ELEMENTS, FABRICS, HIDES, METALS, TIER_LEVELS, WOODS, scale } from './gear.js';

/**
 * Goods as they come out of the ground, the water or a creature, before anyone has worked them: what bots flood a
 * market with. Arrow shafts count, being logs under another name.
 */
export function rawGoods(game: { items: { key: string; look?: { family: string; piece: string } | undefined }[]; nodes: { product: string }[]; crops: { produce: string }[]; recipes?: { station: string; output?: { item: string } | null | undefined }[] }): ReadonlySet<string> {
  const worked = game.items.filter((i) => i.look && (i.look.piece === 'find' || i.look.piece === 'thread' || i.look.piece === 'shafts' || (i.look.family === 'hide' && i.look.piece === 'material') || i.look.piece === 'meat'));
  // Bars and cooked fish are one click from the raw thing, so they count as raw too.
  const bars = game.items.filter((i) => i.look?.piece === 'bar').map((i) => i.key);
  const cooked = game.recipes?.filter((r) => r.station === 'range_or_fire' || r.station === 'hearth').flatMap((r) => (r.output ? [r.output.item] : [])) ?? [];
  // tamed beasts too: catching them is gathering, and a new account may not pass them on
  return new Set([...game.items.filter((i) => i.look?.piece === 'crate').map((i) => i.key), ...game.nodes.map((n) => n.product), ...game.crops.map((c) => c.produce), 'rough_gem', ...worked.map((i) => i.key), ...bars, ...cooked]);
}
export { UNLOCKS, unlockMap, type Unlock } from './unlocks.js';

export class GameDataError extends Error {}

/** Parses every registry and checks that all cross-references resolve. Throws on any problem. */
/** `more` adds quests beyond the built list: how tests stand in for quests that are not written yet. */
export function loadGameData(more: z.input<typeof Deed>[] = []) {
  const allDeeds = [...rawDeeds, ...more];
  const skills = z.array(Skill).parse(raw.skills);
  /* the last quest and its cape are only in the game once every other quest is */
  const finale = finaleReady(new Set(allDeeds.map((q) => q.id)));
  const items = z.array(Item).parse(finale ? [...raw.items, ...finaleItems] : raw.items);
  for (const i of items) {
    const up = JEWEL_UPGRADES[i.key];
    if (!up) continue;
    if (up.effect) i.effect = up.effect;
    if (up.stats && i.equip) Object.assign(i.equip, up.stats);
  }
  const npcs = z.array(Npc).parse([...raw.npcs, ...bosses]);
  const nodes = z.array(ResourceNode).parse(raw.nodes);
  const recipes = z.array(Recipe).parse(raw.recipes);
  const activities = z.array(SkillActivity).parse(raw.activities);
  const shops = z.array(Shop).parse(raw.shops);
  const achievements = z.array(Achievement).parse(raw.achievements);
  const crops = z.array(Crop).parse(raw.crops);
  const quests = z.array(Quest).parse(raw.quests);
  const taskTemplates = z.array(TaskTemplate).parse(raw.taskTemplates);

  const deeds = z.array(Deed).parse(finale ? [...allDeeds, finaleDeed] : allDeeds)
    // Quest files give the full figure; what is paid and shown is scaled here (balance.ts).
    .map((q) => ({ ...q, reward: { ...q.reward, xp: q.reward.xp.map(([s, x]) => [s, Math.round(x * BALANCE.questXpRate)] as [typeof s, number]) } }));

  const itemMap = new Map(items.map((i) => [i.key, i]));
  // A part-used piece of jewellery (`key~37`, uses.ts) is the same item under its own key; a dull one has no effect.
  const plain = itemMap.get.bind(itemMap), used = new Map<string, (typeof items)[number]>();
  itemMap.get = (key: string) => {
    const direct = plain(key) ?? used.get(key);
    if (direct || typeof key !== 'string' || !partUsed(key)) return direct;
    // A Spoil Key carries the number of what it holds (engine/lootKeyStore.ts).
    if (/^spoil_key~[1-9]\d{0,9}$/.test(key)) {
      const held = { ...plain('spoil_key')!, key };
      used.set(key, held);
      return held;
    }
    const pct = wornPct(key);
    if (pct) {
      const whole = plain(baseKey(key));
      if (!whole || !wearLimit(whole) || pct > 100 || pct % WEAR_STEP) return direct;
      const worn = { ...whole, key, name: `${whole.name} (${pct >= 100 ? 'worn out' : `${pct}% worn`})` };
      used.set(key, worn);
      return worn;
    }
    if (!validUses(key)) return direct;
    const base = plain(baseKey(key))!, left = usesLeft(key)!;
    const piece = { ...base, key, name: left ? `${base.name} (${left} left)` : `${base.name} (dull)`, ...(left ? {} : { effect: undefined, perk: undefined }) };
    used.set(key, piece);
    return piece;
  };
  itemMap.has = (key: string) => itemMap.get(key) !== undefined;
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
  const deedMap = new Map(deeds.map((q) => [q.id, q]));
  dupes(deeds.map((q) => ({ key: q.id })), 'deed');
  for (const q of deeds) {
    for (const id of q.requires.deeds) if (!deedMap.has(id)) problems.push(`deed ${q.id} requires unbuilt deed ${id}`);
    for (const i of q.items) if ('item' in i) need(i.item, `deed ${q.id}`);
    for (const s of q.steps) {
      if (s.check.kind === 'deliver') for (const i of s.check.items) need(i.item, `deed ${q.id}`);
      if (s.check.kind === 'have') problems.push(`deed ${q.id}: hand items over instead of only holding them`);
      if ((s.check.kind === 'talk' || s.check.kind === 'deliver') && !s.check.home) problems.push(`deed ${q.id}: say which settlement's ${s.check.npc}`);
    }
    for (const [item] of q.reward.items) need(item, `deed ${q.id} reward`);
  }
  for (const u of UNLOCKS) {
    if (!deedMap.has(u.deed)) problems.push(`unlock ${u.key} needs unbuilt deed ${u.deed}`);
    if (u.kind === 'claim') need(u.item, `unlock ${u.key}`);
    if (u.kind === 'passage' && !UNLOCKS.some((o) => o.key === u.to)) problems.push(`unlock ${u.key} leads nowhere`);
    if (u.kind === 'station' && !u.as && !recipes.some((r) => r.station === u.key)) problems.push(`unlock ${u.key} has no recipes`);
  }
  for (const t of taskTemplates) if (t.min > t.max) problems.push(`task template ${t.key} has min > max`);
  if (problems.length) throw new GameDataError(problems.join('\n'));

  return { skills, items, itemMap, npcs, nodes, activities, recipes, shops, achievements, crops, cropMap, quests, questMap, taskTemplates, deeds, deedMap, finale } as const;
}
export type GameData = ReturnType<typeof loadGameData>;
export { BELL_ODDS, BLOCK_COST, CONTRACT_DROPS, ELDER_ODDS, MANTLE_LEVEL, MASTERS, MASTER_DROPS, SATCHEL_SIZE, SIGNATURE, SKIP_COST, WARDEN_BOSSES, WARDEN_CREATURES, masterOf, streakMultiplier, targetOf, type Master, type MasterId, type PerkId, type Target } from './wardenry.js';
export { taleUnlocks, taleRecipes } from './unlocks-tales.js';
export * from './charter.js';
