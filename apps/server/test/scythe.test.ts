import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { DEEPWILD_BAND, World, inDeepwild, pvpSites } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createLootKeys } from '../src/engine/lootKeyStore.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';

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
  });
afterAll(() => close());

let n = 0;
const STRONG = { attack: 40, strength: 40, defence: 40, hitpoints: 40 };
interface Opts { inv?: [string, number][]; worn?: [number, string][]; hp?: number; trusted?: boolean; role?: string }
async function spawn(at: { x: number; y: number }, { inv = [], worn = [], hp = 40, trusted = true, role = 'player' }: Opts = {}) {
  const tag = `v${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp }).returning();
  await db.insert(characterSkills).values(Object.entries(STRONG).map(([skill, level]) => ({ characterId: c!.id, skill, xp: xpForLevel(level) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  for (const [slot, item] of worn) await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot, itemKey: item, qty: 1 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, 'wayfarer', role);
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
const admin = (at: { x: number; y: number }, opts: Opts = {}) => spawn(at, { role: 'admin', worn: [[0, 'reaper_scythe']], ...opts });
const died = (a: Pl) => a.got.some((x) => x.t === 'died');
const town = () => {
  const { x, y } = world.spawn;
  const spots = [...Array(12).keys()].map((i) => ({ x: x + i, y })).filter((s) => world.passable(s.x, s.y));
  expect(inDeepwild(world, x, y)).toBe(false);
  return spots;
};
const xpOf = (a: Pl) => Object.values(a.data().xp).reduce((n, v) => n + v, 0);

describe("the admin's scythe", () => {
  it('kills a player in one touch, in town and from across the screen, and takes nothing', async () => {
    const s = town();
    const a = await admin(s[0]!);
    const b = await spawn(s.at(-1)!, { inv: [['coins', 500], ['pike', 1]], trusted: false });
    const before = xpOf(a);
    attack(a, b);
    await gp.idle();
    expect(died(b)).toBe(true);
    expect(b.data().hp).toBe(40);
    expect(await bag(b.characterId)).toEqual(['coins', 'pike']);
    expect(xpOf(a)).toBe(before);
    expect(b.said(/scythe takes you/)).toBe(true);
    await run(3);
    expect(b.got.filter((x) => x.t === 'died')).toHaveLength(1);
  });

  it('kills in the Deepwild with no mark, key or spoils', async () => {
    const [p, q] = spot(20);
    const a = await admin(p!);
    const b = await spawn(q!, { inv: [['coins', 500], ['voidalloy_bar', 1]] });
    attack(a, b);
    await run(3);
    expect(died(b)).toBe(true);
    expect(await bag(b.characterId)).toEqual(['coins', 'voidalloy_bar']);
    expect(await bag(a.characterId)).toEqual(['reaper_scythe']);
    expect(gp.pvp.skullOf(a.data())).toBe('NONE');
    expect(gp.pvp.results).toHaveLength(0);
  });

  it('is only ever touched on purpose: no blow of its own', async () => {
    const s = town();
    const a = await admin(s[0]!);
    const b = await spawn(s[1]!);
    gp.combat.hunt(a.p.id, b.p.id);
    await run(8);
    expect(died(b)).toBe(false);
  });

  it('does nothing for anyone who is not an admin, moderators included', async () => {
    for (const role of ['player', 'moderator']) {
      const s = town();
      const a = await spawn(s[0]!, { role, worn: [[0, 'reaper_scythe']] });
      const b = await spawn(s[1]!);
      attack(a, b);
      await run(3);
      expect(died(b)).toBe(false);
      expect(gp.reaping(a.data())).toBe(false);
    }
  });

  it('stops the moment the role is taken away', async () => {
    const s = town();
    const a = await admin(s[0]!);
    const b = await spawn(s[1]!);
    gp.setRole(a.p.id, 'player');
    attack(a, b);
    await run(3);
    expect(died(b)).toBe(false);
  });

  it('cannot be equipped by a player, or dropped by anyone', async () => {
    const s = town();
    const b = await spawn(s[0]!, { inv: [['reaper_scythe', 1]] });
    gp.handle(b.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await run(1);
    expect(b.data().inv.equipment[0]).toBeNull();
    const a = await spawn(s[1]!, { role: 'admin', inv: [['reaper_scythe', 1]] });
    gp.handle(a.p, { t: 'item', seq: 1, slot: 0, action: 'drop' });
    await run(1);
    expect(a.data().inv.inventory[0]?.item).toBe('reaper_scythe');
    gp.handle(a.p, { t: 'item', seq: 2, slot: 0, action: 'equip' });
    await run(1);
    expect(a.data().inv.equipment[0]?.item).toBe('reaper_scythe');
  });

  it('is handed over by /scythe, once, to an admin only', async () => {
    const s = town();
    const a = await spawn(s[0]!, { role: 'admin' });
    gp.chatCommand(a.p, '/scythe');
    await run(1);
    gp.chatCommand(a.p, '/scythe');
    await run(1);
    expect(await bag(a.characterId)).toEqual(['reaper_scythe']);
    const m = await spawn(s[1]!, { role: 'moderator' });
    gp.chatCommand(m.p, '/scythe');
    gp.chatCommand(a.p, `/give ${m.p.name} reaper_scythe`);
    await run(1);
    expect(await bag(m.characterId)).toEqual([]);
  });

  it('fells any creature in one touch, quest bosses too, and earns nothing by it', async () => {
    const boss = [...gp.combat.monsters.values()].find((m) => m.def.quest)!;
    const beast = [...gp.combat.monsters.values()].find((m) => !m.def.quest && !m.def.slam)!;
    for (const m of [boss, beast]) {
      const a = await admin({ x: m.x + 1, y: m.y });
      m.dead = false;
      const before = xpOf(a);
      const killed = a.data().counters.get('kills') ?? 0;
      gp.handle(a.p, { t: 'attack', seq: 1, npcId: m.id });
      await gp.idle();
      expect(m.dead).toBe(true);
      expect(xpOf(a)).toBe(before);
      expect(a.data().counters.get('kills') ?? 0).toBe(killed);
    }
  });
});
