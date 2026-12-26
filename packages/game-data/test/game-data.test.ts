import { describe, expect, it } from 'vitest';
import { loadGameData, CONTRACT_DROPS, FINDS } from '../src/index.js';
import { BASELINE, FABRICS, HIDES, METALS, TIER_LEVELS, WOODS, scale } from '../src/gear.js';
import { showStat , maxHit, swingScale, BALANCE } from '@hollowmere/shared';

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
    METALS.forEach((m, i) => expect(it_(`${m.k}_shortsword`).equip!.accuracy).toBeCloseTo(scale(BASELINE.shortsword.accuracy, i + 1), 2));
    expect(it_('voidalloy_shortsword').equip!.accuracy).toBe(19.49);
  });
  it('makes every combat stat on every piece 10% better than the tier below, with no flat tiers', () => {
    const stats = ['accuracy', 'strength', 'rangedAccuracy', 'rangedStrength', 'magicAccuracy', 'magicDamage', 'defence', 'magicDefence'] as const;
    const lines = new Map<string, number[]>();
    for (const i of d.items) {
      if (!i.look || !['metal', 'wood', 'hide', 'fabric'].includes(i.look.family) || !(i.equip || i.ammo) || !i.key.startsWith(i.look.material + '_')) continue;
      const values: [string, number][] = i.ammo ? [['ammo', i.ammo.rangedStrength]] : stats.map((s) => [s, i.equip![s]]);
      for (const [stat, v] of values) {
        if (!v) continue;
        const line = `${i.look.family} ${i.key.slice(i.look.material.length)} ${stat}`;
        (lines.get(line) ?? lines.set(line, []).get(line)!)[i.look.tier - 1] = v;
      }
    }
    expect(lines.size).toBeGreaterThan(80);
    for (const [line, v] of lines) {
      expect(v.filter(Boolean).length, line).toBe(8);
      // 10% up on the tier below, give or take the second decimal; and never flat.
      for (let t = 1; t < 8; t++) expect(Math.abs(v[t]! - v[t - 1]! * 1.1), `${line}, tier ${t + 1}`).toBeLessThan(0.011), expect(v[t]!, `${line}, tier ${t + 1}`).toBeGreaterThan(v[t - 1]!);
    }
  });
  it('shows each tier of a piece as different from the tier below, at one decimal', () => {
    const shown = (i: (typeof d.items)[number]) => JSON.stringify(i.ammo ? showStat(i.ammo.rangedStrength) : ['accuracy', 'strength', 'rangedAccuracy', 'rangedStrength', 'magicAccuracy', 'magicDamage', 'defence', 'magicDefence'].map((s) => showStat(i.equip![s as 'defence'])));
    const before = new Map<string, string>();
    for (const i of d.items.filter((x) => x.look && ['metal', 'wood', 'hide', 'fabric'].includes(x.look.family) && (x.equip || x.ammo) && x.key.startsWith(x.look.material + '_')).sort((a, b) => a.look!.tier - b.look!.tier)) {
      const line = `${i.look!.family} ${i.key.slice(i.look!.material.length)}`;
      expect(shown(i), i.key).not.toBe(before.get(line));
      before.set(line, shown(i));
    }
  });
  it('has a rod for every tier, and fish between tunny and void eel that can be caught, cooked and eaten', () => {
    WOODS.forEach((w, i) => {
      expect(it_(`${w.k}_rod`).tool).toEqual({ kind: 'rod', tier: i + 1, level: TIER_LEVELS[i] });
      expect(d.recipes.find((r) => r.output?.item === `${w.k}_rod`)?.inputs).toEqual([{ item: `${w.k}_logs`, qty: 2 }]);
    });
    for (const [node, cooked, level] of [['gravecarp_pool', 'gravecarp', 40], ['sturgeon_run', 'sturgeon', 50]] as const) {
      const n = d.nodes.find((x) => x.key === node)!;
      expect(n).toMatchObject({ level, tool: 'rod' });
      expect(d.recipes.find((r) => r.output?.item === cooked)).toMatchObject({ level, station: 'range_or_fire', inputs: [{ item: n.product, qty: 1 }] });
      expect(it_(cooked).heal!).toBeGreaterThan(it_('tunny').heal!);
      expect(it_(cooked).heal!).toBeLessThan(it_('void_eel').heal!);
    }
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
    for (const r of d.recipes.filter((r) => r.skill === 'crafting' && r.station === 'pack' && r.output!.item !== 'blank_orb')) expect(r.tool).toBe(['neck', 'ring'].includes(it_(r.output!.item).equip?.slot ?? '') ? 'chisel' : 'needle');
  });
  it('tiers gathering tools on the same metals and levels', () => {
    METALS.forEach((m, i) => {
      expect(it_(`${m.k}_axe`).tool).toEqual({ kind: 'axe', tier: i + 1, level: TIER_LEVELS[i] });
      expect(it_(`${m.k}_harpoon`).tool!.kind).toBe('harpoon');
    });
  });

  it('has four whips, at levels 60, 75, 90 and 99, that no creature drops whole', () => {
    const whips = d.items.filter((i) => i.equip?.weaponType === 'whip');
    expect(whips.map((i) => i.equip!.requires.map((q) => `${q.skill} ${q.level}`).join())).toEqual([60, 75, 90, 99].map((l) => `attack ${l},strength ${l}`));
    whips.forEach((w, i) => {
      expect(w.equip!.twoHanded).toBe(false);
      expect(d.npcs.some((n) => n.drops.some((x) => x.item === w.key))).toBe(false);
      expect(w.tradeable).toBe(true);
      if (i) expect(w.equip!.strength).toBeGreaterThan(whips[i - 1]!.equip!.strength);
    });
    // better than any other one-handed weapon, but a two-hander of its tier still does more over time
    const rate = (k: string) => { const e = it_(k).equip!; return Math.round(maxHit(75, e.strength!) * swingScale(e.speedTicks!)) / e.speedTicks!; };
    for (const k of ['dagger', 'shortsword', 'longsword', 'mace']) expect(rate('blightthorn_whip')).toBeGreaterThan(rate(`voidalloy_${k}`));
    expect(rate('blightthorn_whip')).toBeLessThan(rate('voidalloy_twohander'));
  });
  // What can be had: gathered (mining also turns up rough gems), farmed, dropped or sold in a shop, then
  // whatever can be made from those.
  const gathered = new Set([...d.nodes.map((n) => n.product), 'rough_gem']);
  const obtainable = () => {
    // a monster trophy is left by contract kills (engine/wardenry.ts), not by any creature's own table; finds turn up while gathering
    const have = new Set([...gathered, 'monster_trophy', ...FINDS.map((f) => f.item), ...Object.values(CONTRACT_DROPS).flatMap((l) => l.map((x) => x.item)), ...d.crops.map((c) => c.produce), ...d.npcs.flatMap((n) => n.drops.map((x) => x.item)), ...d.shops.flatMap((s) => s.stock.map((e) => e.item)), ...d.deeds.flatMap((q) => q.reward.items.map(([k]) => k))]);
    for (let size = 0; size !== have.size; ) {
      size = have.size;
      for (const r of d.recipes) if (r.output && r.inputs.every((i) => have.has(i.item))) have.add(r.output.item);
    }
    return have;
  };

  it('gives every material a source in the game', () => {
    const have = obtainable();
    for (const i of d.items.filter((i) => i.look && ['logs', 'bar', 'ore', 'material', 'thread', 'orb', 'component'].includes(i.look.piece))) expect(have.has(i.key), i.key).toBe(true);
    for (const r of d.recipes) for (const i of r.inputs) expect(have.has(i.item.replace('~0', '')), `${r.key}: ${i.item}`).toBe(true);
    // and every ore and wood has a node to gather from
    for (const k of [...WOODS.map((w) => `${w.k}_logs`), 'tin_ore', 'copper_ore', 'iron_ore', 'coal', 'cobalt_ore', 'gold_ore', 'gloomstone_ore', 'void_shard', 'linen_thread']) expect(gathered.has(k), k).toBe(true);
  });

  it('lets no monster drop a gathered raw material, and keeps gems a rare treat', () => {
    // Hides, pelts, wool and the other threads have no node or crop: creatures are where they are gathered.
    const raw = new Set([...d.nodes.map((n) => n.product), ...d.crops.flatMap((c) => [c.produce, c.seed])]);
    for (const n of d.npcs) for (const x of n.drops) {
      expect(raw.has(x.item), `${n.key} drops ${x.item}`).toBe(false);
      if (x.item === 'rough_gem') expect(x.chance, n.key).toBeLessThanOrEqual(1 / 200);
      // a little food at most: Cooking stays the way to fill a pack with it
      if (it_(x.item).heal) expect(x.chance * (x.min + x.max) / 2, `${n.key} ${x.item}`).toBeLessThanOrEqual(0.2);
    }
  });

  it('keeps the average value of a kill where it was when monsters dropped raw materials', () => {
    // coins' worth per kill before the change, from the item values of the time (docs/DROPS.md); contract creatures at what they launched with
    const BEFORE: Record<string, number> = { mudling: 7.4, thornwolf: 35, cave_grub: 37.7, duskbear: 102.5, stone_warden: 415, sheep: 12, boar: 24.3, weavespider: 82.6, basilisk: 121.5, rune_moth: 118.5, wyvern: 173, aether_wisp: 155.3, shadow_stalker: 207.1, wraith: 214.6, gloomdrake: 369.4, void_beast: 635, field_rat: 5, moss_sprite: 10.4, crypt_shambler: 39.4, quarry_golem: 68.4, crag_falcon: 91, deepwild_poacher: 142.1, courtyard_rat: 3.5, cellar_rat: 14, sporeling: 86.4, bog_leech: 94.4, bog_horror: 137.4, bog_wyrm: 185.4, gloomdrake_hatchling: 238.2, pebblecross_wraith: 957.4, deepwild_gloomdrake: 1687.4, void_ravager: 2124.4,
      // the Sanctum: guardians pay coins and now and then a hilt or their own armour
      aurelia: 3556, vaelen: 3556, caelor: 3088, solari_zealot: 80, umbral_zealot: 80, tempest_zealot: 80,
      // the tameable herds, at what they launched with
      // Palehythe, at what it launched with
      tallow_drowned: 192, wick_crawler: 259.5, blank_townsman: 228, ledger_hound: 266, pumice_scribe: 288, erased_shade: 320,
      moor_mule: 7.5, ashen_fox: 10.5, glow_moth: 13.5, fernwick_stag: 52.5, bog_strider: 72, cinder_hound: 94.8 };
    for (const n of d.npcs) {
      const value = n.drops.reduce((a, x) => a + x.chance * (x.min + x.max) / 2 * it_(x.item).value, 0);
      // A quest boss stays killable once its quest is done, so it may never pay better than the hardest ordinary creature.
      if (n.quest) { expect(value, n.key).toBeLessThanOrEqual(BEFORE.void_beast!); continue; }
      // a creature added later has no line here: give it one
      expect(Math.abs(value / BEFORE[n.key]! - 1), `${n.key}: ${value.toFixed(1)}`).toBeLessThanOrEqual(0.03);
    }
  });

  it('has each whip made by a player from a dropped component and the goods of two skills', () => {
    const have = obtainable();
    const PARTS = { bonespine: ['wraith', 400], blightthorn: ['gloomdrake', 600], riftfang: ['void_beast', 900], stormrune: ['void_beast', 2500] } as const;
    for (const [k, [npc, odds]] of Object.entries(PARTS)) {
      const whip = it_(`${k}_whip`), made = d.recipes.filter((r) => r.output?.item === whip.key);
      expect(made).toHaveLength(1);
      const r = made[0]!;
      const part = r.inputs.map((i) => it_(i.item)).find((i) => i.look?.piece === 'component')!;
      expect(part.tradeable).toBe(true);
      expect(d.npcs.flatMap((n) => n.drops.filter((x) => x.item === part.key).map((x) => [n.key, Math.round(1 / x.chance)]))).toEqual([[npc, odds]]);
      expect(['crafting', 'smithing']).toContain(r.skill);
      expect(r.level).toBeLessThanOrEqual(whip.equip!.requires[0]!.level);
      // the other goods are made or gathered with at least two different skills
      const skillsOf = new Set(r.inputs.flatMap((i) => [d.recipes.find((x) => x.output?.item === i.item)?.skill, d.nodes.find((x) => x.product === i.item)?.skill]).filter(Boolean));
      expect(skillsOf.size, r.key).toBeGreaterThanOrEqual(2);
      // it all fits in one pack with the tool
      expect(r.inputs.reduce((a, i) => a + (it_(i.item).stackable ? 1 : i.qty), 0)).toBeLessThanOrEqual(27);
      // making one creates no coin: the whip is worth what went into it, near enough
      const cost = r.inputs.reduce((a, i) => a + it_(i.item).value * i.qty, 0);
      expect(cost / whip.value, r.key).toBeGreaterThan(0.97);
      expect(cost / whip.value, r.key).toBeLessThan(1.03);
      expect(have.has(whip.key)).toBe(true);
    }
  });
});

describe('nothing a quest opens can be looped', () => {
  const data = loadGameData();
  const value = (k: string) => data.items.find((i) => i.key === k)!.value;
  const recipe = (k: string) => data.recipes.find((r) => r.key === k)!;

  it('gives back no more seed than the crop took to grow', () => {
    const sowing = data.recipes.filter((r) => r.station === 'soil_bed' || r.station === 'compost');
    expect(sowing).toHaveLength(data.crops.length);
    for (const r of sowing) {
      const crop = data.crops.find((c) => c.seed === r.output!.item)!;
      // one seed grows at most maxYield, which must buy back no more than that one seed
      expect(r.inputs[0]!.qty, r.key).toBeGreaterThanOrEqual(crop.maxYield * r.output!.qty);
      expect(r.xp, r.key).toBeLessThanOrEqual(1);
    }
  });

  it('loses metal every time a blade is forged and melted', () => {
    for (const r of data.recipes.filter((x) => x.station === 'basin_recycle')) {
      const forge = recipe(`forge_${r.inputs[0]!.item}`);
      expect(forge.inputs[0]!.item, r.key).toBe(r.output!.item);
      expect(r.output!.qty, r.key).toBeLessThan(r.inputs[0]!.qty * forge.inputs[0]!.qty);
      expect(r.xp, r.key).toBeLessThanOrEqual(1);
    }
  });

  it('never makes the kiln, charcoal, grinder or forge worth more than what went in', () => {
    for (const r of data.recipes.filter((x) => ['kiln', 'charcoal_kiln', 'grinder', 'bellows'].includes(x.station))) {
      // a bar is worth a little more than its ore and coal (balance.ts); nothing else gains
      const markup = data.items.find((i) => i.key === r.output!.item)!.look?.piece === 'bar' ? BALANCE.barMarkup : 1;
      expect(value(r.output!.item) * r.output!.qty, r.key).toBeLessThanOrEqual(Math.ceil(markup * r.inputs.reduce((a, i) => a + value(i.item) * i.qty, 0)));
    }
  });

  it('has no chain of recipes and crops that ends with more than it began with', () => {
    const edges = [
      ...data.recipes.flatMap((r) => (r.output ? r.inputs.map((i) => ({ from: i.item, to: r.output!.item, gain: r.output!.qty / i.qty })) : [])),
      ...data.crops.map((c) => ({ from: c.seed, to: c.produce, gain: c.maxYield })),
    ];
    const gaining: string[] = [];
    const walk = (start: string, at: string, gain: number, path: string[]) => {
      for (const e of edges) {
        if (e.from !== at) continue;
        // breaking even is allowed only for farming, where the crop's own wait is the limit
        const farmed = [...path, e.to].some((x) => data.crops.some((c) => c.seed === x));
        if (e.to === start) { if (gain * e.gain > 1 + 1e-9 || (!farmed && gain * e.gain > 1 - 1e-9)) gaining.push([...path, e.to].join(' > ')); }
        else if (!path.includes(e.to) && path.length < 5) walk(start, e.to, gain * e.gain, [...path, e.to]);
      }
    };
    for (const from of new Set(edges.map((e) => e.from))) walk(from, from, 1, [from]);
    expect(gaining).toEqual([]);
  });
});

describe('the workplaces the tales and sagas open', () => {
  const data = loadGameData();
  const opened = data.recipes.filter((r) => ['infernal_basin', 'steam_hammer', 'silk_loom', 'fletch_depot'].includes(r.station));
  const usual = (item: string) => data.recipes.find((r) => r.output?.item === item && ['furnace', 'loom', 'pack'].includes(r.station))!;

  it('never teaches more for each thing made than the ordinary way', () => {
    expect(opened.length).toBeGreaterThan(0);
    for (const r of opened) {
      const u = usual(r.output!.item);
      expect(r.xp / r.output!.qty, r.key).toBeLessThanOrEqual(u.xp / u.output!.qty);
    }
  });

  it('smelts in bulk at the furnace price, so no ore or coal is saved', () => {
    for (const r of opened.filter((r) => r.skill === 'smithing')) {
      const u = usual(r.output!.item);
      expect(r.inputs, r.key).toEqual(u.inputs.map((i) => ({ item: i.item, qty: i.qty * r.output!.qty })));
    }
  });
});
