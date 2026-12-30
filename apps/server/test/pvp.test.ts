import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { DEEPWILD_BAND, World, pvpSites } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots, lootKeys } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createLootKeys } from '../src/engine/lootKeyStore.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { emptyContainers } from '../src/items/logic.js';
import { deathDrops } from '../src/engine/pvp.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.01, store, createProgressService(db));
  gp.lootKeys = createLootKeys(db);
  engine.hooks = gp;
  // no creature may join in
  for (const m of gp.combat.monsters.values()) m.dead = true;
  gp.combat.monsters.clear();
  (gp.combat as unknown as { cells: Map<unknown, unknown> }).cells.clear();
});
afterAll(() => close());

let n = 0;
const STRONG = { attack: 40, strength: 40, defence: 40, hitpoints: 40 };
interface Opts { inv?: [string, number][]; worn?: [number, string][]; hp?: number; trusted?: boolean }
async function spawn(at: { x: number; y: number }, { inv = [], worn = [], hp = 40, trusted = true }: Opts = {}) {
  const tag = `v${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(Object.entries(STRONG).map(([skill, level]) => ({ characterId: c!.id, skill, xp: xpForLevel(level) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  for (const [slot, item] of worn) await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot, itemKey: item, qty: 1 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, 'wayfarer');
  gp.data.get(p.id)!.trusted = trusted;
  const said = (re: RegExp) => got.some((x) => (x.t === 'msg' || x.t === 'dwcall') && re.test(x.text));
  return { p, got, said, characterId: c!.id, data: () => gp.data.get(p.id)! };
}
type Pl = Awaited<ReturnType<typeof spawn>>;
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
/** `k` open tiles in a row at this Deepwild level, away from the ruins. */
function spot(level: number, k = 3) {
  const y = world.data.deepwildY - 1 - (level - 1) * DEEPWILD_BAND - 4;
  const sites = pvpSites(world).ruins;
  for (let x = 200; x < world.W - 10; x++) {
    if (sites.some((s) => Math.abs(s.x - x) < 20 && Math.abs(s.y - y) < 20)) continue;
    if ([...Array(k).keys()].every((i) => world.passable(x + i, y) && (!i || world.canStep(x + i - 1, y, 1, 0)))) return [...Array(k).keys()].map((i) => ({ x: x + i, y }));
  }
  throw new Error('no spot');
}
const attack = (a: Pl, b: Pl) => gp.handle(a.p, { t: 'attack', seq: 1, npcId: b.p.id });
const bag = async (characterId: number) => {
  const c = await items.load(characterId);
  return [...c.equipment, ...c.inventory].flatMap((s) => (s ? [s.item] : [])).sort();
};
/** Strikes `b` down with `a`, however long the dice take. */
async function fight(a: Pl, b: Pl) {
  b.data().hp = 1;
  attack(a, b);
  for (let i = 0; i < 12 && !b.got.some((x) => x.t === 'died'); i++) await run(1);
  expect(b.got.some((x) => x.t === 'died')).toBe(true);
}
const PACK: [string, number][] = [['voidalloy_bar', 1], ['gloomstone_bar', 1], ['gloomstone_ore', 1], ['coal', 1], ['pike', 1], ['coins', 500]];

describe('what death costs', () => {
  const load = () => {
    const c = emptyContainers();
    PACK.forEach(([item, qty], i) => (c.inventory[i] = { item, qty }));
    c.inventory[10] = { item: 'spoil_key~7', qty: 1 };
    return c;
  };
  it('keeps the most valuable things by the count allowed, and never coins or keys', () => {
    for (const [keep, stays] of [[0, 0], [1, 1], [3, 3], [4, 4]] as const) {
      const c = load();
      const out = deathDrops(data, c, keep);
      const left = c.inventory.filter(Boolean);
      expect(left).toHaveLength(stays);
      expect(out.dropped.map((s) => s.item)).toEqual(expect.arrayContaining(['coins', 'spoil_key~7']));
      const worth = (k: string) => data.itemMap.get(k)!.value;
      if (stays) expect(Math.min(...left.map((s) => worth(s!.item)))).toBeGreaterThanOrEqual(Math.max(...out.dropped.filter((s) => s.item !== 'coins').map((s) => worth(s.item))));
    }
  });
  it('lets an Aether-Woven Quiver save a floor of ammunition', () => {
    const c = emptyContainers();
    c.equipment[7] = { item: 'aether_woven_quiver', qty: 1 };
    c.inventory[0] = { item: 'yew_arrows', qty: 200 };
    deathDrops(data, c, 0);
    expect(c.inventory[0]?.qty).toBe(50);
  });
});

describe('marks', () => {
  it('marks whoever strikes first, never whoever strikes back', async () => {
    const [a, b] = spot(10);
    const x = await spawn(a!), y = await spawn(b!);
    attack(x, y);
    await run(12);
    expect(gp.pvp.skullOf(x.data())).toBe('SKULLED');
    expect(gp.pvp.skullOf(y.data())).toBe('NONE');
    expect(y.got.some((q) => q.t === 'skull' && q.id === x.p.id && q.state === 'SKULLED')).toBe(true);
  });
  it('keeps someone without a trade pass out of player fighting, both ways', async () => {
    const [a, b] = spot(10);
    const x = await spawn(a!, { trusted: false }), y = await spawn(b!);
    attack(x, y);
    expect(x.said(/trade pass/)).toBe(true);
    attack(y, x);
    expect(y.said(/passing through/)).toBe(true);
    await run(12);
    expect(x.data().hp).toBe(40);
    expect(gp.pvp.skullOf(y.data())).toBe('NONE');
    expect(y.got.some((q) => q.t === 'skull' && q.id === x.p.id && q.safe)).toBe(true);
  });
  it('swears the Red Oath only outside the Deepwild', async () => {
    const [a] = spot(10);
    const x = await spawn(a!);
    gp.handle(x.p, { t: 'dwset', seq: 1, oath: true });
    expect(gp.pvp.skullOf(x.data())).toBe('NONE');
    engine.teleport(x.p.id, world.spawn.x, world.spawn.y);
    gp.handle(x.p, { t: 'dwset', seq: 2, oath: true });
    expect(gp.pvp.skullOf(x.data())).toBe('RED_SKULLED');
  });
});

describe('the duel ward', () => {
  it('keeps a third player out of a fight on duel ground, and off the winner for a while', async () => {
    const [a, b, c] = spot(10);
    const x = await spawn(a!), y = await spawn(b!), z = await spawn(c!);
    attack(x, y);
    await run(2);
    expect(gp.combat.pvpBlocked(z.p, y.p)).toMatch(/already in a fight/);
    y.data().hp = 1;
    for (let i = 0; i < 12 && !y.got.some((q) => q.t === 'died'); i++) await run(1);
    expect(gp.combat.pvpBlocked(z.p, x.p)).toMatch(/duel ward/);
    await run(18);
    expect(gp.combat.pvpBlocked(z.p, x.p)).toBeNull();
  });
  it('does not apply in the Deep Core', async () => {
    const [a, b, c] = spot(45);
    const x = await spawn(a!), y = await spawn(b!), z = await spawn(c!);
    attack(x, y);
    await run(2);
    expect(gp.combat.pvpBlocked(z.p, y.p)).toBeNull();
  });
});

describe('a kill', () => {
  it('drops worn and carried things on the ground in the shallows, for the winner', async () => {
    const [a, b] = spot(10);
    const x = await spawn(a!), y = await spawn(b!, { inv: PACK });
    await fight(x, y);
    await run(1);
    expect((await bag(y.characterId)).filter((k) => k !== 'coins')).toEqual(['gloomstone_bar', 'gloomstone_ore', 'voidalloy_bar']); // coins: the reward for waking in town
    const fallen = [...gp.ground.values()].filter((g) => g.x === b!.x && g.y === b!.y);
    expect(fallen.map((g) => g.item).sort()).toEqual(['coal', 'coins', 'pike']);
    expect(fallen.every((g) => g.owner === x.p.id)).toBe(true);
  });
  it('seals them in one Spoil Key in deep ground, opened once, at a bank', async () => {
    const [a, b] = spot(30);
    const x = await spawn(a!), y = await spawn(b!, { inv: PACK });
    await fight(x, y);
    await run(1);
    const key = (await bag(x.characterId)).find((k) => k.startsWith('spoil_key~'))!;
    expect(key).toBeTruthy();
    const [row] = await db.select().from(lootKeys).where(eq(lootKeys.id, Number(key.split('~')[1])));
    expect((row!.items as { item: string }[]).map((s) => s.item).sort()).toEqual(['coal', 'coins', 'pike']);
    expect((await bag(y.characterId)).filter((k) => k !== 'coins')).toEqual(['gloomstone_bar', 'gloomstone_ore', 'voidalloy_bar']); // coins: the reward for waking in town
    const slot = (await items.load(x.characterId)).inventory.findIndex((s) => s?.item === key);
    // not out there
    gp.handle(x.p, { t: 'item', seq: 2, slot, action: 'eat' });
    await run(1);
    expect(await bag(x.characterId)).toContain(key);
    engine.teleport(x.p.id, world.spawn.x, world.spawn.y);
    x.data().bankTile = 0;
    // twice at once must pay once
    gp.pvp.open(x.p, x.data(), slot, key);
    gp.pvp.open(x.p, x.data(), slot, key);
    await gp.idle();
    const after = await items.load(x.characterId);
    expect(after.bank.filter((s) => s?.item === 'coins').map((s) => s!.qty)).toEqual([500]);
    expect(after.inventory.some((s) => s?.item === key)).toBe(false);
  });
  it('keeps the wear on worn things, through the Spoil Key and into the bank', async () => {
    const [a, b] = spot(30);
    const x = await spawn(a!), y = await spawn(b!, { inv: [['gloomstone_longsword~w35', 1]] });
    y.data().counters.set('pk_oath', 1); // keeps nothing
    await fight(x, y);
    await run(1);
    const key = (await bag(x.characterId)).find((k) => k.startsWith('spoil_key~'))!;
    const slot = (await items.load(x.characterId)).inventory.findIndex((s) => s?.item === key);
    engine.teleport(x.p.id, world.spawn.x, world.spawn.y);
    x.data().bankTile = 0;
    gp.pvp.open(x.p, x.data(), slot, key);
    await gp.idle();
    expect((await items.load(x.characterId)).bank.map((s) => s?.item)).toContain('gloomstone_longsword~w35');
  });
  it('gives the winner nothing for beating the same person again, and the loser can fetch it back', async () => {
    const [a, b] = spot(30);
    const x = await spawn(a!), y = await spawn(b!);
    await fight(x, y);
    await run(20);
    await items.mutate(y.characterId, (c) => void PACK.forEach(([item, qty], i) => (c.inventory[i] = { item, qty })));
    y.data().inv = await items.load(y.characterId);
    y.got.length = 0;
    engine.teleport(y.p.id, b!.x, b!.y);
    await fight(x, y);
    await run(1);
    expect(gp.pvp.results.at(-1)!.repeatKillPenaltyApplied).toBe(true);
    expect((await bag(x.characterId)).some((k) => k.startsWith('spoil_key'))).toBe(false);
    const fallen = [...gp.ground.values()].filter((g) => g.x === b!.x && g.y === b!.y);
    expect(fallen.length).toBeGreaterThan(0);
    expect(fallen.every((g) => g.owner === y.p.id && g.publicAt === Infinity)).toBe(true);
  });
  it('gives nothing between two connections from one address', async () => {
    const [a, b] = spot(30);
    const x = await spawn(a!), y = await spawn(b!, { inv: PACK });
    x.p.ipMark = y.p.ipMark = gp.pvp.markOf('203.0.113.7');
    await fight(x, y);
    await run(1);
    expect(gp.pvp.results.at(-1)!.repeatKillPenaltyApplied).toBe(true);
  });
});

describe('snares and teleports', () => {
  it('pins with Pinning Volley until a Gallows ward breaks it', async () => {
    const [a, b] = spot(10);
    const x = await spawn(a!), y = await spawn(b!);
    y.p.rootUntil = engine.tick + 20;
    engine.queueMove(y.p.id, b!.x + 1, b!.y, false);
    await run(2);
    expect(y.p.x).toBe(b!.x);
    gp.pvp.drank(y.p, 'gallows_ward');
    expect(y.p.rootUntil).toBe(0);
    void x;
  });
});

describe('specials against players', () => {
  const arm = (kind: string) => { (gp as { sanctum: unknown }).sanctum = { spend: () => kind, blade: () => null }; };
  const profile = { style: 'melee', level: 40, strength: 40, accuracy: 50, power: 50, speed: 4, maxHit: 10, range: 1 } as never;
  it.each([['bonespine', 'slow'], ['pinning', 'root'], ['sunder', 'stagger'], ['riftfang', 'stagger']])('%s lands a %s that everyone nearby is told of', async (kind, what) => {
    const [a, b] = spot(10);
    const x = await spawn(a!), y = await spawn(b!);
    await run(2);
    const real = gp.sanctum;
    arm(kind);
    gp.pvp.strike(x.p, profile)!.after(y.p, 5);
    (gp as { sanctum: unknown }).sanctum = real;
    expect(x.got.some((q) => q.t === 'snare' && q.id === y.p.id && q.kind === what)).toBe(true);
  });
  it('will not let a staggered player draw a teleport for a moment', async () => {
    const [a, b] = spot(20);
    const x = await spawn(a!), y = await spawn(b!);
    await run(2);
    const real = gp.sanctum;
    arm('lance');
    gp.pvp.strike(x.p, profile)!.after(y.p, 5);
    (gp as { sanctum: unknown }).sanctum = real;
    expect(gp.pvp.teleport(y.p, y.data(), () => {})).toBe(false);
    await run(10);
    expect(gp.pvp.teleport(y.p, y.data(), () => {})).toBe(true);
  });
});

describe('moving risks', () => {
  it('lays a sigil cache, calls a mutated bounty and sends a patrol, only for a trade pass', async () => {
    const at = gp.pvp.hot.ruin();
    // the test world is emptied of creatures: the bounty is whatever hunts that ground
    gp.combat.place(data.npcs.find((n) => n.key === 'thornwolf')!, at.x + 6, at.y + 6, 5000);
    const stranger = await spawn({ x: at.x, y: at.y }, { trusted: false, hp: 40 });
    await run(4);
    const mutants = () => [...gp.combat.monsters.values()].filter((m) => m.def.key.startsWith('mutant_'));
    expect(gp.pvp.hot.spoils.size).toBe(0);
    expect(mutants()).toHaveLength(0);
    const holder = await spawn({ x: at.x, y: at.y });
    await run(4);
    expect(gp.pvp.hot.spoils.size).toBe(1);
    expect(mutants()).toHaveLength(1);
    const id = [...gp.pvp.hot.spoils][0]!;
    gp.handle(stranger.p, { t: 'pickup', seq: 1, groundId: id });
    expect(gp.onGround(id)).toBe(true);
    void holder;
    const walk = gp.pvp.hot.ruin(2);
    await spawn({ x: walk.x, y: walk.y });
    await run(4);
    expect([...gp.combat.monsters.values()].filter((m) => m.def.key.startsWith('champion_'))).toHaveLength(1);
    expect(gp.pvp.hot.vein()).not.toBeNull();
  });
});
