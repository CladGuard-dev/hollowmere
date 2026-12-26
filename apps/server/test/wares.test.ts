/** The hearthwares on the live rules: what the 200 must keep to, and that their new powers do what they say. */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData, PERK_CAPS, WARE_SKILL, WORK_SETS, wareItems, FINDS } from '@hollowmere/game-data';
import { BALANCE, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { DRIFT_MIN, Market } from '../src/engine/market.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createMemoryListings } from '../src/engine/listings.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createStandingService } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

BALANCE.makeTicks = 0;
const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, undefined, undefined, undefined, createMemoryListings(), undefined, undefined, undefined, undefined, standing);
  engine.hooks = gp;
});
afterAll(() => close());

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
let n = 0;
interface Opts { trusted?: boolean; levels?: number }
async function spawn(at: { x: number; y: number }, inv: [string, number][] = [], opts: Opts = {}) {
  const tag = `e${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : opts.levels ?? 1) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (opts.trusted) await standing.grant(a!.id);
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  for (const x of data.achievements) d.ach.add(x.key); // their coin rewards would muddy the counts
  const h = async (pk: object) => { gp.handle(p, { seq: 1, ...pk } as never); await settle(); };
  const count = (item: string) => d.inv.inventory.reduce((acc, s) => acc + (s?.item === item ? s.qty : 0), 0);
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  return { id: a!.id, p, d, h, count, said, last };
}


const wear = async (s: Awaited<ReturnType<typeof spawn>>, keys: string[]) => {
  for (const k of keys) {
    const slot = ['weapon', 'head', 'body', 'legs', 'hands', 'feet', 'offhand', 'back'].indexOf(data.itemMap.get(k)!.equip!.slot);
    s.d.inv.equipment[slot] = { item: k, qty: 1 };
  }
};

describe('the hearthwares', () => {
  it('gives every skill ten, and every one a use', () => {
    for (const s of data.skills) expect(wareItems.filter((i) => WARE_SKILL[i.key!] === s.id), s.id).toHaveLength(10);
    for (const w of wareItems) {
      const i = data.itemMap.get(w.key!)!;
      const used = i.equip || i.heal || i.potion || i.ammo || i.feed || i.calm || i.treat || data.recipes.some((r) => r.inputs.some((x) => x.item === i.key));
      expect(used, i.key).toBeTruthy();
      expect(FINDS.some((f) => f.item === i.key) || data.recipes.some((r) => r.output?.item === i.key), `${i.key} can be got`).toBe(true);
    }
  });
  it('keeps every work outfit to four pieces a free player can reach', () => {
    for (const w of WORK_SETS) {
      const pieces = data.items.filter((i) => i.set === w.id);
      expect(pieces.map((i) => i.equip!.slot).sort(), w.id).toEqual(['body', 'feet', 'hands', 'head']);
      for (const i of pieces) expect(Math.max(...i.equip!.requires.map((r) => r.level)), i.key).toBeLessThanOrEqual(75);
    }
  });
  it('never lets worn bonuses of one kind pass their limit, one thing to a slot', () => {
    const best: Record<string, Record<string, number>> = {};
    // jewellery may overlap with work clothes: the server holds the total to PERK_CAPS
    for (const i of data.items) if (i.perk && i.equip && !['neck', 'ring'].includes(i.equip.slot)) {
      const kind = `${i.perk.kind}:${i.perk.skill}`, slots = (best[kind] ??= {});
      slots[i.equip.slot] = Math.max(slots[i.equip.slot] ?? 0, i.perk.amount);
    }
    for (const [kind, slots] of Object.entries(best)) expect(Object.values(slots).reduce((a, b) => a + b, 0), kind).toBeLessThanOrEqual(PERK_CAPS[kind.split(':')[0] as keyof typeof PERK_CAPS]);
  });
  it('never pays more at a shop than the materials would fetch with the best savings on', () => {
    const rate = data.shops.find((s) => s.key === 'general_store')!;
    expect(rate).toBeTruthy();
    for (const r of data.recipes.filter((x) => x.output && WARE_SKILL[x.output.item])) {
      const out = data.itemMap.get(r.output!.item)!;
      if (!out.tradeable) continue;
      const price = rate.stock.find((e) => r.inputs.some((i) => i.item === e.item))?.price;
      if (price === undefined || r.inputs.some((i) => !rate.stock.some((e) => e.item === i.item))) continue; // only what can be bought outright can loop
      const cost = r.inputs.reduce((a, i) => a + rate.stock.find((e) => e.item === i.item)!.price * i.qty, 0);
      expect(Math.floor(out.value * 0.5) * r.output!.qty! * 1.25, r.key).toBeLessThan(cost * 0.9);
    }
  });
  it('makes nothing too cheap for the Exchange to buy', () => {
    const market = new Market(data);
    for (const w of wareItems) if (market.deals(w.key!)) expect(market.bid(w.key!, DRIFT_MIN), w.key).toBeGreaterThanOrEqual(1);
  });
  it('keeps a saga-gated thing shut until the saga is done', async () => {
    const r = data.recipes.find((x) => x.deed && x.station === 'anvil' && WARE_SKILL[x.output!.item])!;
    const anvil = world.data.obj.findIndex((o) => o?.t === 'anvil'), x = anvil % world.W, y = Math.floor(anvil / world.W);
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => world.passable(x + a!, y + b!))!;
    const s = await spawn({ x: x + dx!, y: y + dy! }, [['coins', 1]]);
    await s.h({ t: 'make', recipe: r.key });
    expect(s.said(/Only someone who has finished/)).toBe(true);
    expect(s.count(r.output!.item)).toBe(0);
  });
  it('counts a set only when all four are on', async () => {
    const set = WORK_SETS.find((w) => w.effect === 'field_anvil')!, keys = data.items.filter((i) => i.set === set.id).map((i) => i.key);
    const s = await spawn({ x: world.spawn.x, y: world.spawn.y }, []);
    await wear(s, keys.slice(0, 3));
    expect(gp.has(s.d, 'field_anvil')).toBe(false);
    await wear(s, keys.slice(3));
    expect(gp.has(s.d, 'field_anvil')).toBe(true);
  });
  it('adds up a worn perk, and only for its own skill', async () => {
    const worn = data.items.filter((i) => i.set === 'woodcutting');
    const s = await spawn({ x: world.spawn.x, y: world.spawn.y }, []);
    await wear(s, worn.map((i) => i.key));
    expect(gp.perk(s.d, 'gather', 'woodcutting')).toBe(15);
    expect(gp.perk(s.d, 'gather', 'mining')).toBe(0);
  });
});
