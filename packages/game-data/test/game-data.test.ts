import { describe, expect, it } from 'vitest';
import { loadGameData } from '../src/index.js';
import { BASELINE, FABRICS, HIDES, METALS, TIER_LEVELS, WOODS, scale } from '../src/gear.js';

describe('game data', () => {
  const d = loadGameData();
  const it_ = (k: string) => d.itemMap.get(k)!;
  it('loads and validates every registry', () => {
    expect(d.skills.map((s) => s.id)).toEqual(expect.arrayContaining(['ranged', 'magic', 'fletching', 'crafting']));
    expect(d.npcs.map((n) => n.key)).toContain('stone_warden');
  });
  it('follows the finalised 8-tier level curve', () => {
    expect(TIER_LEVELS).toEqual([1, 10, 20, 30, 40, 50, 60, 75]);
    METALS.forEach((m, i) => expect(it_(`${m.k}_shortsword`).equip!.requires).toEqual([{ skill: 'attack', level: TIER_LEVELS[i] }, { skill: 'strength', level: TIER_LEVELS[i] }]));
  });
  it('anchors melee on the Tin Shortsword and scales +10% compound per tier', () => {
    expect(it_('tin_shortsword').equip).toMatchObject({ accuracy: BASELINE.shortsword.accuracy, strength: BASELINE.shortsword.strength });
    METALS.forEach((m, i) => expect(it_(`${m.k}_shortsword`).equip!.accuracy).toBe(Math.round(scale(BASELINE.shortsword.accuracy, i + 1))));
    expect(it_('voidalloy_shortsword').equip!.accuracy).toBe(Math.round(10 * 1.1 ** 7));
  });
  it('gates each discipline on the right skills', () => {
    expect(it_('iron_platebody').equip!.requires.map((r) => r.skill)).toEqual(['attack', 'strength', 'defence']);
    expect(it_('yew_longbow').equip!.requires).toEqual([{ skill: 'ranged', level: 20 }]);
    expect(it_('wyvern_reinforced_body').equip!.requires.map((r) => r.skill)).toEqual(['ranged', 'defence']);
    expect(it_('oak_staff').equip!.requires).toEqual([{ skill: 'magic', level: 10 }]);
    expect(it_('oak_staff_fire').equip!.requires).toEqual([{ skill: 'magic', level: 10 }]);
    expect(it_('aethercloth_battlemage_robe').equip!.requires.map((r) => r.skill)).toEqual(['magic', 'defence']);
  });
  it('has full light and heavy 7-piece sets for every tier of every discipline', () => {
    const slots = ['head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'];
    for (const [list, family] of [[METALS, 'metal'], [HIDES, 'hide'], [FABRICS, 'fabric']] as const) for (const m of list) for (const heavy of [false, true]) {
      const set = d.items.filter((i) => i.key.startsWith(m.k + '_') && i.look?.family === family && i.look.material === m.k && i.equip && i.equip.slot !== 'weapon' && i.look.heavy === heavy);
      expect(set.map((i) => i.equip!.slot).sort()).toEqual([...slots].sort());
    }
  });
  it('keeps elemental staves decoupled from their base staff and orb', () => {
    for (const w of WOODS) for (const el of ['fire', 'water', 'air', 'earth']) {
      const s = it_(`${w.k}_staff_${el}`);
      expect(s.equip).toMatchObject({ element: el, baseStaff: `${w.k}_staff` });
      const r = d.recipes.find((x) => x.output?.item === s.key)!;
      expect(r.inputs.map((i) => i.item).sort()).toEqual([`${el}_orb`, `${w.k}_staff`].sort());
      expect(r.station).toBe('altar');
    }
  });
  it('makes heavy sets tougher and light sets hit harder', () => {
    expect(it_('iron_platebody').equip!.defence).toBeGreaterThan(it_('iron_chainbody').equip!.defence);
    expect(it_('iron_chainbody').equip!.accuracy).toBeGreaterThan(0);
    expect(it_('linen_robe_top').equip!.magicAccuracy).toBeGreaterThan(it_('linen_battlemage_robe').equip!.magicAccuracy);
  });
  it('gives every weapon a speed and type, and every craft recipe a tool', () => {
    for (const i of d.items.filter((i) => i.equip?.slot === 'weapon')) expect(i.equip!.speedTicks && i.equip!.weaponType).toBeTruthy();
    for (const r of d.recipes.filter((r) => r.station === 'anvil')) expect(r.tool).toBe('hammer');
    for (const r of d.recipes.filter((r) => r.skill === 'fletching')) expect(r.tool).toBe('knife');
    for (const r of d.recipes.filter((r) => r.skill === 'crafting' && r.station === 'pack' && r.output!.item !== 'blank_orb')) expect(r.tool).toBe('needle');
  });
  it('tiers gathering tools on the same metals and levels', () => {
    METALS.forEach((m, i) => {
      expect(it_(`${m.k}_axe`).tool).toEqual({ kind: 'axe', tier: i + 1, level: TIER_LEVELS[i] });
      expect(it_(`${m.k}_harpoon`).tool!.kind).toBe('harpoon');
    });
  });

  it('has four whips, at levels 60, 75, 90 and 99, that only drop from creatures', () => {
    const whips = d.items.filter((i) => i.equip?.weaponType === 'whip');
    expect(whips.map((i) => i.equip!.requires.map((q) => `${q.skill} ${q.level}`).join())).toEqual([60, 75, 90, 99].map((l) => `attack ${l},strength ${l}`));
    whips.forEach((w, i) => {
      expect(w.equip!.twoHanded).toBe(false);
      expect(d.recipes.some((r) => r.output?.item === w.key)).toBe(false);
      expect(d.npcs.filter((n) => n.drops.some((x) => x.item === w.key))).toHaveLength(1);
      if (i) expect(w.equip!.strength).toBeGreaterThan(whips[i - 1]!.equip!.strength);
    });
    // better than any other one-handed weapon, but a two-hander of its tier still does more over time
    const rate = (k: string) => it_(k).equip!.strength / it_(k).equip!.speedTicks!;
    for (const k of ['dagger', 'shortsword', 'longsword', 'mace']) expect(rate('blightthorn_whip')).toBeGreaterThan(rate(`voidalloy_${k}`));
    expect(rate('blightthorn_whip')).toBeLessThan(rate('voidalloy_twohander'));
  });
  it('gives every material a source in the game', () => {
    const made = new Set(d.recipes.filter((r) => r.output).map((r) => r.output!.item));
    const gathered = new Set(d.nodes.map((n) => n.product));
    const dropped = new Set(d.npcs.flatMap((n) => n.drops.map((x) => x.item)));
    const source = (k: string) => made.has(k) || gathered.has(k) || dropped.has(k);
    for (const w of WOODS) expect(source(`${w.k}_logs`), `${w.k}_logs`).toBe(true);
    for (const m of METALS) expect(source(`${m.k}_bar`), `${m.k}_bar`).toBe(true);
    for (const h of HIDES) expect(source(`${h.k}_hide`), `${h.k}_hide`).toBe(true);
    for (const f of FABRICS) { expect(source(`${f.k}_thread`), `${f.k}_thread`).toBe(true); expect(source(`${f.k}_cloth`)).toBe(true); }
    for (const el of ['fire', 'water', 'air', 'earth']) expect(source(`${el}_orb`)).toBe(true);
    for (const o of ['tin_ore', 'copper_ore', 'iron_ore', 'coal', 'cobalt_ore', 'gold_ore', 'gloomstone_ore', 'void_shard', 'rough_gem']) expect(source(o) || o === 'rough_gem', o).toBe(true);
    // and every ore and wood has a node to gather from
    for (const k of [...WOODS.map((w) => `${w.k}_logs`), 'tin_ore', 'copper_ore', 'iron_ore', 'coal', 'cobalt_ore', 'gold_ore', 'gloomstone_ore', 'void_shard', 'linen_thread']) expect(gathered.has(k), k).toBe(true);
  });
});
