/** Phase 5: the Sanctum's war, the tally, champions and mutated contract creatures. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { HEARTH, RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { CROSSFIRE, World } from '@hollowmere/world';
import { ARENA, factionOf } from '../src/engine/arena.js';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
let roll = 0.99;
beforeAll(async () => {
  await openGate(db);
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db), createStandingService(db));
  engine.hooks = gp;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
type Spot = { x: number; y: number };
let n = 0;
async function newcomer(at: Spot) {
  const tag = `p${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(80) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = () => gp.data.get(a!.id)!;
  const give = async (item: string, qty: number) => { d().inv = (await items.mutate(d().characterId, (x) => L.addToInventory(data, x, item, qty), 'item')).state; };
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x): x is Extract<ServerPacket, { t: T }> => x.t === t).at(-1);
  return { p, d, got, give, said, last, has: (item: string) => L.countOf(d().inv, item) };
}

const open = (() => {
  for (let y = 60; y < world.H - 60; y++) for (let x = 60; x < world.W - 60; x++) {
    let clear = true;
    for (let dy = -6; dy <= 6 && clear; dy++) for (let dx = -6; dx <= 6; dx++) if (!world.passable(x + dx, y + dy) || world.data.obj[(y + dy) * world.W + x + dx]) { clear = false; break; }
    if (clear) return { x, y };
  }
  throw new Error('no open ground');
})();
/* the private parts of combat these tests reach into */
type Inner = { wound(p: unknown, d: unknown, m: unknown, dmg: number, skill: string): void; monsterTick(m: unknown): void };
const inner = () => gp.combat as unknown as Inner;
const zealot = (kind: string) => [...gp.combat.monsters.values()].find((m) => m.def.key === kind && !m.dead && Math.abs(m.x - CROSSFIRE.x) < 14)!;
const put = (m: ReturnType<typeof zealot>, x: number, y: number) => { m.x = x; m.y = y; m.sx = x; m.sy = y; };
const keys = () => [...(gp as unknown as { ground: Map<number, { item: string; owner: number }> }).ground.values()].filter((g) => g.item === 'sanctum_key');

describe('the war in the crossfire', () => {
  it('knows who is on whose side, and sends a zealot at the nearest of another', async () => {
    const who = await newcomer({ x: CROSSFIRE.x, y: CROSSFIRE.y + 9 });
    const sun = zealot('solari_zealot'), shade = zealot('umbral_zealot');
    expect(factionOf(sun.def.key)).toBe('Solari');
    expect(factionOf('champion_umbral_zealot')).toBe('Umbral');
    expect(factionOf('field_rat')).toBeUndefined();
    const spot = gp.arena.rival(sun, 40);
    expect(factionOf(spot!.def.key)).not.toBe('Solari');
    expect(shade).toBeDefined();
    engine.leave(who.p.id);
    await settle();
  });

  it('builds a Sanctum Key from the tally, and counts a champion for several', async () => {
    const who = await newcomer(open);
    const sun = zealot('solari_zealot');
    for (let i = 0; i < ARENA.tally - 1; i++) gp.arena.fallen(sun, who.p);
    expect(who.d().counters.get('zealot_tally')).toBe(ARENA.tally - 1);
    const before = keys().length;
    gp.arena.fallen(sun, who.p);
    await settle();
    expect(keys().length).toBe(before + 1);
    expect((await progress.loadCounters(who.d().characterId)).get('zealot_tally')).toBe(0);
    gp.arena.fallen({ ...sun, def: { ...sun.def, key: 'champion_solari_zealot' } }, who.p);
    await settle();
    expect(who.d().counters.get('zealot_tally')).toBe(ARENA.champion);
  });

  it('gives no tally to one who only nicked what its rivals cut down', async () => {
    const who = await newcomer(open);
    const shade = zealot('umbral_zealot');
    shade.strife = shade.def.hitpoints - 2;
    shade.hp = 2;
    inner().wound(who.p, who.d(), shade, 2, 'attack');
    await settle();
    expect(shade.dead).toBe(true);
    expect(who.d().counters.get('zealot_tally') ?? 0).toBe(0);
  });

  it('brings a champion to the fighting while someone is there, and only one', async () => {
    const who = await newcomer(open);
    // beside one of the posts in the chamber (the breaches need a quest: the test walks past the check)
    const post = zealot('solari_zealot');
    const spot = [[0, 2], [2, 0], [-2, 0], [0, -2]].map(([x, y]) => [post.sx + x!, post.sy + y!] as const).find(([x, y]) => world.passable(x, y))!;
    const barred = engine.barred;
    engine.barred = null;
    engine.teleport(who.p.id, spot[0], spot[1]);
    engine.barred = barred;
    expect([who.p.x, who.p.y]).toEqual([...spot]);
    engine.tick += 10 - (engine.tick % 10);
    gp.arena.tick();
    gp.arena.tick();
    const champions = [...gp.combat.monsters.values()].filter((m) => m.def.key.startsWith('champion_'));
    expect(champions.length).toBe(1);
    expect(who.said(/Champion strides/)).toBe(true);
    engine.leave(who.p.id);
    await settle();
  });
});

describe('mutated contract creatures', () => {
  it('comes back now and then on hard contracts only, and its channel can be broken', async () => {
    const who = await newcomer(open);
    roll = 0;
    expect(gp.arena.mutate(who.p, 'field_rat', 'garrick', open.x, open.y)).toBe(false);
    roll = 0.99;
    expect(gp.arena.mutate(who.p, 'bog_horror', 'vex', open.x, open.y)).toBe(false);
    roll = 0;
    const rolls = [0, 0.9];
    const was = roll;
    Object.defineProperty(gp.arena, 'rand', { value: () => rolls.shift() ?? was, configurable: true });
    expect(gp.arena.mutate(who.p, 'bog_horror', 'vex', open.x, open.y)).toBe(true);
    roll = 0.99;
    const m = [...gp.combat.monsters.values()].find((x) => x.def.key === 'mutant_bog_horror')!;
    m.target = who.p.id;
    engine.tick += ARENA.channelEvery;
    gp.arena.tick();
    expect(m.channel).toBeDefined();
    inner().wound(who.p, who.d(), m, m.channel!.left, 'attack');
    expect(m.channel).toBeUndefined();
    expect(who.said(/break .* channel/)).toBe(true);
  });
});
