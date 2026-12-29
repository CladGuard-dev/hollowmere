import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { loadGameData } from '@hollowmere/game-data';
import { ATTACK_SPELLS, RUN_ENERGY_MAX, parseClientPacket, type ServerPacket } from '@hollowmere/shared';
import { World, aetherVeins } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { Magic } from '../src/engine/magic.js';
import { createMagicStore } from '../src/engine/magicStore.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const people = createPersistence(db);
afterAll(() => close());

let engine: GameEngine, gp: Gameplay, magic: Magic;
let roll = 0;
beforeEach(() => {
  roll = 0;
  engine = new GameEngine(world, people, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll);
  engine.hooks = gp;
  magic = gp.magic = new Magic(engine, gp, items, data, createMagicStore(db), () => roll);
});

let n = 0;
interface Opts { inv?: [string, number][]; weapon?: string; magicXp?: number; at?: { x: number; y: number } }
async function spawn({ inv = [], weapon, magicXp = 14_000_000, at = world.spawn }: Opts = {}) {
  const tag = `m${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 60 }).returning();
  await db.insert(characterSkills).values([{ characterId: c!.id, skill: 'hitpoints', xp: 2_000_000 }, { characterId: c!.id, skill: 'magic', xp: magicXp }]);
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  if (weapon) await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 0, itemKey: weapon, qty: 1 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 60);
  await gp.idle();
  return {
    p, got, characterId: c!.id,
    d: () => gp.data.get(p.id)!,
    state: () => got.filter((x) => x.t === 'magic').at(-1) as Extract<ServerPacket, { t: 'magic' }>,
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
  for (let i = 0; i < ticks; i++) { engine.step(); await gp.idle(); }
}
/** A creature with a clear shot from the player, who is put beside it. */
function face(pl: Player, key: string) {
  const m = [...gp.combat.monsters.values()].find((x) => x.def.key === key && !x.dead && [2, 3, 4].some((dx) => world.passable(x.x - dx, x.y) && gp.combat.inReach(x.x - dx, x.y, x.x, x.y, 8)))!;
  const dx = [2, 3, 4].find((k) => world.passable(m.x - k, m.y) && gp.combat.inReach(m.x - k, m.y, m.x, m.y, 8))!;
  engine.teleport(pl.p.id, m.x - dx, m.y);
  return m;
}

describe('aether veins', () => {
  it('stand in the world, can be mined, and split into shards at a shrine', () => {
    const veins = aetherVeins(world.data);
    expect(veins.length).toBeGreaterThanOrEqual(16);
    for (const i of veins) expect(world.data.obj[i]).toMatchObject({ t: 'rock', k: 'aether' });
    expect(data.recipes.find((r) => r.key === 'attune_fire_1')).toMatchObject({ station: 'shrine', shrine: 'fire', output: { item: 'ember_shard', qty: 10 } });
  });

  it('gives raw aether to a miner', async () => {
    const tile = aetherVeins(world.data)[0]!;
    const x = tile % world.W, y = (tile - x) / world.W;
    const at = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].find(([a, b]) => world.passable(a!, b!))!;
    const pl = await spawn({ inv: [['tin_pickaxe', 1]], at: { x: at[0]!, y: at[1]! } });
    await send(pl, { t: 'interact', objectId: tile, option: 0 });
    await run(12);
    expect(await pl.has('raw_aether')).toBeGreaterThan(0);
  });
});

describe('attack spells', () => {
  it('burn shards and Focus, and hit harder than the free strike', async () => {
    const pl = await spawn({ inv: [['ember_shard', 30]], weapon: 'starwood_staff_fire' });
    await send(pl, { t: 'magic', action: 'spell', key: '8' });
    expect(pl.state().spell).toBe(8);
    const base = gp.combat.profile(pl.p);
    const cast = magic.cast(pl.p, pl.d(), base)!;
    await gp.idle();
    expect(cast.profile.maxHit).toBeGreaterThan(base.maxHit * 2);
    expect(cast.profile.element).toBe('fire');
    expect(await pl.has('ember_shard')).toBe(30 - ATTACK_SPELLS[7].shards);
    expect(pl.state().focus).toBe(pl.state().max - ATTACK_SPELLS[7].focus);
  });

  it('are cast by fighting, and leave the free strike when the shards run out', async () => {
    const pl = await spawn({ inv: [['ember_shard', 2]], weapon: 'ash_staff_fire' });
    await send(pl, { t: 'magic', action: 'spell', key: '1' });
    const m = face(pl, 'thornwolf');
    await send(pl, { t: 'attack', npcId: m.id });
    await run(30);
    expect(await pl.has('ember_shard')).toBe(0);
    expect(pl.said(/Not enough ember shards for Spark/)).toBe(true);
    expect(pl.got.filter((x) => x.t === 'shots').length).toBeGreaterThan(2);
  });

  it('cost nothing for a staff with no orb or with nothing armed', async () => {
    const plain = await spawn({ inv: [['ember_shard', 5]], weapon: 'ash_staff' });
    await send(plain, { t: 'magic', action: 'spell', key: '1' });
    expect(magic.cast(plain.p, plain.d(), gp.combat.profile(plain.p))).toBeNull();
    const idle = await spawn({ inv: [['ember_shard', 5]], weapon: 'ash_staff_fire' });
    expect(magic.cast(idle.p, idle.d(), gp.combat.profile(idle.p))).toBeNull();
    expect(await idle.has('ember_shard')).toBe(5);
  });

  it('are refused below their level', async () => {
    const pl = await spawn({ magicXp: 0 });
    await send(pl, { t: 'magic', action: 'spell', key: '8' });
    expect(pl.state().spell).toBe(0);
    expect(pl.said(/Magic level 75/)).toBe(true);
  });

  it('keep what was armed, and the Focus left, from one visit to the next', async () => {
    const pl = await spawn({ inv: [['gale_shard', 30]], weapon: 'oak_staff_air' });
    await send(pl, { t: 'magic', action: 'spell', key: '7' });
    magic.cast(pl.p, pl.d(), gp.combat.profile(pl.p));
    await gp.idle();
    const focus = pl.state().focus;
    await gp.leave(pl.p.id);
    const row = await createMagicStore(db).load(pl.characterId);
    expect(row).toMatchObject({ spell: 7, focus });
  });

  it('refill Focus with time', async () => {
    const pl = await spawn({ inv: [['gale_shard', 30]], weapon: 'oak_staff_air' });
    await send(pl, { t: 'magic', action: 'spell', key: '1' });
    magic.cast(pl.p, pl.d(), gp.combat.profile(pl.p));
    await gp.idle();
    const low = pl.state().focus;
    await run(6);
    expect(pl.state().focus).toBeGreaterThan(low);
  });

  it('give no combat XP against a player', async () => {
    const at = { x: world.spawn.x, y: world.data.deepwildY - 40 };
    while (!world.passable(at.x, at.y) || !world.passable(at.x + 1, at.y)) at.x++;
    const a = await spawn({ inv: [['ember_shard', 20]], weapon: 'ash_staff_fire', at });
    const b = await spawn({ at: { x: at.x + 1, y: at.y } });
    await send(a, { t: 'magic', action: 'spell', key: '1' });
    roll = 0.01;
    await send(a, { t: 'attack', npcId: b.p.id });
    await run(12);
    expect(await a.has('ember_shard')).toBeLessThan(20);
    expect(a.got.some((x) => x.t === 'xp')).toBe(false);
  });
});

describe('utility spells', () => {
  const cast = (pl: Player, key: string, extra: object = {}) => send(pl, { t: 'magic', action: 'cast', key, ...extra });

  it('gild one item into coins and take the astral shard with it', async () => {
    const pl = await spawn({ inv: [['astral_shard', 5], ['wardenfire_shield', 1]] });
    await cast(pl, 'lesser_gilding', { slot: 1 });
    expect(await pl.has('wardenfire_shield')).toBe(0);
    expect(await pl.has('astral_shard')).toBe(4);
    expect(await pl.has('coins')).toBeGreaterThanOrEqual(Math.floor(1400 * 0.35));
  });

  it('keep Renown-locked spells shut and leave the pack alone', async () => {
    const pl = await spawn({ inv: [['astral_shard', 5], ['wardenfire_shield', 1]] });
    await cast(pl, 'greater_gilding', { slot: 1 });
    expect(pl.said(/30 Renown needed/)).toBe(true);
    expect(await pl.has('wardenfire_shield')).toBe(1);
    expect(await pl.has('astral_shard')).toBe(5);
    expect(pl.state().gates).toMatchObject({ homeward: '15 Renown needed', recall: '60 Renown needed' });
  });

  it('call a player home after six still seconds, then rest', async () => {
    const pl = await spawn();
    pl.d().deeds = new Map();
    gp.renownOf = () => 100;
    await cast(pl, 'homeward');
    await run(9);
    const town = world.data.settlements.find((s) => s.name === 'Thistlecombe')!;
    expect(Math.hypot(pl.p.x - town.x, pl.p.y - town.y)).toBeGreaterThan(20);
    await run(2);
    expect(Math.hypot(pl.p.x - town.x, pl.p.y - town.y)).toBeLessThan(10);
    await cast(pl, 'homeward');
    expect(pl.said(/still resting/)).toBe(true);
    // and Waystone Recall goes back
    await db.insert(itemSlots).values({ characterId: pl.characterId, container: 'inventory', slot: 20, itemKey: 'astral_shard', qty: 2 });
    pl.d().inv = await items.load(pl.characterId);
    await cast(pl, 'recall');
    expect([pl.p.x, pl.p.y]).toEqual([world.spawn.x, world.spawn.y]);
  });

  it('mend, ward and link', async () => {
    const pl = await spawn({ inv: [['astral_shard', 20]] });
    pl.d().hp = 10;
    roll = 0;
    await cast(pl, 'mend');
    expect(pl.d().hp).toBe(25);
    await cast(pl, 'ward');
    const ward = pl.state().ward;
    expect(ward).toBeGreaterThan(5);
    expect(magic.absorb(pl.p.id, 4)).toBe(0);
    expect(magic.absorb(pl.p.id, 100)).toBe(100 - (ward - 4));
    const q = await spawn({ inv: [['astral_shard', 20]] });
    await cast(q, 'soul_link');
    await cast(q, 'ward');
    await run(26);
    expect(await q.has('astral_shard')).toBe(20 - 3 - 2 + 1);
  });

  it('root the creature being fought, and split logs', async () => {
    const pl = await spawn({ inv: [['astral_shard', 9], ['ash_logs', 1], ['ash_logs', 1]], weapon: 'ash_staff' });
    const m = face(pl, 'thornwolf');
    await send(pl, { t: 'attack', npcId: m.id });
    await run(1);
    await cast(pl, 'bind_roots');
    expect(magic.held.get(m.id)!.rooted).toBeGreaterThan(engine.tick);
    pl.d().xp.fletching = 1_000_000;
    // Embervale Cinders (E21) is in the game, so it is what opens the spell, not the stand-in Renown.
    pl.d().deeds.set('E21', { deed: 'E21', step: 9, base: 0, done: true });
    await cast(pl, 'timber_shift');
    expect(await pl.has('ash_shafts')).toBe(30);
    expect(await pl.has('ash_logs')).toBe(0);
  });
});

describe('sigils and soul wicks', () => {
  const use = (pl: Player, slot: number) => send(pl, { t: 'magic', action: 'use', slot });

  it('set sigils only into staffs with sockets, up to their number, and give them back', async () => {
    const poor = await spawn({ inv: [['sigil_swift', 1]], weapon: 'ash_staff' });
    await use(poor, 0);
    expect(await poor.has('sigil_swift')).toBe(1);
    const pl = await spawn({ inv: [['sigil_swift', 1], ['sigil_leech', 1]], weapon: 'yew_staff' });
    await use(pl, 0);
    await use(pl, 1);
    expect(pl.state().sigils).toEqual(['sigil_swift']);
    expect(await pl.has('sigil_leech')).toBe(1);
    await send(pl, { t: 'magic', action: 'unsocket', key: 'sigil_swift' });
    expect(pl.state().sigils).toEqual([]);
    expect(await pl.has('sigil_swift')).toBe(1);
  });

  it('light a wick: shards saved some of the time and Focus back faster', async () => {
    const pl = await spawn({ inv: [['wraith_wick', 1], ['ember_shard', 10]], weapon: 'ash_staff_fire' });
    await use(pl, 0);
    expect(pl.state().wick).toBe('wraith_wick');
    await send(pl, { t: 'magic', action: 'spell', key: '1' });
    roll = 0;
    const m = face(pl, 'thornwolf');
    await send(pl, { t: 'attack', npcId: m.id });
    await run(3);
    expect(await pl.has('ember_shard')).toBe(10);
    expect(pl.state().focus).toBeLessThan(pl.state().max);
  });

  it('are made from their parts', () => {
    for (const key of ['cut_sigil_blank', 'inscribe_sigil_splash', 'dip_tallow_wick', 'dip_silk_wick', 'dip_wraith_wick']) {
      expect(loadGameData().recipes.some((r) => r.key === key)).toBe(true);
    }
  });
});

describe('leyline vials', () => {
  it('coat a bundle of fifty thrown blades, lending them the element and leaving staves alone', async () => {
    const pl = await spawn({ inv: [['fierce_fire_vial', 1], ['iron_knives', 48]], weapon: 'iron_knives' });
    await send(pl, { t: 'magic', action: 'use', slot: 0 });
    expect(await pl.has('fierce_fire_vial')).toBe(1); // 49 with the one in hand: not a bundle
    expect(magic.dipElement(pl.p.id, 'iron_knives')).toBeUndefined();
    const full = await spawn({ inv: [['fierce_fire_vial', 1], ['iron_knives', 49]], weapon: 'iron_knives' });
    await send(full, { t: 'magic', action: 'use', slot: 0 });
    expect(await full.has('fierce_fire_vial')).toBe(0);
    expect(magic.dipElement(full.p.id, 'iron_knives')).toBe('fire');
    expect(magic.vialBoost(full.p.id, 'fire')).toBe(1);
  });
  it('coat an orb of the same element for harder hits', async () => {
    const pl = await spawn({ inv: [['fierce_water_vial', 1], ['fierce_fire_vial', 1]], weapon: 'ash_staff_fire' });
    await send(pl, { t: 'magic', action: 'use', slot: 0 });
    expect(await pl.has('fierce_water_vial')).toBe(1);
    await send(pl, { t: 'magic', action: 'use', slot: 1 });
    expect(pl.state().vial).toBe('fierce_fire_vial');
    expect(magic.vialBoost(pl.p.id, 'fire')).toBe(1.25);
    expect(magic.vialBoost(pl.p.id, 'water')).toBe(1);
  });
});

describe('sigils and returned shards are all or nothing', () => {
  it('keeps the sigil in the staff if the staff cannot be saved', async () => {
    const pl = await spawn({ inv: [['sigil_swift', 1]], weapon: 'yew_staff_fire' });
    await send(pl, { t: 'magic', action: 'use', slot: 0 });
    const store = (magic as unknown as { store: { save: (...a: unknown[]) => Promise<void> } }).store;
    vi.spyOn(store, 'save').mockRejectedValue(new Error('database gone'));
    await send(pl, { t: 'magic', action: 'unsocket', key: 'sigil_swift' });
    expect(await pl.has('sigil_swift')).toBe(0);
    expect(pl.state().sigils).toEqual(['sigil_swift']);
  });
  it('owes nothing back for shards that were never taken', async () => {
    const pl = await spawn({ weapon: 'ash_staff_fire' });
    const m = (magic as unknown as { mine: Map<number, { linkUntil: number; linkSpent: Map<string, number> }> }).mine.get(pl.p.id)!;
    m.linkUntil = engine.tick + 100;
    (magic as unknown as { spend(...a: unknown[]): void }).spend(pl.p, pl.d(), m, 'ember_shard', 4);
    await gp.idle();
    expect([...m.linkSpent]).toEqual([]);
  });
});
