import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { CANDY_MARK, RUN_ENERGY_MAX, fairOpen, fairYear, parseClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, fairPlayers, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { FAIR, Fair } from '../src/engine/fair.js';
import { createFairStore } from '../src/engine/fairStore.js';
import { Revel } from '../src/engine/revel.js';
import { createRevelStore } from '../src/engine/revelStore.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const people = createPersistence(db);
afterAll(() => close());

const IN_SEASON = Date.UTC(2026, 11, 23, 12);
let engine: GameEngine, gp: Gameplay, fair: Fair;
let now = IN_SEASON;
let roll = 0;

beforeEach(async () => {
  now = IN_SEASON;
  roll = 0;
  engine = new GameEngine(world, people, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll);
  engine.hooks = gp;
  gp.revel = new Revel(engine, gp, items, data, createRevelStore(db), () => roll, () => now);
  await gp.revel.start();
  fair = new Fair(engine, gp, items, data, createFairStore(db), () => roll, () => now);
  gp.fair = fair;
});

let n = 0;
async function spawn(inv: [string, number][] = [], at = fair.layout.spots.get('yule')!) {
  const tag = `f${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y + 1, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values({ characterId: c!.id, skill: 'hitpoints', xp: 1200 });
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y + 1, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10);
  await gp.idle();
  return {
    p, got, characterId: c!.id,
    state: () => got.filter((x) => x.t === 'fair').at(-1) as Extract<ServerPacket, { t: 'fair' }>,
    said: (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text)),
    async has(item: string) {
      const rows = await db.select().from(itemSlots).where(and(eq(itemSlots.characterId, c!.id), eq(itemSlots.itemKey, item)));
      return rows.reduce((s, r) => s + r.qty, 0);
    },
  };
}
type Player = Awaited<ReturnType<typeof spawn>>;

const send = async (pl: Player, pk: object) => {
  const parsed = parseClientPacket(JSON.stringify({ seq: 1, ...pk }));
  expect(parsed, JSON.stringify(pk)).not.toBeNull();
  gp.handle(pl.p, parsed!);
  await gp.idle();
};
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
/** Taps something at the fair and walks until there. */
async function tap(pl: Player, key: string) {
  await send(pl, { t: 'fair', action: 'tap', key });
  for (let i = 0; i < 120 && pl.p.path.length; i++) await run(1);
  await run(1);
}
async function pelt(pl: Player, key: string) {
  await run(FAIR.THROW_EVERY_TICKS);
  await send(pl, { t: 'fair', action: 'throw', key });
}

describe('the fair’s season', () => {
  it('runs 15 December to 5 January, every year', () => {
    const at = (y: number, m: number, d: number) => fairOpen(Date.UTC(y, m - 1, d, 12));
    expect([at(2026, 12, 14), at(2026, 12, 15), at(2027, 1, 5), at(2027, 1, 6), at(2030, 12, 25)]).toEqual([false, true, true, false, true]);
    expect([fairYear(Date.UTC(2026, 11, 20)), fairYear(Date.UTC(2027, 0, 3))]).toEqual([2026, 2026]);
  });

  it('refuses everything out of season, and its props stop blocking', async () => {
    now = Date.UTC(2026, 5, 1);
    fair = new Fair(engine, gp, items, data, createFairStore(db), () => roll, () => now);
    gp.fair = fair;
    const pl = await spawn();
    expect(pl.state().open).toBe(false);
    await send(pl, { t: 'fair', action: 'tap', key: 'yule' });
    expect(pl.said(/packed up/)).toBe(true);
    expect(world.overlay).toBeNull();
  });
});

describe('the Stolen Hearthflame', () => {
  it('goes from Elder Yule to the lit pine, pays once, and hands out one lamp', async () => {
    const pl = await spawn();
    await tap(pl, 'yule');
    expect(pl.state().step).toBe(1);
    await tap(pl, 'cellar');
    expect(pl.state().step).toBe(1); // not before Bram
    await tap(pl, 'bram');
    await tap(pl, 'cellar');
    expect(pl.state().step).toBe(2);
    await tap(pl, 'drift');
    expect(await pl.has('snowball_sack')).toBe(1);
    await tap(pl, 'thief');
    for (let i = 0; i < FAIR.THIEF_HITS; i++) await pelt(pl, 'thief');
    expect(pl.state().step).toBe(3);
    await tap(pl, 'shed');
    expect(pl.state().step).toBe(3); // dark without a wick
    await tap(pl, 'bough');
    await tap(pl, 'tallow');
    await tap(pl, 'shed');
    expect(pl.state().step).toBe(4);
    await tap(pl, 'yule');
    expect(pl.state()).toMatchObject({ step: 5, done: true, lamp: true });
    for (const [item, qty] of [['frostbeard_hood', 1], ['wintumber_cape', 1], ['yule_cracker', 2], ['soul_wick', 1], ['cider_vial', 1]] as const) expect(await pl.has(item)).toBe(qty);
    const before = (await items.xp(pl.characterId)).cooking ?? 0;
    await send(pl, { t: 'fair', action: 'lamp', key: 'cooking' });
    await send(pl, { t: 'fair', action: 'lamp', key: 'cooking' });
    expect(((await items.xp(pl.characterId)).cooking ?? 0) - before).toBe(500);
    await tap(pl, 'yule');
    expect(await pl.has('yule_cracker')).toBe(2);
  }, 60_000);

  it('waits for room rather than losing the rewards', async () => {
    const pl = await spawn(Array.from({ length: 27 }, () => ['tin_dagger', 1] as [string, number]));
    await db.update(fairPlayers).set({ step: 4 }).where(eq(fairPlayers.characterId, pl.characterId));
    await gp.fair!.join(pl.p, gp.data.get(pl.p.id)!);
    await tap(pl, 'yule');
    expect(pl.state().step).toBe(4);
    expect(await pl.has('frostbeard_hood')).toBe(0);
  });
});

describe('Hearth Tokens', () => {
  it('are earned by pelting imps and baking', async () => {
    const pl = await spawn([['snowball_sack', 1], ['coins', 100]]);
    await tap(pl, 'drift');
    const pad = fair.layout.impPads[fair.imps[0]!.pad]!;
    engine.teleport(pl.p.id, pad.x, pad.y);
    await pelt(pl, 'imp0');
    expect(pl.state().tokens).toBe(1);
    for (const s of ['flour', 'currants', 'apples']) await tap(pl, s);
    expect(pl.got.filter((x) => x.t === 'msg' && /You pay 10 coins/.test(x.text))).toHaveLength(3);
    await tap(pl, 'oven');
    expect(await pl.has('mince_pie')).toBe(1);
    expect(pl.state().tokens).toBe(1 + FAIR.BAKE_TOKENS);
  });

  it('are only spent when there are enough, and the goods and the price go together', async () => {
    const pl = await spawn();
    await tap(pl, 'quartermaster');
    await send(pl, { t: 'fair', action: 'buy', key: 'pyjamas' });
    expect(await pl.has('pyjama_top')).toBe(0);
    await db.update(fairPlayers).set({ tokens: 80 }).where(eq(fairPlayers.characterId, pl.characterId));
    await gp.fair!.join(pl.p, gp.data.get(pl.p.id)!);
    await Promise.all([send(pl, { t: 'fair', action: 'buy', key: 'pyjamas' }), send(pl, { t: 'fair', action: 'buy', key: 'pyjamas' })]);
    expect(await pl.has('pyjama_top')).toBe(1);
    expect(await pl.has('pyjama_legs')).toBe(1);
    expect(pl.state().tokens).toBe(5);
  });
});

describe('festive goods', () => {
  it('a mince pie is two bites', async () => {
    const pl = await spawn([['mince_pie', 1]]);
    gp.data.get(pl.p.id)!.hp = 1;
    await send(pl, { t: 'item', slot: 0, action: 'eat' });
    expect(await pl.has('mince_pie')).toBe(0);
    expect(await pl.has('half_mince_pie')).toBe(1);
    expect(pl.p.warmUntil).toBeGreaterThan(engine.tick);
  });

  it('the candy-cane wrap changes only how a staff looks to others', async () => {
    const pl = await spawn([['candy_wrap', 1]]);
    await send(pl, { t: 'fair', action: 'use', key: 'candy_wrap' });
    const d = gp.data.get(pl.p.id)!;
    d.inv.equipment[0] = { item: 'ash_staff', qty: 1 };
    gp.sendItems(pl.p, d);
    expect(pl.p.gear![0]).toBe('ash_staff' + CANDY_MARK);
    expect(d.inv.equipment[0].item).toBe('ash_staff');
  });

  it('a Yuletide Cracker gives one prize and two tokens each, and leaves Revel Crackers alone', async () => {
    const a = await spawn([['yule_cracker', 1], ['revel_cracker', 1]]);
    const b = await spawn();
    await send(a, { t: 'cracker', action: 'request', target: b.p.id });
    await send(b, { t: 'cracker', action: 'accept', target: a.p.id });
    expect(await a.has('yule_cracker')).toBe(0);
    expect(await a.has('revel_cracker')).toBe(1);
    expect(a.state().tokens).toBe(2);
    expect(b.state().tokens).toBe(2);
  });
});
