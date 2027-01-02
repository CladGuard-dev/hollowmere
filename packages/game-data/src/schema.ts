import { z } from 'zod';
import { MAX_LEVEL } from '@hollowmere/shared';

export const SkillId = z.enum(['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'farming', 'draughtcraft', 'wardenry', 'taming', 'riding', 'companion']);
export type SkillId = z.infer<typeof SkillId>;
const level = z.number().int().min(1).max(MAX_LEVEL);
const itemKey = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** Where gear is worn: a weapon, the seven armour pieces of a set, a necklace and rings (two are worn at once). */
export const EquipSlot = z.enum(['weapon', 'head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back', 'neck', 'ring']);
export type EquipSlot = z.infer<typeof EquipSlot>;
export const CombatStyle = z.enum(['melee', 'ranged', 'magic']);
export const WeaponType = z.enum(['dagger', 'shortsword', 'longsword', 'mace', 'battleaxe', 'twohander', 'whip', 'axe', 'pickaxe', 'shortbow', 'longbow', 'crossbow', 'staff', 'knife', 'dart', 'scythe']);
export const ToolKind = z.enum(['axe', 'pickaxe', 'harpoon', 'net', 'rod', 'tinderbox', 'hammer', 'knife', 'needle', 'chisel', 'tongs', 'sickle', 'neck_mould', 'ring_mould']);
/** Elements a staff can be socketed with. New ones (void, astral, blood) are added here and nothing else changes. */
export const Element = z.enum(['fire', 'water', 'air', 'earth']);
/** What a piece is made of, so the client can draw it: material family, tier (1-8) and look (light/heavy). */
export const Look = z.object({ family: z.enum(['metal', 'wood', 'hide', 'fabric', 'orb', 'whip', 'misc', 'crown', 'fair', 'magic', 'chronicle', 'relic', 'work', 'reaper']), material: z.string(), tier: z.number().int().min(1).max(8), piece: z.string(), heavy: z.boolean().default(false), great: z.enum(['gale', 'cinder', 'aether']).optional(), dye: z.string().regex(/^#[0-9a-f]{6}$/i).optional() });

export const Skill = z.object({ id: SkillId, name: z.string(), colour: z.string().regex(/^#[0-9a-f]{6}$/i), combat: z.boolean() });
export const Item = z.object({
  key: itemKey,
  name: z.string().min(1),
  value: z.number().int().nonnegative(),
  stackable: z.boolean().default(false),
  tradeable: z.boolean().default(true),
  heal: z.number().int().positive().optional(),
  /** Gathering and crafting tools. `level` is the skill level needed to use it. */
  tool: z.object({ kind: ToolKind, tier: z.number().int().min(0).max(9), level: level.default(1) }).optional(),
  look: Look.optional(),
  /** A line about it, shown when it is examined. */
  note: z.string().optional(),
  /** A worn piece's own effect, and the work set it belongs to (wares.ts). */
  effect: z.string().optional(),
  set: SkillId.optional(),
  /** What a worn piece does for a skill (wares.ts). */
  perk: z.object({ kind: z.enum(['gather', 'burn', 'light', 'yield', 'spare', 'marks', 'tame', 'stamina', 'bond']), skill: SkillId, amount: z.number().positive() }).optional(),
  /** Mount stamina given back when used; how much it helps a tether hold; Companion XP when fed. */
  feed: z.number().int().positive().optional(),
  calm: z.number().positive().optional(),
  treat: z.number().int().positive().optional(),
  /** A draught that lifts one thing for a while (healing ones use `heal`). */
  potion: z.object({ effect: z.enum(['strength', 'defence', 'accuracy', 'arcane', 'gathering', 'tireless', 'braced', 'bloodlust', 'breath', 'mending', 'luck', 'focus']), amount: z.number().int().positive() }).optional(),
  equip: z
    .object({
      slot: EquipSlot,
      /** Renown needed to put it on, on top of the levels. */
      renown: z.number().int().positive().optional(),
      /** Every listed skill must be at or above its level. */
      requires: z.array(z.object({ skill: SkillId, level })).min(1),
      style: CombatStyle.default('melee'),
      accuracy: z.number().default(0),
      strength: z.number().default(0),
      rangedAccuracy: z.number().default(0),
      rangedStrength: z.number().default(0),
      magicAccuracy: z.number().default(0),
      magicDamage: z.number().default(0),
      defence: z.number().default(0),
      magicDefence: z.number().default(0),
      /** Attack range in tiles for bows and staves; melee is 1. */
      range: z.number().int().min(1).max(10).default(1),
      speedTicks: z.number().int().min(2).max(8).optional(),
      weaponType: WeaponType.optional(),
      twoHanded: z.boolean().default(false),
      /** Set on socketed staves: the orb's element, and the basic staff it was made from. */
      element: Element.optional(),
      baseStaff: itemKey.optional(),
    })
    .optional(),
  /** Ammunition: bows shoot arrows, crossbows shoot bolts. Its ranged strength feeds the shot; using it needs the Ranged level. */
  ammo: z.object({ kind: z.enum(['arrow', 'bolt']), rangedStrength: z.number().nonnegative(), level }).optional(),
});
export type Item = z.infer<typeof Item>;

export const DropEntry = z.object({ item: itemKey, chance: z.number().gt(0).lte(1), min: z.number().int().positive(), max: z.number().int().positive() });
export const Npc = z.object({
  key: itemKey,
  name: z.string(),
  combatLevel: z.number().int().positive(),
  hitpoints: z.number().int().positive(),
  attack: z.number().int().nonnegative(),
  defence: z.number().int().nonnegative(),
  maxHit: z.number().int().nonnegative(),
  attackSpeedTicks: z.number().int().min(2).max(10),
  aggressive: z.boolean(),
  respawnTicks: z.number().int().positive(),
  drops: z.array(DropEntry),
  /** How it attacks. Ranged and magic creatures strike from `range` tiles away. */
  attackStyle: z.enum(['melee', 'ranged', 'magic']).default('melee'),
  range: z.number().int().min(1).max(10).default(1),
  /** Elemental staves hit harder against a weakness and softer against a resistance. */
  weakness: Element.optional(),
  resist: Element.optional(),
  /** A quest boss: only someone who has taken this deed on may attack it, and everyone who fought it gets the kill. */
  quest: z.string().optional(),
  /** Ordinary attacks between warned blows. See bosses.ts. */
  slam: z.number().int().positive().optional(),
  /** What a boss says as it turns vicious, near the end. */
  cry: z.string().optional(),
});
export type Npc = z.infer<typeof Npc>;

export const ResourceNode = z.object({
  key: itemKey,
  name: z.string(),
  skill: z.enum(['woodcutting', 'mining', 'fishing', 'crafting', 'draughtcraft']),
  level,
  xp: z.number().positive(),
  product: itemKey,
  /** 'hands' needs no tool (picking flax). */
  tool: z.enum(['axe', 'pickaxe', 'harpoon', 'net', 'rod', 'hands']),
  depleteChance: z.number().min(0).max(1),
  respawnTicks: z.number().int().nonnegative(),
});
export const Recipe = z.object({
  key: itemKey,
  skill: z.enum(['smithing', 'cooking', 'firemaking', 'fletching', 'crafting', 'magic', 'draughtcraft', 'farming']),
  /** Where it is made: 'pack' needs no station, only the tool. 'altar' is an arcane altar for socketing orbs. */
  station: z.enum(['furnace', 'anvil', 'range_or_fire', 'hearth', 'ground', 'pack', 'altar', 'loom', 'shrine', 'hopper', 'tannery', 'bench', 'brine_vat', 'wheel', 'basin', 'soil_bed', 'planer', 'kiln', 'smokehouse', 'basin_recycle', 'charcoal_kiln', 'grinder', 'compost', 'bellows', 'relicforge', 'infernal_basin', 'steam_hammer', 'silk_loom', 'fletch_depot', 'pestle']),
  /** For shrine recipes: which elemental shrine charges it. */
  shrine: Element.optional(),
  level,
  xp: z.number().positive(),
  // `key~0` is a dull piece of jewellery, on its way to be recharged (uses.ts)
  inputs: z.array(z.object({ item: z.string().regex(/^[a-z][a-z0-9_]*(~0)?$/), qty: z.number().int().positive() })).min(1),
  output: z.object({ item: itemKey, qty: z.number().int().positive() }).nullable(),
  tool: z.enum(['hammer', 'tinderbox', 'knife', 'needle', 'chisel', 'tongs', 'sickle', 'neck_mould', 'ring_mould']).optional(),
  /** A saga that must be finished before this can be made. */
  deed: z.string().optional(),
  /** A second saga, where one is not enough. */
  also: z.string().optional(),
  failItem: itemKey.optional(),
  stopFailLevel: level.optional(),
});
export const Shop = z.object({ key: itemKey, name: z.string(), stock: z.array(z.object({ item: itemKey, price: z.number().int().positive() })), buyRate: z.number().min(0).max(1) });

/** An achievement the server can judge from authoritative state: a lifetime counter, a skill level, or the coins held. */
export const AchievementCheck = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stat'), stat: z.string().min(1), gte: z.number().int().positive() }),
  z.object({ kind: z.literal('skill'), gte: z.number().int().positive() }),
  z.object({ kind: z.literal('totalLevel'), gte: z.number().int().positive() }),
  z.object({ kind: z.literal('combatLevel'), gte: z.number().int().positive() }),
  z.object({ kind: z.literal('coins'), gte: z.number().int().positive() }),
]);
export const Achievement = z.object({ key: itemKey, name: z.string(), desc: z.string(), coins: z.number().int().nonnegative(), check: AchievementCheck });
/**
 * The hands-on way of working a resource: what a player gains for minding it, over leaving it to run.
 * A gathering action has to be marked `focused` to use this, and nothing marks one yet: the minigame
 * that will is still to be designed.
 */
export const SkillActivity = z.object({
  node: itemKey,
  /** Multiplies the chance of each attempt: faster gathering. */
  chanceMultiplier: z.number().min(1).max(2),
  /** Multiplies the XP of each find. */
  xpMultiplier: z.number().min(1).max(2),
  /** Chance that a find yields a second item. */
  extraYieldChance: z.number().min(0).max(1),
});
export type SkillActivity = z.infer<typeof SkillActivity>;

/** A plantable crop: sow the seed in a farming patch, wait growMs, harvest the produce. */
export const Crop = z.object({ key: itemKey, name: z.string(), seed: itemKey, produce: itemKey, level, growMs: z.number().int().positive(), xp: z.number().int().positive(), minYield: z.number().int().positive(), maxYield: z.number().int().positive() });

/** How a quest step completes: a lifetime counter reaching a mark, holding items, talking to someone, or handing items over. */
export const QuestCheck = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stat'), stat: z.string(), gte: z.number().int().positive() }),
  z.object({ kind: z.literal('have'), item: itemKey, qty: z.number().int().positive() }),
  z.object({ kind: z.literal('wear'), item: itemKey }),
  z.object({ kind: z.literal('talk'), npc: z.string(), home: z.string().optional() }),
  z.object({ kind: z.literal('deliver'), npc: z.string(), home: z.string().optional(), items: z.array(z.object({ item: itemKey, qty: z.number().int().positive() })).min(1) }),
]);
export const QuestReward = z.object({ coins: z.number().int().nonnegative().default(0), xp: z.number().int().nonnegative().default(0), skill: SkillId.optional(), favour: z.number().int().nonnegative().default(0), items: z.array(z.tuple([itemKey, z.number().int().positive()])).default([]) });
export const QuestStep = z.object({ text: z.string(), chapter: z.string().optional(), check: QuestCheck, lines: z.array(z.string()).default([]), reward: QuestReward.optional() });
export const Quest = z.object({ key: itemKey, name: z.string(), steps: z.array(QuestStep).min(1) });

/* ----- Deeds: the quests that give Renown. ----- */
export const DeedTier = z.enum(['errand', 'tale', 'saga']);
const Who = z.object({ npc: z.string(), home: z.string() });
export const DeedStep = z.object({ text: z.string(), check: QuestCheck, lines: z.array(z.string()).default([]) });
export const Deed = z.object({
  /** The number in the design spec (E02, T14, S05). Saved against characters, so never reuse or change one. */
  id: z.string().regex(/^[ETS]\d\d$/),
  name: z.string(),
  tier: DeedTier,
  /** Who offers it: the NPC kind and the settlement they stand in. */
  giver: Who,
  /** Said when the deed is offered. */
  offer: z.array(z.string()).min(1),
  requires: z.object({ skills: z.array(z.tuple([SkillId, level])).default([]), combat: z.number().int().positive().optional(), deeds: z.array(z.string()).default([]), renown: z.number().int().nonnegative().default(0) }).default({}),
  /** What to bring, for the journal's ticks. `tool` is any tool of that kind; `item` is that item. */
  items: z.array(z.union([z.object({ item: itemKey, qty: z.number().int().positive().default(1) }), z.object({ tool: ToolKind, label: z.string() })])).default([]),
  steps: z.array(DeedStep).min(1),
  reward: z.object({ xp: z.array(z.tuple([SkillId, z.number().int().positive()])).default([]), coins: z.number().int().nonnegative().default(0), items: z.array(z.tuple([itemKey, z.number().int().positive()])).default([]) }),
});
export type Deed = z.infer<typeof Deed>;
/** A task-board template: the server rolls a target count and watches the same lifetime counters. */
export const TaskTemplate = z.object({ key: itemKey, stat: z.string(), text: z.string(), min: z.number().int().positive(), max: z.number().int().positive(), skill: SkillId, coinsPer: z.number().int().nonnegative(), xpPer: z.number().int().nonnegative(), favour: z.number().int().nonnegative() });
export type Achievement = z.infer<typeof Achievement>;
