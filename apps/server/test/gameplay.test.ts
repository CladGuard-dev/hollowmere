import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { COURT_DEED, loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, VIEW_DISTANCE, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, courtyardOf } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import * as L from '../src/items/logic.js';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay, GROUND_PRIVATE_TICKS, GROUND_PUBLIC_TICKS } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';
import { BALANCE, xpRate } from '@hollowmere/shared';

// making takes time in the game (balance.ts); these tests are about what is made, not how long it takes
BALANCE.makeTicks = 0;

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let roll = 0.25;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0.25;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], hp = 10, mode: 'wayfarer' | 'lone_hearth' | 'emberbound' = 'wayfarer') {
  const tag = `g${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, mode);
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const has = (item: string) => (last('items')?.inv ?? []).filter((s) => s[1] === item).reduce((a, s) => a + s[2], 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  return { p, got, last, has, said };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
/** A world object of the given kind with a walkable tile beside it. */
function besideObject(match: (t: string, k?: string) => boolean) {
  // Ring by ring out from the starting village, where no aggressive monsters live.
  const { x: sx, y: sy } = world.spawn;
  for (let r = 0; r < Math.max(world.W, world.H); r++) for (let y = sy - r; y <= sy + r; y++) for (let x = sx - r; x <= sx + r; x += Math.abs(y - sy) === r ? 1 : 2 * r) {
    const o = world.object(x, y);
    if (!o || !match(o.t, o.k)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: y * world.W + x, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('no such object');
}
function emptyGround() {
  const s = world.spawn;
  const altarNear = (x: number, y: number) => [-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((j) => world.object(x + i, y + j)?.t === 'altar'));
  const path = world.findPath(s.x, s.y, (x, y) => world.passable(x, y) && Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) >= 3 && !altarNear(x, y), 5000)!;
  const k = path.at(-1)!;
  return { x: k % world.W, y: Math.floor(k / world.W) };
}

describe('gathering', () => {
  it('chops pine logs with a hatchet and earns woodcutting xp', async () => {
    const t = besideObject((a, b) => a === 'tree' && b === 'ash');
    const pl = await spawnPlayer(t.stand, [['tin_axe', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(9);
    expect(pl.has('ash_logs')).toBeGreaterThanOrEqual(1);
    expect(pl.said(/swing your axe/)).toBe(true);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'woodcutting' && x.gained === 25)).toBe(true);
  });
  it('pays the hands-on figures only to a focused action', async () => {
    roll = 0.05;
    gp = new Gameplay(engine, items, { ...data, activities: [{ node: 'tin_rock', chanceMultiplier: 1.25, xpMultiplier: 1.2, extraYieldChance: 0.1 }] }, () => roll);
    engine.hooks = gp;
    const t = besideObject((a, b) => a === 'rock' && b === 'tin');
    const pl = await spawnPlayer(t.stand, [['tin_pickaxe', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    (gp.data.get(pl.p.id)!.action as { focused?: boolean }).focused = true;
    await run(5);
    expect(pl.has('tin_ore')).toBe(2);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'mining' && x.gained === 20)).toBe(true);
  });
  it('keeps a better rod for those with the Fishing level for it', async () => {
    const pl = await spawnPlayer(world.spawn, [['oak_rod', 1]]);
    const d = gp.data.get(pl.p.id)!;
    const inUse = () => (gp as unknown as { toolInUse(x: typeof d, kind: string): string | null }).toolInUse(d, 'rod');
    expect(inUse()).toBe('fishing_rod');
    d.xp.fishing = xpForLevel(10);
    expect(inUse()).toBe('oak_rod');
  });
  it('refuses without the right tool', async () => {
    const t = besideObject((a, b) => a === 'rock' && b === 'tin');
    const pl = await spawnPlayer(t.stand, []);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(2);
    expect(pl.said(/need a pickaxe/)).toBe(true);
    expect(pl.has('tin_ore')).toBe(0);
  });
  it('depletes a rock, tells nearby players and brings it back later', async () => {
    roll = 0.1;
    const t = besideObject((a, b) => a === 'rock' && b === 'tin');
    const pl = await spawnPlayer(t.stand, [['tin_pickaxe', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(5);
    expect(pl.has('tin_ore')).toBe(1);
    expect(pl.got.some((x) => x.t === 'objects' && x.changes.some(([i, s]) => i === t.tile && s === 'depleted'))).toBe(true);
    await run(data.nodes.find((x) => x.key === 'tin_rock')!.respawnTicks + 1);
    expect(pl.got.some((x) => x.t === 'objects' && x.changes.some(([i, s]) => i === t.tile && s === 'ready'))).toBe(true);
  });
  it('starts counting when the player gets there, not when they tapped', async () => {
    roll = 0.1;
    const t = besideObject((a, b) => a === 'rock' && b === 'tin');
    const from = world.findPath(t.stand.x, t.stand.y, (x, y) => world.passable(x, y) && Math.max(Math.abs(x - t.stand.x), Math.abs(y - t.stand.y)) === 7, 5000)!.at(-1)!;
    const pl = await spawnPlayer({ x: from % world.W, y: Math.floor(from / world.W) }, [['tin_pickaxe', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    let arrived = 0;
    for (let i = 0; i < 40 && !arrived; i++) { await run(1); if (!pl.p.path.length) arrived = engine.tick; }
    expect(arrived).toBeGreaterThan(0);
    await run(3);
    expect(pl.has('tin_ore')).toBe(0);
    await run(3);
    expect(pl.has('tin_ore')).toBe(1);
  });
  it('tells the player and those watching who is at work, with what, and when they stop', async () => {
    const t = besideObject((a, b) => a === 'tree' && b === 'ash');
    const pl = await spawnPlayer(t.stand, [['tin_axe', 1]]);
    const near = await spawnPlayer(t.stand, []);
    await run(2);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(9);
    const work = { t: 'work', id: pl.p.id, skill: 'woodcutting', tool: 'tin_axe', x: t.tile % world.W, y: Math.floor(t.tile / world.W) };
    for (const who of [pl, near]) {
      expect(who.got.filter((x) => x.t === 'work' && x.id === pl.p.id)).toEqual([work]);
      expect(who.got.some((x) => x.t === 'worked' && x.id === pl.p.id)).toBe(true);
    }
    const late = await spawnPlayer(t.stand, []);
    await run(2);
    expect(late.got.filter((x) => x.t === 'work')).toEqual([work]);
    gp.data.get(pl.p.id)!.action = null;
    await run(1);
    for (const who of [pl, near, late]) expect(who.got.filter((x) => x.t === 'work').at(-1)).toMatchObject({ id: pl.p.id, skill: null });
  });
  it('lets an axe or pickaxe be wielded by those skilled enough, and works with the one in hand', async () => {
    const t = besideObject((a, b) => a === 'tree' && b === 'ash');
    const pl = await spawnPlayer(t.stand, [['tin_axe', 1], ['voidalloy_pickaxe', 1]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await run(1);
    expect(gp.data.get(pl.p.id)!.inv.equipment[0]?.item).toBe('tin_axe');
    gp.handle(pl.p, { t: 'item', seq: 2, slot: 1, action: 'equip' });
    await run(1);
    expect(pl.said(/need Mining 75/)).toBe(true);
    gp.handle(pl.p, { t: 'interact', seq: 3, objectId: t.tile, option: 0 });
    await run(9);
    expect(pl.has('ash_logs')).toBeGreaterThanOrEqual(1);
  });
  it('fishes minnows with a net', async () => {
    const t = besideObject((a, b) => a === 'spot' && b === 'minnow');
    const pl = await spawnPlayer(t.stand, [['small_net', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(11);
    expect(pl.has('raw_minnow')).toBeGreaterThanOrEqual(1);
  });
});

describe('processing', () => {
  it('lights a fire with a tinderbox and cooks on it', async () => {
    roll = 0.01;
    const spot = emptyGround();
    const pl = await spawnPlayer(spot, [['tinderbox', 1], ['ash_logs', 1], ['raw_minnow', 1]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 1, action: 'light' });
    await run(4);
    const fireTile = spot.y * world.W + spot.x;
    expect(gp.fires.has(fireTile)).toBe(true);
    expect(pl.has('ash_logs')).toBe(0);
    pl.p.x += world.passable(spot.x + 1, spot.y) ? 1 : -1;
    gp.handle(pl.p, { t: 'interact', seq: 2, objectId: fireTile, option: 0 });
    await run(5);
    expect(pl.has('minnow') + pl.has('burnt_fish')).toBe(1);
  });
  it('smelts ore at a furnace and forges a dagger at the anvil with a hammer', async () => {
    const f = besideObject((a) => a === 'furnace');
    const pl = await spawnPlayer(f.stand, [['tin_ore', 1], ['hammer', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: f.tile, option: 0 });
    await run(5);
    expect(pl.has('tin_bar')).toBe(1);
    const a = besideObject((t) => t === 'anvil');
    pl.p.x = a.stand.x;
    pl.p.y = a.stand.y;
    gp.handle(pl.p, { t: 'make', seq: 2, recipe: 'forge_tin_dagger' });
    await gp.idle();
    expect(pl.has('tin_dagger')).toBe(1);
    expect(pl.has('tin_bar')).toBe(0);
  });
  it('refuses to forge away from an anvil', async () => {
    const pl = await spawnPlayer(emptyGround(), [['tin_bar', 1], ['hammer', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'forge_tin_dagger' });
    await gp.idle();
    expect(pl.said(/next to an anvil/)).toBe(true);
    expect(pl.has('tin_bar')).toBe(1);
  });
});

describe('gear progression', () => {
  it('tools only work at their level', async () => {
    const t = besideObject((a, b) => a === 'tree' && b === 'ash');
    const pl = await spawnPlayer(t.stand, [['bronze_axe', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(2);
    expect(pl.said(/need Woodcutting 10 to use your bronze axe/)).toBe(true);
  });
  it('fletches a bow from logs with a knife, anywhere', async () => {
    const pl = await spawnPlayer(emptyGround(), [['ash_logs', 1], ['fletching_knife', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'fletch_ash_shortbow' });
    await gp.idle();
    expect(pl.has('ash_shortbow')).toBe(1);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'fletching')).toBe(true);
  });
  it('stitches hide armour with a needle', async () => {
    const pl = await spawnPlayer(emptyGround(), [['leather_hide', 1], ['needle', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'craft_leather_coif' });
    await gp.idle();
    expect(pl.has('leather_coif')).toBe(1);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'crafting')).toBe(true);
  });
  it('says what is missing, and needs an altar to socket an orb', async () => {
    const pl = await spawnPlayer(emptyGround(), [['needle', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'craft_leather_coif' });
    expect(pl.said(/need 1 × leather/)).toBe(true);
    gp.handle(pl.p, { t: 'make', seq: 2, recipe: 'socket_ash_staff_fire' });
    expect(pl.said(/arcane altar/)).toBe(true);
  });
  it('armour checks every skill it needs', async () => {
    const pl = await spawnPlayer(emptyGround(), [['bronze_platebody', 1]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    expect(pl.said(/Attack 10 and Strength 10 and Defence 10/)).toBe(true);
  });
});

describe('whips', () => {
  /** A recipe's materials one to a slot, as unstackable goods are carried, with its tool. */
  const packFor = (key: string) => {
    const r = data.recipes.find((x) => x.key === key)!;
    return [...r.inputs.flatMap((i) => Array.from({ length: i.qty }, (): [string, number] => [i.item, 1])), [r.tool!, 1] as [string, number]];
  };
  const learn = (pl: Awaited<ReturnType<typeof spawnPlayer>>, skill: string, lv: number) => {
    gp.data.get(pl.p.id)!.xp[skill as 'crafting'] = xpForLevel(lv);
  };
  it('stitches the Bonespine Whip from its coil and goods, and not before Crafting 55', async () => {
    const pl = await spawnPlayer(emptyGround(), packFor('make_bonespine_whip'));
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'make_bonespine_whip' });
    await gp.idle();
    expect(pl.said(/Crafting level 55/)).toBe(true);
    expect(gp.data.get(pl.p.id)!.inv.inventory.some((s) => s?.item === 'bonespine_whip')).toBe(false);
    learn(pl, 'crafting', 55);
    gp.handle(pl.p, { t: 'make', seq: 2, recipe: 'make_bonespine_whip' });
    await gp.idle();
    expect(pl.has('bonespine_whip')).toBe(1);
    expect(pl.has('bonespine_coil') + pl.has('goldplate_bar') + pl.has('ghostwood_logs') + pl.has('wraithsilk_cloth')).toBe(0);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'crafting' && x.gained === Math.floor(1500 * xpRate('crafting', 55)))).toBe(true);
  });
  it('forges the Stormrune Whip at an anvil and nowhere else', async () => {
    const away = await spawnPlayer(emptyGround(), packFor('make_stormrune_whip'));
    learn(away, 'smithing', 85);
    gp.handle(away.p, { t: 'make', seq: 1, recipe: 'make_stormrune_whip' });
    await gp.idle();
    expect(away.said(/next to an anvil/)).toBe(true);
    const a = besideObject((t) => t === 'anvil');
    const pl = await spawnPlayer(a.stand, packFor('make_stormrune_whip'));
    learn(pl, 'smithing', 85);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'make_stormrune_whip' });
    await gp.idle();
    expect(pl.has('stormrune_whip')).toBe(1);
    expect(pl.has('stormrune_core')).toBe(0);
  });
});

describe('material sources', () => {
  it('picks flax by hand', async () => {
    const t = besideObject((a) => a === 'flax');
    const pl = await spawnPlayer(t.stand, []);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(9);
    expect(pl.has('linen_thread')).toBeGreaterThanOrEqual(1);
  });
  it('weaves thread into cloth at a loom', async () => {
    const t = besideObject((a) => a === 'loom');
    const pl = await spawnPlayer(t.stand, [['linen_thread', 1], ['linen_thread', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'weave_linen_cloth' });
    await gp.idle();
    expect(pl.has('linen_cloth')).toBe(1);
  });
  it('cuts a blank orb, charges it at its shrine, and sockets it into a staff at an altar', async () => {
    const shrine = besideObject((a, b) => a === 'shrine' && b === 'fire');
    const pl = await spawnPlayer(shrine.stand, [['rough_gem', 1], ['chisel', 1], ['ash_staff', 1]]);
    gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'craft_blank_orb' });
    await gp.idle();
    expect(pl.said(/Crafting level 5/)).toBe(true);
    await items.addXp(gp.data.get(pl.p.id)!.characterId, 'crafting', xpForLevel(5));
    gp.data.get(pl.p.id)!.xp.crafting = xpForLevel(5);
    gp.handle(pl.p, { t: 'make', seq: 2, recipe: 'craft_blank_orb' });
    await gp.idle();
    gp.handle(pl.p, { t: 'make', seq: 3, recipe: 'charge_water_orb' });
    expect(pl.said(/water shrine/)).toBe(true);
    gp.handle(pl.p, { t: 'make', seq: 4, recipe: 'charge_fire_orb' });
    await gp.idle();
    expect(pl.has('fire_orb')).toBe(1);
    const altar = besideObject((a) => a === 'altar');
    pl.p.x = altar.stand.x;
    pl.p.y = altar.stand.y;
    gp.handle(pl.p, { t: 'make', seq: 5, recipe: 'socket_ash_staff_fire' });
    await gp.idle();
    expect(pl.has('ash_staff_fire')).toBe(1);
    expect(pl.has('ash_staff') + pl.has('fire_orb')).toBe(0);
  });
  it('finds every tier of tree, rock and fishing spot in the world', () => {
    const kinds = new Set(world.data.obj.filter(Boolean).map((o) => `${o!.t}:${o!.k ?? ''}`));
    for (const n of data.nodes) {
      const want = n.key === 'flax_patch' ? 'flax:' : n.skill === 'draughtcraft' ? `herb:${n.key.replace(/_herb$/, '')}` : n.skill === 'fishing' ? `spot:${{ minnow_shoal: 'minnow', pike_pool: 'pike', tunny_run: 'tunny', void_eel_rift: 'voideel', gravecarp_pool: 'gravecarp', sturgeon_run: 'sturgeon', lantern_deep: 'lantern', pallid_spot: 'pallid' }[n.key]}` : `${n.skill === 'mining' ? 'rock' : 'tree'}:${n.key.replace(/_(tree|rock)$/, '')}`;
      expect(kinds.has(want), want).toBe(true);
    }
  });
});

describe('items in play', () => {
  it('eats food to heal, up to the hitpoints level', async () => {
    const pl = await spawnPlayer(emptyGround(), [['pike', 2]], 4);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'eat' });
    await gp.idle();
    expect(pl.last('hp')!.hp).toBe(10);
    expect(pl.has('pike')).toBe(1);
    gp.handle(pl.p, { t: 'item', seq: 2, slot: 0, action: 'eat' });
    await gp.idle();
    expect(pl.said(/not hungry/)).toBe(true);
  });
  it('equips and unequips, and swaps pack slots', async () => {
    const pl = await spawnPlayer(emptyGround(), [['tin_shortsword', 1], ['coins', 5]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    expect(pl.last('items')!.equip).toEqual([[0, 'tin_shortsword']]);
    gp.handle(pl.p, { t: 'swap', seq: 2, from: 1, to: 20 });
    gp.handle(pl.p, { t: 'unequip', seq: 3, slot: 0 });
    await gp.idle();
    expect(pl.last('items')!.inv).toEqual(expect.arrayContaining([[20, 'coins', 5], [0, 'tin_shortsword', 1]]));
  });
  it('banks only beside a bank, without creating coins', async () => {
    const b = besideObject((a) => a === 'chest');
    const far = await spawnPlayer(emptyGround(), [['coins', 100]]);
    gp.handle(far.p, { t: 'bank', seq: 1, action: 'deposit', slot: 0, qty: 50 });
    expect(far.said(/at a bank/)).toBe(true);
    const pl = await spawnPlayer(b.stand, [['coins', 100]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: b.tile, option: 0 });
    gp.handle(pl.p, { t: 'bank', seq: 2, action: 'deposit', slot: 0, qty: 60 });
    gp.handle(pl.p, { t: 'bank', seq: 3, action: 'withdraw', slot: 0, qty: 'all' });
    await gp.idle();
    expect(pl.has('coins')).toBe(100);
    expect(pl.last('bank')!.slots).toEqual([]);
    // Only asking for the bank brings its screen up; later changes must not reopen a screen the player has shut.
    expect(pl.last('bank')!.open).toBeUndefined();
    gp.handle(pl.p, { t: 'bank', seq: 4, action: 'open' });
    expect(pl.last('bank')!.open).toBe(true);
  });
});

describe('shops', () => {
  it('opens the general store at a trader, buys and sells without creating coins', async () => {
    const t = besideObject((a, k) => a === 'npc' && k === 'trader');
    const pl = await spawnPlayer(t.stand, [['coins', 500], ['ash_logs', 4]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await gp.idle();
    const opened = pl.last('shop');
    expect(opened?.shop).toBe('general_store');
    expect(opened?.stock).toContainEqual(['hammer', 15]);
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'buy', item: 'hammer', qty: 2 });
    await gp.idle();
    expect(pl.has('hammer')).toBe(2);
    expect(pl.has('coins')).toBe(470);
    gp.handle(pl.p, { t: 'shop', seq: 3, action: 'sell', slot: 1, qty: 4 });
    await gp.idle();
    const gain = Math.max(1, Math.floor(data.itemMap.get('ash_logs')!.value * opened!.buyRate)) * 4;
    expect(pl.has('ash_logs')).toBe(0);
    // The sale re-judges achievements: hitpoints 10 unlocks Apprentice (+100 coins) exactly once.
    expect(pl.has('coins')).toBe(470 + gain + 100);
    expect(pl.last('achievements')?.unlocked).toContain('lv10');
  });
  it('refuses to trade away from a shop', async () => {
    const pl = await spawnPlayer(emptyGround(), [['coins', 500]]);
    gp.handle(pl.p, { t: 'shop', seq: 1, action: 'buy', item: 'hammer', qty: 1 });
    await gp.idle();
    expect(pl.said(/at the shop/)).toBe(true);
    expect(pl.has('hammer')).toBe(0);
    expect(pl.has('coins')).toBe(500);
  });
  it('opens the arcane emporium at an altar and sells orbs', async () => {
    const a = besideObject((x) => x === 'altar');
    const pl = await spawnPlayer(a.stand, [['coins', 1000]]);
    gp.handle(pl.p, { t: 'shop', seq: 1, action: 'open', shop: 'arcane_emporium' });
    await gp.idle();
    expect(pl.last('shop')?.shop).toBe('arcane_emporium');
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'buy', item: 'blank_orb', qty: 1 });
    await gp.idle();
    expect(pl.has('blank_orb')).toBe(1);
    expect(pl.has('coins')).toBe(780);
  });
});

describe('last traded prices at the Exchange', () => {
  it('a sale to the brokers is told, per unit, the next time the screen is drawn', async () => {
    const t = besideObject((a) => a === 'booth');
    const pl = await spawnPlayer(t.stand, [['iron_bar', 3]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await gp.idle();
    expect(pl.last('shop')?.name).toBe('The Exchange');
    expect(pl.last('shop')?.last).toEqual({});
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'sell', slot: 0, qty: 3 });
    await gp.idle();
    // the price told is what a unit fetched before the tax
    const gross = Number(/for (\d+) coins/.exec(pl.got.map((x) => (x.t === 'msg' ? x.text : '')).join(' '))![1]) + Math.floor(3 * data.itemMap.get('iron_bar')!.value * 0.65 * 0.015);
    expect(pl.last('shop')?.last).toEqual({ iron_bar: [Math.round(gross / 3), 'sold', expect.any(Number)] });
  });
  it('a sale off the players’ board is told at the price it was listed for', async () => {
    const t = besideObject((a) => a === 'board');
    const seller = await spawnPlayer(t.stand, [['ash_logs', 2]]);
    const buyer = await spawnPlayer(t.stand, [['coins', 100]]);
    gp.handle(seller.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    gp.handle(buyer.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await gp.idle();
    gp.handle(seller.p, { t: 'market', seq: 2, action: 'list', slot: 0, qty: 2, price: 7 });
    await gp.idle();
    const id = seller.last('listings')!.mine[0]![0];
    gp.handle(buyer.p, { t: 'market', seq: 2, action: 'buy', id, qty: 1 });
    await gp.idle();
    expect(buyer.last('listings')?.last).toEqual({ ash_logs: [7, 'board', expect.any(Number)] });
  });
});

describe('achievements and discovery', () => {
  it('pays the first-log achievement from the server, once', async () => {
    const t = besideObject((a, b) => a === 'tree' && b === 'ash');
    const pl = await spawnPlayer(t.stand, [['tin_axe', 1], ['coins', 50]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await run(9);
    expect(pl.has('ash_logs')).toBeGreaterThanOrEqual(1);
    expect(pl.said(/Achievement unlocked: A woodsman's start/)).toBe(true);
    const ach = pl.last('achievements');
    expect(ach?.unlocked).toContain('first_log');
    // 50 start + 20 for the achievement; hitpoints 10 also earns Apprentice (+100, +2 Favour) on the same XP gain.
    expect(pl.has('coins')).toBe(170);
    expect(ach?.favour).toBe(4);
  });
  it('unlocks Well off when a sale takes the player past 10,000 coins', async () => {
    const t = besideObject((a, k) => a === 'npc' && k === 'trader');
    const pl = await spawnPlayer(t.stand, [['coins', 9_999], ['ash_logs', 4]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await gp.idle();
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'sell', slot: 1, qty: 4 });
    await gp.idle();
    expect(pl.last('achievements')?.unlocked).toContain('rich');
  });
  it('pays discovery coins when walking into a new settlement, not at spawn', async () => {
    const s = world.spawn;
    const pl = await spawnPlayer({ x: s.x, y: s.y }, []);
    await run(3);
    expect(pl.said(/Discovered/)).toBe(false);
    expect(pl.has('coins')).toBe(0);
    const other = world.data.settlements.find((x) => Math.hypot(x.x - s.x, x.y - s.y) > x.r + 5);
    expect(other).toBeDefined();
    engine.teleport(pl.p.id, other!.x, other!.y);
    await run(2);
    expect(pl.said(new RegExp(`Discovered ${other!.name}`))).toBe(true);
    // The discovery bonus, plus Apprentice (+100) which hitpoints 10 earns in the same judging pass.
    expect(pl.has('coins')).toBe((other!.type === 'city' ? 700 : other!.type === 'town' ? 300 : 120) + 100);
    expect(pl.last('achievements')?.favour).toBe(3);
  });
});

describe('trading', () => {
  it('swaps escrowed offers once both sides confirm', async () => {
    const a = await spawnPlayer(world.spawn, [['coins', 100], ['ash_logs', 2]]);
    const b = await spawnPlayer(world.spawn, [['tin_dagger', 1]]);
    gp.handle(a.p, { t: 'trade', seq: 1, action: 'request', target: b.p.id });
    expect(b.last('trade')?.state).toBe('requested');
    gp.handle(b.p, { t: 'trade', seq: 1, action: 'accept' });
    await gp.idle();
    expect(a.last('trade')?.state).toBe('open');
    gp.handle(a.p, { t: 'trade', seq: 2, action: 'offer', slot: 1, qty: 2 });
    gp.handle(b.p, { t: 'trade', seq: 2, action: 'offer', slot: 0, qty: 1 });
    await gp.idle();
    expect(a.has('ash_logs')).toBe(0); // in escrow, out of the pack
    expect(b.last('trade')?.them).toEqual([['ash_logs', 2]]);
    gp.handle(a.p, { t: 'trade', seq: 3, action: 'confirm', rev: a.last('trade')!.rev });
    await gp.idle();
    expect(a.has('tin_dagger')).toBe(0); // nothing is delivered until both confirm
    gp.handle(b.p, { t: 'trade', seq: 3, action: 'confirm', rev: b.last('trade')!.rev });
    await gp.idle();
    expect(a.has('tin_dagger')).toBe(1);
    expect(a.has('ash_logs')).toBe(0);
    expect(b.has('ash_logs')).toBe(2);
    expect(b.has('tin_dagger')).toBe(0);
    expect(a.last('trade')?.state).toBe('done');
  });
  it('returns offers when a trade is cancelled', async () => {
    const a = await spawnPlayer(world.spawn, [['ash_logs', 3]]);
    const b = await spawnPlayer(world.spawn, []);
    gp.handle(a.p, { t: 'trade', seq: 1, action: 'request', target: b.p.id });
    gp.handle(b.p, { t: 'trade', seq: 1, action: 'accept' });
    gp.handle(a.p, { t: 'trade', seq: 2, action: 'offer', slot: 0, qty: 3 });
    await gp.idle();
    expect(a.has('ash_logs')).toBe(0);
    gp.handle(b.p, { t: 'trade', seq: 2, action: 'cancel' });
    await gp.idle();
    expect(a.has('ash_logs')).toBe(3);
    expect(a.last('trade')?.state).toBe('cancelled');
  });
  it('blocks Lone Hearth accounts from trading', async () => {
    const a = await spawnPlayer(world.spawn, [], 10, 'lone_hearth');
    const b = await spawnPlayer(world.spawn, []);
    gp.handle(a.p, { t: 'trade', seq: 1, action: 'request', target: b.p.id });
    await gp.idle();
    expect(a.said(/Lone Hearth does not trade/)).toBe(true);
    expect(b.last('trade')).toBeUndefined();
  });
});

describe('staff chat commands', () => {
  it('lets staff announce and give, and ignores commands from players', async () => {
    const staff = await spawnPlayer(world.spawn, []);
    const other = await spawnPlayer(world.spawn, []);
    expect(gp.chatCommand(staff.p, '/announce hello')).toBe(false); // not staff yet
    gp.data.get(staff.p.id)!.role = 'admin';
    expect(gp.chatCommand(staff.p, '/announce Server restart in 5 minutes.')).toBe(true);
    expect(other.got.some((x) => x.t === 'chat' && x.channel === 'system' && x.text.includes('Server restart'))).toBe(true);
    expect(gp.chatCommand(staff.p, `/give ${other.p.name} coins 250`)).toBe(true);
    await gp.idle();
    expect(other.has('coins')).toBe(250);
    expect(gp.chatCommand(staff.p, `/setlevel ${other.p.name} attack 40`)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(other.last('xp')).toMatchObject({ skill: 'attack', total: xpForLevel(40) });
    expect(gp.chatCommand(staff.p, `/setlevel ${other.p.name} cooking 0`)).toBe(true);
    expect(gp.chatCommand(staff.p, `/setlevel ${other.p.name} nosuchskill 5`)).toBe(true);
    gp.lookChanged(other.p.id, { female: false, skin: 0xe0b090, hair: 0x3a2416, tunic: 0x3d5a80, hairStyle: 1, beard: true });
    expect((gp as unknown as { engine: { players: Map<number, { look?: unknown }> } }).engine.players.get(other.p.id)!.look).toMatchObject({ hairStyle: 1 });
    expect(staff.got.some((x) => x.t === 'look' && x.id === other.p.id)).toBe(true);
    let kicked = 0;
    (gp as unknown as { engine: { disconnect: (() => void) | null } }).engine.disconnect = () => { kicked++; };
    expect(gp.chatCommand(staff.p, `/kick ${other.p.name}`)).toBe(true);
    expect(kicked).toBe(1);
  });
});

describe('farming', () => {
  it('carries a growing crop along when the patch it was planted in has moved', async () => {
    const { tile, stand } = besideObject((t) => t === 'patch');
    const pl = await spawnPlayer(stand, []);
    const inner = gp as unknown as { farming: { plant(c: number, p: number, crop: string, a: number, b: number): Promise<void> }; sendPatches(p: unknown, d: unknown): Promise<void> };
    const d = gp.data.get(pl.p.id)!;
    const gone = tile + 1; // open ground: where a patch stood before the village was opened out
    await inner.farming.plant(d.characterId, gone, 'potato', Date.now() - 60_000, Date.now() - 1);
    await inner.sendPatches(pl.p, d);
    expect(pl.last('patches')?.list.map(([p, c]) => [p, c])).toEqual([[tile, 'potato']]);
  });

  it('plants a seed, reports it growing, and harvests it when ready', async () => {
    const { tile, stand } = besideObject((t) => t === 'patch');
    const pl = await spawnPlayer(stand, [['potato_seed', 2]]);
    const flush = () => new Promise((r) => setTimeout(r, 120));
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: tile, option: 0 });
    await flush();
    expect(pl.last('patch')?.objectId).toBe(tile); // an empty patch opens the planting menu
    gp.handle(pl.p, { t: 'plant', seq: 2, objectId: tile, seed: 'potato_seed' });
    await gp.idle();
    await flush();
    expect(pl.has('potato_seed')).toBe(1);
    expect(pl.last('patches')?.list.map(([p, c]) => [p, c])).toEqual([[tile, 'potato']]);
    gp.handle(pl.p, { t: 'interact', seq: 3, objectId: tile, option: 0 });
    await flush();
    expect(pl.said(/still growing/)).toBe(true);
    expect(pl.has('potato')).toBe(0);
    // Time passes: the crop is ready.
    const farm = (gp as unknown as { farming: { plant(c: number, p: number, crop: string, a: number, b: number): Promise<void> } }).farming;
    await farm.plant(gp.data.get(pl.p.id)!.characterId, tile, 'potato', Date.now() - 60_000, Date.now() - 1);
    gp.handle(pl.p, { t: 'interact', seq: 4, objectId: tile, option: 0 });
    await flush();
    await gp.idle();
    await flush();
    expect(pl.has('potato')).toBeGreaterThanOrEqual(3);
    expect(pl.got.some((x) => x.t === 'xp' && x.skill === 'farming' && x.gained > 0)).toBe(true);
    expect(pl.last('patches')?.list).toEqual([]);
  });
});

describe('story quests and the task board', () => {
  it('never sets a new character a task they cannot yet do', async () => {
    const { stand } = besideObject((t, k) => t === 'npc' && k === 'wren');
    const pl = await spawnPlayer(stand, []);
    // Swap often enough to have seen the whole of a new character's pool.
    const seen = new Set<string>();
    for (let n = 0; n < 60; n++) {
      roll = (n % 13) / 13;
      // Keep the purse topped up: each swap spends one renown.
      gp.data.get(pl.p.id)!.counters.set('renown', await gp['progress'].addCounter(gp.data.get(pl.p.id)!.characterId, 'renown', 2));
      gp.handle(pl.p, { t: 'taskswap', seq: n + 1, slot: n % 3 });
      await gp.idle();
      for (const t of gp.data.get(pl.p.id)!.tasks) seen.add(t.stat);
    }
    for (const hard of ['gather_iron_rock', 'gather_oak_tree', 'gather_pike_pool', 'cook_pike', 'smelt_bronze_bar', 'kill_thornwolf', 'kill_cave_grub']) expect(seen).not.toContain(hard);
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
  it('talking to Wren starts the story, counters advance it, and tasks complete and swap', async () => {
    const { stand } = besideObject((t, k) => t === 'npc' && k === 'wren');
    const pl = await spawnPlayer(stand, []);
    const d = () => gp.data.get(pl.p.id)!;
    const flush = () => new Promise((r) => setTimeout(r, 120));
    expect(pl.last('quests')?.story?.text).toBe('Talk to Wren the Guide');
    expect(pl.last('quests')?.tasks).toHaveLength(3);
    gp.handle(pl.p, { t: 'talk', seq: 1, npc: 'wren' });
    await gp.idle();
    await flush();
    expect(pl.last('quests')?.story?.text).toBe('Chop 3 ash logs');
    expect(pl.last('quests')?.story?.past).toEqual(['Talk to Wren the Guide']);
    // Talking again does nothing: the step wants logs now.
    gp.handle(pl.p, { t: 'talk', seq: 2, npc: 'wren' });
    await gp.idle();
    await flush();
    expect(pl.last('quests')?.story?.text).toBe('Chop 3 ash logs');
    await gp.bump(pl.p, d(), 'gather_ash_tree', 2);
    expect(pl.last('quests')?.story?.c).toBe(2);
    await gp.bump(pl.p, d(), 'gather_ash_tree', 1);
    expect(pl.last('quests')?.story?.text).toBe('Light a fire');
    // Finish the rolled ash-logs task (its target counts from the same counter).
    const ashTask = pl.last('quests')!.tasks[0]!;
    await gp.bump(pl.p, d(), 'gather_ash_tree', ashTask.n);
    expect(pl.last('quests')?.tasksDone).toBe(1);
    expect(pl.has('coins')).toBeGreaterThan(0);
    expect(pl.last('quests')?.tasks[0]?.c).toBe(0); // a fresh task took its place
    // Swapping costs 1 Favour (the player has some: the task paid 1, and the level-10
    // Hitpoints these test characters start with unlocks an achievement worth 2 more).
    const favourBefore = pl.last('quests')!.favour;
    expect(favourBefore).toBeGreaterThanOrEqual(1);
    gp.handle(pl.p, { t: 'taskswap', seq: 3, slot: 0 });
    await gp.idle();
    await flush();
    expect(pl.last('quests')?.favour).toBe(favourBefore - 1);
    d().counters.set('renown', 0);
    gp.handle(pl.p, { t: 'taskswap', seq: 4, slot: 0 });
    await gp.idle();
    await flush();
    expect(pl.said(/need 1 Favour/)).toBe(true);
    expect(pl.last('quests')?.tasks).toHaveLength(3);
  });
  it('a delivery step takes the items when you talk to the NPC', async () => {
    const { stand } = besideObject((t, k) => t === 'npc' && k === 'elder');
    const pl = await spawnPlayer(stand, [['pike', 3]]);
    const d = gp.data.get(pl.p.id)!;
    const qs = (gp as unknown as { quests: { saveStory(c: number, s: { quest: string; step: number; base: number; done: boolean }): Promise<void> } }).quests;
    d.story = { quest: 'hollowmere_story', step: 11, base: 0, done: false };
    await qs.saveStory(d.characterId, d.story);
    gp.handle(pl.p, { t: 'talk', seq: 1, npc: 'elder' });
    await gp.idle();
    await new Promise((r) => setTimeout(r, 120));
    expect(pl.has('pike')).toBe(0);
    expect(pl.last('quests')?.story?.text).toBe('Ask Elder Mabry about the hearth');
    // 150 for the step, plus 100 from the level-10 achievement (these test characters
    // start with level-10 Hitpoints, and the reward XP triggers the first evaluation).
    expect(pl.has('coins')).toBe(250);
  });
});

describe('walking to a bank', () => {
  it('opens the bank once the player arrives', async () => {
    const b = besideObject((a) => a === 'chest');
    const start = world.findPath(b.stand.x, b.stand.y, (x, y) => Math.max(Math.abs(x - b.stand.x), Math.abs(y - b.stand.y)) >= 4, 5000)!.at(-1)!;
    const pl = await spawnPlayer({ x: start % world.W, y: Math.floor(start / world.W) }, [['coins', 1]]);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: b.tile, option: 0 });
    expect(pl.last('bank')).toBeUndefined();
    await run(12);
    expect(pl.last('bank')).toBeDefined();
  });
});

describe('ground items', () => {
  it('stay private to the dropper, then go public, then vanish', async () => {
    const spot = emptyGround();
    const a = await spawnPlayer(spot, [['ash_logs', 1]]);
    const b = await spawnPlayer(spot, []);
    gp.handle(a.p, { t: 'item', seq: 1, slot: 0, action: 'drop' });
    await run(2);
    const added = a.got.find((x) => x.t === 'ground' && x.add.length) as Extract<ServerPacket, { t: 'ground' }>;
    expect(added.add[0]).toEqual([expect.any(Number), 'ash_logs', 1, spot.x, spot.y]);
    expect(b.got.some((x) => x.t === 'ground' && x.add.length)).toBe(false);
    const gid = added.add[0]![0];
    gp.handle(b.p, { t: 'pickup', seq: 1, groundId: gid });
    expect(b.said(/gone/)).toBe(true);
    await run(GROUND_PRIVATE_TICKS);
    expect(b.got.some((x) => x.t === 'ground' && x.add.some((g) => g[0] === gid))).toBe(true);
    gp.handle(b.p, { t: 'pickup', seq: 2, groundId: gid });
    gp.handle(a.p, { t: 'pickup', seq: 2, groundId: gid });
    await run(1);
    expect(b.has('ash_logs') + a.has('ash_logs')).toBe(1);
    expect(gp.ground.size).toBe(0);
  });
  it('despawn after the public window', async () => {
    const pl = await spawnPlayer(emptyGround(), [['coins', 3]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'drop' });
    await run(GROUND_PRIVATE_TICKS + GROUND_PUBLIC_TICKS + 2);
    expect(gp.ground.size).toBe(0);
  });
});

describe('what other players wear', () => {
  const gearOf = (pl: { got: ServerPacket[] }, id: number) => pl.got.flatMap((x) => (x.t === 'gear' && x.id === id ? [x.eq] : []));
  const seenGone = (pl: { got: ServerPacket[] }, id: number) => pl.got.some((x) => x.t === 'tick' && x.gone.includes(id));
  const SWORD = ['tin_shortsword', ...Array<string | null>(10).fill(null)];
  const equip = async (pl: Awaited<ReturnType<typeof spawnPlayer>>) => {
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
  };
  const far = () => {
    const s = world.spawn;
    const path = world.findPath(s.x, s.y, (x, y) => world.passable(x, y) && Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) > VIEW_DISTANCE + 4, 200_000)!;
    return { x: path.at(-1)! % world.W, y: Math.floor(path.at(-1)! / world.W) };
  };

  it('is sent to those who can see them, on each change, and not to anyone else', async () => {
    const a = await spawnPlayer(world.spawn);
    const b = await spawnPlayer(world.spawn, [['tin_shortsword', 1]]);
    const away = await spawnPlayer(far());
    await run(1);
    // Wearing nothing, there is nothing to say.
    expect(gearOf(a, b.p.id)).toEqual([]);
    await equip(b);
    expect(gearOf(a, b.p.id)).toEqual([SWORD]);
    await run(3);
    expect(gearOf(a, b.p.id)).toHaveLength(1);
    gp.handle(b.p, { t: 'unequip', seq: 2, slot: 0 });
    await gp.idle();
    expect(gearOf(a, b.p.id).at(-1)).toEqual(Array(11).fill(null));
    expect(gearOf(away, b.p.id)).toEqual([]);
    expect(gearOf(b, b.p.id)).toEqual([]);
  });

  it('is sent when a geared player comes into view, after the figure it belongs to', async () => {
    const b = await spawnPlayer(far(), [['tin_shortsword', 1]]);
    await equip(b);
    const a = await spawnPlayer(world.spawn);
    await run(1);
    expect(gearOf(a, b.p.id)).toEqual([]);
    engine.teleport(b.p.id, world.spawn.x, world.spawn.y);
    await run(1);
    expect(gearOf(a, b.p.id)).toEqual([SWORD]);
    const added = a.got.findIndex((x) => x.t === 'tick' && x.add.some((e) => e[0] === b.p.id));
    expect(a.got.findIndex((x) => x.t === 'gear')).toBeGreaterThan(added);
    // Out of sight and back again: told again, as the client has forgotten.
    engine.teleport(b.p.id, far().x, far().y);
    await run(1);
    expect(seenGone(a, b.p.id)).toBe(true);
    engine.teleport(b.p.id, world.spawn.x, world.spawn.y);
    await run(1);
    expect(gearOf(a, b.p.id)).toHaveLength(2);
  });

  it('a player who leaves the world is reported gone to those who saw them', async () => {
    const a = await spawnPlayer(world.spawn);
    const b = await spawnPlayer(world.spawn);
    await run(1);
    await engine.leave(b.p.id);
    await run(1);
    expect(seenGone(a, b.p.id)).toBe(true);
  });
});

describe('making things', () => {
  it('takes time, goes on while the materials last, and stops when the player moves on', async () => {
    BALANCE.makeTicks = 4;
    try {
      const a = besideObject((t) => t === 'anvil');
      const pl = await spawnPlayer(a.stand, [['hammer', 1], ['tin_bar', 1], ['tin_bar', 1], ['tin_bar', 1]]);
      const d = gp.data.get(pl.p.id)!;
      gp.handle(pl.p, { t: 'make', seq: 1, recipe: 'forge_tin_arrowheads' });
      await gp.idle();
      expect(pl.has('tin_bar')).toBe(3);
      await run(6);
      expect(pl.has('tin_bar')).toBe(2);
      await run(12);
      expect(pl.has('tin_bar')).toBe(0);
      expect(d.action).toBeNull();
    } finally {
      BALANCE.makeTicks = 0;
    }
  });
});

describe('where coins go', () => {
  const exchange = async (inv: [string, number][]) => {
    const t = besideObject((a) => a === 'booth');
    const pl = await spawnPlayer(t.stand, inv);
    gp.handle(pl.p, { t: 'interact', seq: 1, objectId: t.tile, option: 0 });
    await gp.idle();
    return pl;
  };

  it('pays a quarter once a day of full-price selling is done', async () => {
    const pl = await exchange([['iron_bar', 3]]);
    const d = gp.data.get(pl.p.id)!;
    d.counters.set('purse_day', Math.floor(Date.now() / 86_400_000));
    d.counters.set('purse_sold', gp.fullPurse(d));
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'sell', slot: 0, qty: 3 });
    await gp.idle();
    expect(pl.said(/merchants now pay 25% of the price/)).toBe(true);
    expect(pl.last('shop')?.purse).toEqual({ left: 0, share: 0.25 });
    expect(Number(/for (\d+) coins/.exec(pl.got.map((x) => (x.t === 'msg' ? x.text : '')).join(' '))![1])).toBeLessThan(data.itemMap.get('iron_bar')!.value);
  });

  it('takes a gift for good and names a rank for it', async () => {
    const pl = await exchange([['coins', 12_000]]);
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'give', coins: 500 });
    gp.handle(pl.p, { t: 'shop', seq: 3, action: 'give', coins: 10_000 });
    await gp.idle();
    expect(pl.has('coins')).toBe(2_000);
    expect(pl.last('shop')?.patron).toMatchObject({ given: 10_000, rank: 'Almsgiver', next: 50_000 });
  });

  it('hones only a great weapon, takes the price, and only while the edge holds', async () => {
    const plain = await exchange([['coins', 20_000]]);
    gp.handle(plain.p, { t: 'shop', seq: 2, action: 'hone' });
    await gp.idle();
    expect(plain.has('coins')).toBe(20_000);
    const pl = await exchange([['coins', 20_000]]);
    const d = gp.data.get(pl.p.id)!;
    d.inv.equipment[0] = { item: 'stormrune_whip', qty: 1 };
    expect(gp.edge(pl.p.id)).toBe(1);
    gp.handle(pl.p, { t: 'shop', seq: 2, action: 'hone' });
    await gp.idle();
    d.inv.equipment[0] = { item: 'stormrune_whip', qty: 1 }; // the pack is re-read from the store, which this test never wrote to
    expect(pl.has('coins')).toBe(5_000);
    expect(gp.edge(pl.p.id)).toBe(1.05);
    d.counters.set('honed_until', 0);
    expect(gp.edge(pl.p.id)).toBe(1);
  });
});

describe('hand-outs and hand-ins happen once', () => {
  const court = courtyardOf(world.data);
  const count = async (characterId: number, item: string) => (await db.select().from(itemSlots).where(eq(itemSlots.characterId, characterId))).filter((s) => s.itemKey === item).reduce((a, s) => a + s.qty, 0);

  it('does not lend a new arrival a tool they still have somewhere', async () => {
    const pl = await spawnPlayer(court.spawn);
    const d = gp.data.get(pl.p.id)!;
    d.deeds.set(COURT_DEED, { deed: COURT_DEED, step: 0, base: 0, done: false });
    const lend = () => (gp as unknown as { lendTools(p: typeof pl.p, x: typeof d): Promise<void> }).lendTools(pl.p, d);
    await lend();
    expect(await count(d.characterId, 'tin_axe')).toBe(1);
    d.inv = (await items.mutate(d.characterId, (c) => { c.inventory.forEach((s, i) => { if (s) L.deposit(data, c, i, s.qty); }); })).state;
    await lend();
    expect(await count(d.characterId, 'tin_axe')).toBe(1);
    // nor may they let it fall for someone else to take
    d.inv = (await items.mutate(d.characterId, (c) => { L.withdraw(data, c, c.bank.findIndex((s) => s?.item === 'tin_axe'), 1); })).state;
    gp.handle(pl.p, { t: 'item', seq: 1, action: 'drop', slot: d.inv.inventory.findIndex((s) => s?.item === 'tin_axe') });
    await gp.idle();
    expect(await count(d.characterId, 'tin_axe')).toBe(1);
    // and one lying where it fell (a death) is not missing either
    d.inv = (await items.mutate(d.characterId, (c) => { c.bank = []; L.removeFromInventory(c, 'tin_axe', 1); })).state;
    gp.spawnGround('tin_axe', 1, pl.p.x, pl.p.y, pl.p.id, pl.p.id);
    await lend();
    expect(await count(d.characterId, 'tin_axe')).toBe(0);
  });

  it('does not let a new arrival trade a lent tool away', async () => {
    const a = await spawnPlayer(court.spawn, [['tin_axe', 1]]), b = await spawnPlayer(court.spawn);
    gp.data.get(a.p.id)!.deeds.set(COURT_DEED, { deed: COURT_DEED, step: 0, base: 0, done: false });
    run(1);
    gp.handle(a.p, { t: 'trade', seq: 1, action: 'request', target: b.p.id });
    await gp.idle();
    gp.handle(b.p, { t: 'trade', seq: 1, action: 'accept' });
    await gp.idle();
    expect(gp.trades.has(a.p.id)).toBe(true);
    gp.handle(a.p, { t: 'trade', seq: 2, action: 'offer', slot: 0, qty: 1 });
    await gp.idle();
    expect(await count(gp.data.get(a.p.id)!.characterId, 'tin_axe')).toBe(1);
  });

  it('takes a delivery once, however many times it is asked', async () => {
    let at: { x: number; y: number } | undefined;
    for (let i = 0; i < world.data.obj.length && !at; i++) {
      const o = world.data.obj[i];
      if (o?.t === 'npc' && o.k === 'reeve' && world.passable(i % world.W, Math.floor(i / world.W) + 1)) at = { x: i % world.W, y: Math.floor(i / world.W) + 1 };
    }
    const pl = await spawnPlayer(at!, [['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1], ['wolfpelt_hide', 1]]);
    const d = gp.data.get(pl.p.id)!;
    d.story = { quest: 'hollowmere_story', step: 14, base: 0, done: false };
    gp.handle(pl.p, { t: 'talk', seq: 1, npc: 'reeve' });
    gp.handle(pl.p, { t: 'talk', seq: 2, npc: 'reeve' });
    await gp.idle();
    expect(d.story.step).toBe(15);
    expect(await count(d.characterId, 'wolfpelt_hide')).toBe(4);
  });

  it('does not give a daily share unless the day is written with it', async () => {
    const pl = await spawnPlayer(world.spawn);
    const d = gp.data.get(pl.p.id)!;
    const progress = (gp as unknown as { progress: { addCounter(...a: unknown[]): Promise<number> } }).progress;
    vi.spyOn(progress, 'addCounter').mockRejectedValue(new Error('database gone'));
    const claim = (gp as unknown as { claim(p: typeof pl.p, x: typeof d, u: unknown): Promise<void> }).claim.bind(gp);
    await expect(claim(pl.p, d, { key: 'test', item: 'tin_ore', qty: 2 })).rejects.toThrow('database gone');
    expect(await count(d.characterId, 'tin_ore')).toBe(0);
  });
});
