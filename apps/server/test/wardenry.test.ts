import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MASTERS, WARDEN_BOSSES, loadGameData, masterOf } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createWardenStore } from '../src/engine/wardenStore.js';
import { Wardenry } from '../src/engine/wardenry.js';
import * as L from '../src/items/logic.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
afterAll(() => close());

let roll = 0.5;
let engine: GameEngine;
let gp: Gameplay;
let warden: Wardenry;
beforeEach(() => {
  roll = 0.5;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, store);
  engine.hooks = gp;
  warden = new Wardenry(engine, gp, items, data, createWardenStore(db), () => roll);
  gp.wardenry = warden;
});

function beside(master: string) {
  const i = world.data.obj.findIndex((o) => o?.k === 'warden' && o.master === master);
  return { x: i % world.W, y: Math.floor(i / world.W) + 1 };
}

let n = 0;
async function spawn(master = 'garrick', levels: Record<string, number> = {}) {
  const at = beside(master);
  const tag = `w${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(Object.entries({ hitpoints: 10, ...levels }).map(([skill, lv]) => ({ characterId: c!.id, skill, xp: xpForLevel(lv) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  const state = () => got.filter((x) => x.t === 'warden').at(-1) as Extract<ServerPacket, { t: 'warden' }>;
  const said = (re: RegExp) => got.some((x) => x.t === 'msg' && re.test(x.text));
  const send = async (pk: Record<string, unknown>) => { gp.handle(p, { t: 'warden', seq: n++, ...pk } as never); await gp.idle(); };
  const kill = async (kind: string) => {
    const m = [...gp.combat.monsters.values()].find((x) => x.def.key === kind)!;
    gp.onKill(p, m);
    await gp.idle();
  };
  return { p, got, state, said, send, kill, characterId: c!.id, data: () => gp.data.get(p.id)! };
}

describe('Wardenry', () => {
  it('puts every master in the world, and creatures for every contract', () => {
    const kinds = new Set([...gp.combat.monsters.values()].map((m) => m.def.key));
    for (const m of ['garrick', 'maren']) expect(beside(m).x).toBeGreaterThan(0);
    for (const t of [...masterOf('garrick')!.targets, ...masterOf('maren')!.targets]) expect(kinds.has(t.kinds[0]!), t.title).toBe(true);
  });

  it('gives the ledger, counts only the named creature, and pays XP and marks', async () => {
    const pl = await spawn();
    await pl.send({ act: 'open', master: 'garrick' });
    expect(pl.state().perks).toContain('ledger');
    await pl.send({ act: 'take', master: 'garrick' });
    const c = pl.state().contract!;
    expect(c).toMatchObject({ master: 'garrick' });
    expect(c.at).not.toBeNull();
    const other = c.key === 'boar' ? 'sheep' : 'boar';
    await pl.kill(other);
    expect(pl.state().contract!.left).toBe(c.total);
    for (let i = 0; i < c.total; i++) await pl.kill(c.key);
    expect(pl.state()).toMatchObject({ contract: null, marks: 3, streak: 1, done: 1 });
    const hp = data.npcs.find((x) => x.key === c.key)!.hitpoints;
    expect(pl.data().xp.wardenry).toBe(hp * c.total);
    // Kept across a logout.
    expect(await createWardenStore(db).load(pl.characterId)).toMatchObject({ marks: 3, streak: 1, contract: null });
  });

  it('pays more for the tenth contract in a row, and a thrown-back one starts the count again', async () => {
    const pl = await spawn();
    Object.assign(warden.state(pl.p.id)!, { streak: 9 });
    await pl.send({ act: 'take', master: 'garrick' });
    const c = pl.state().contract!;
    for (let i = 0; i < c.total; i++) await pl.kill(c.key);
    expect(pl.state()).toMatchObject({ marks: 15, streak: 10 });
    await pl.send({ act: 'take', master: 'garrick' });
    await pl.send({ act: 'cancel' });
    expect(pl.state()).toMatchObject({ contract: null, streak: 0, marks: 15 });
  });

  it('refuses from too far off, under the combat level, and with a contract already carried', async () => {
    const far = await spawn('garrick');
    far.p.x += 20;
    await far.send({ act: 'take', master: 'garrick' });
    expect(warden.state(far.p.id)!.contract).toBeNull();
    const weak = await spawn('maren');
    await weak.send({ act: 'take', master: 'maren' });
    expect(weak.said(/combat level 35/)).toBe(true);
    const strong = await spawn('maren', { attack: 40, strength: 40, defence: 40, hitpoints: 40 });
    await strong.send({ act: 'take', master: 'maren' });
    const first = strong.state().contract!;
    expect(['thornwolf', 'cave_grub']).toContain(first.key);
    await strong.send({ act: 'take', master: 'maren' });
    expect(strong.state().contract).toEqual(first);
  });

  it('passing a contract costs marks, and a block needs a slot from Renown', async () => {
    const pl = await spawn();
    Object.assign(warden.state(pl.p.id)!, { marks: 60, streak: 4 });
    await pl.send({ act: 'take', master: 'garrick' });
    await pl.send({ act: 'block' });
    expect(pl.said(/15 Renown/)).toBe(true);
    await pl.send({ act: 'skip' });
    expect(pl.state()).toMatchObject({ contract: null, marks: 40, streak: 4, blocked: [] });
  });

  it('now and then brings out an Elder, which counts too and does not come back', async () => {
    const pl = await spawn();
    await pl.send({ act: 'take', master: 'garrick' });
    const c = pl.state().contract!;
    roll = 0;
    await pl.kill(c.key);
    const elder = [...gp.combat.monsters.values()].find((m) => m.def.key === `elder_${c.key}`)!;
    expect(elder.def.hitpoints).toBeGreaterThan(data.npcs.find((x) => x.key === c.key)!.hitpoints * 2);
    roll = 0.5;
    gp.onKill(pl.p, elder);
    await gp.idle();
    expect(pl.state().contract!.left).toBe(c.total - 2);
    for (let i = 0; i < 301; i++) engine.step();
    await gp.idle();
    expect(gp.combat.monsters.has(elder.id)).toBe(false);
  });

  it('has the last three masters, their quarry and one of each boss', async () => {
    const kinds = new Map<string, number>();
    for (const m of gp.combat.monsters.values()) kinds.set(m.def.key, (kinds.get(m.def.key) ?? 0) + 1);
    for (const m of MASTERS) expect(beside(m.id).x, m.id).toBeGreaterThan(0);
    expect(MASTERS.flatMap((m) => m.targets.filter((t) => !kinds.has(t.kinds[0]!)).map((t) => t.kinds[0]))).toEqual([]);
    for (const boss of WARDEN_BOSSES) expect(kinds.get(boss), boss).toBe(1);
  });

  it('sells gear for marks only beside a master, and the visor works only worn and on the named creature', async () => {
    const pl = await spawn();
    await pl.send({ act: 'open', master: 'garrick' });
    const row = warden.state(pl.p.id)!;
    row.marks = 320;
    pl.p.x += 20;
    await pl.send({ act: 'buy', key: 'visor' });
    expect(warden.owns(pl.p.id, 'visor')).toBe(false);
    pl.p.x -= 20;
    await pl.send({ act: 'buy', key: 'visor' });
    await pl.send({ act: 'buy', key: 'visor' });
    await pl.send({ act: 'buy', key: 'bell' });
    expect(row).toMatchObject({ marks: 120, perks: ['ledger', 'visor'] });
    await pl.send({ act: 'take', master: 'garrick' });
    const key = pl.state().contract!.key;
    expect(warden.visor(pl.p.id, pl.data(), key)).toBe(1);
    pl.data().inv.equipment[0] = { item: 'wardens_visor', qty: 1 };
    expect(warden.visor(pl.p.id, pl.data(), key)).toBe(1.15);
    expect(warden.visor(pl.p.id, pl.data(), `elder_${key}`)).toBe(1.15);
    expect(warden.visor(pl.p.id, pl.data(), 'sheep')).toBe(1);
  });

  it('keeps vials in the satchel: none are made or lost on the way in and out', async () => {
    const pl = await spawn();
    await pl.send({ act: 'open', master: 'garrick' });
    warden.state(pl.p.id)!.marks = 120;
    await pl.send({ act: 'buy', key: 'satchel' });
    const have = () => pl.data().inv.inventory.reduce((a, s) => a + (s?.item === 'faint_fire_vial' ? s.qty : 0), 0);
    const { state } = await items.mutate(pl.characterId, (c) => L.addToInventory(data, c, 'faint_fire_vial', 3));
    pl.data().inv = state;
    await pl.send({ act: 'stow' });
    expect(have()).toBe(0);
    expect(pl.state().satchel).toEqual([['faint_fire_vial', 3]]);
    await pl.send({ act: 'unstow', key: 'faint_fire_vial' });
    expect(have()).toBe(1);
    expect((await createWardenStore(db).load(pl.characterId)).satchel).toEqual({ faint_fire_vial: 2 });
  });

  it('cuts aether into shards with the hook, and leaves a trophy from an Elder', async () => {
    const pl = await spawn('orin', { attack: 70, strength: 70, defence: 70, hitpoints: 70, wardenry: 40 });
    const dropped: [string, number][] = [];
    const real = gp.spawnGround.bind(gp);
    gp.spawnGround = ((item: string, qty: number, ...rest: [number, number, number]) => { dropped.push([item, qty]); return real(item, qty, ...rest); }) as typeof gp.spawnGround;
    Object.assign(warden.state(pl.p.id)!, { perks: ['hook'], contract: { master: 'high_warden', key: 'pebblecross_wraith', total: 3, left: 3 } });
    roll = 0;
    await pl.kill('pebblecross_wraith');
    expect(dropped).toContainEqual(['ember_shard', 80]);
    expect(dropped).toContainEqual(['void_shard', 1]); // a High Warden boss, so the Relicblades' ore can turn up
    expect(pl.state().contract!.left).toBe(2);
  });
});

describe('the Trophy Mantle', () => {
  it('is not given again while one sits in the saddlebags', async () => {
    const pl = await spawn('garrick', { wardenry: 99 });
    const d = pl.data();
    d.inv = (await items.mutate(d.characterId, (c) => { c.mount[1] = { item: 'trophy_mantle', qty: 1 }; })).state;
    await pl.send({ act: 'claim' });
    expect(d.inv.inventory.some((s) => s?.item === 'trophy_mantle')).toBe(false);
  });
});
