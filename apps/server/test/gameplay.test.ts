import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay, GROUND_PRIVATE_TICKS, GROUND_PUBLIC_TICKS } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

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
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], hp = 10) {
  const tag = `g${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp);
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
  // Nearest to the starting village first, where no aggressive monsters live.
  const order = [...world.data.obj.keys()].sort((a, b) => Math.hypot(a % world.W - world.spawn.x, Math.floor(a / world.W) - world.spawn.y) - Math.hypot(b % world.W - world.spawn.x, Math.floor(b / world.W) - world.spawn.y));
  for (const i of order) {
    const o = world.data.obj[i];
    if (!o || !match(o.t, o.k)) continue;
    const x = i % world.W, y = Math.floor(i / world.W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { tile: i, stand: { x: x + dx!, y: y + dy! } };
  }
  throw new Error('no such object');
}
function emptyGround() {
  const s = world.spawn;
  const path = world.findPath(s.x, s.y, (x, y) => world.passable(x, y) && Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) >= 3, 5000)!;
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
    await items.addXp(gp.data.get(pl.p.id)!.characterId, 'crafting', 500);
    gp.data.get(pl.p.id)!.xp.crafting = 500;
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
      const want = n.key === 'flax_patch' ? 'flax:' : n.skill === 'fishing' ? `spot:${{ minnow_shoal: 'minnow', pike_pool: 'pike', tunny_run: 'tunny', void_eel_rift: 'voideel' }[n.key]}` : `${n.skill === 'mining' ? 'rock' : 'tree'}:${n.key.replace(/_(tree|rock)$/, '')}`;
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
