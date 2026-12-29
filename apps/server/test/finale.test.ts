// The last quest, with stand-ins for the quests that are not written yet: hidden until all ninety-nine are
// there, then played through by a test character to the cape, the hall, the trim and the teleports.
import { afterAll, describe, expect, it } from 'vitest';
import { xpForLevel, RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { BEFORE_FINALE, CAPE, CAPE_TRIMMED, FINALE_ID, MAX_RENOWN, RENOWN_BY_TIER, SkillId, loadGameData, finaleReady } from '@hollowmere/game-data';
import { SOVEREIGN_NAME, World, inSovereign, raiseSovereign, spawnMonsters } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { Finale } from '../src/engine/finale.js';
import { createDeedService } from '../src/engine/deeds.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import * as L from '../src/items/logic.js';

const built = new Set(loadGameData().deeds.map((q) => q.id));
const TIERS = { E: 'errand', T: 'tale', S: 'saga' } as const;
const standIns = BEFORE_FINALE.filter((id) => !built.has(id)).map((id) => ({
  id, name: `Stand-in ${id}`, tier: TIERS[id[0] as 'E'], giver: { npc: 'inn', home: 'Duskwater' }, offer: ['.'],
  steps: [{ text: '.', check: { kind: 'talk' as const, npc: 'inn', home: 'Duskwater' } }], reward: {},
}));
const data = loadGameData(standIns);
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, items, data, () => 0.5, undefined, createProgressService(db), undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
const before = spawnMonsters(new World());
const finale = (gp.finale = new Finale(engine, gp, items, data));
const hall = finale.hall;
afterAll(async () => { await gp.idle(); await close(); });

function beside(npc: string, home: string) {
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const o = world.object(x, y);
    if (o?.t !== 'npc' || o.k !== npc || o.home !== home) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy! };
  }
  throw new Error(`no ${npc} in ${home}`);
}
let n = 0;
async function character(done: readonly string[], inv: [string, number][] = [], at = world.spawn) {
  const tag = `f${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 99 }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'magic' ? 1 : 99) })));
  if (done.length) await db.insert(characterDeeds).values(done.map((deed) => ({ characterId: c!.id, deed, step: 1, base: 0, done: true, completedAt: new Date() })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  return { account: a!.id, id: c!.id, tag };
}
async function play(who: Awaited<ReturnType<typeof character>>, at: { x: number; y: number }) {
  const got: ServerPacket[] = [];
  const p = engine.join(who.account, who.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, who.id, 99, 'wayfarer');
  await gp.idle();
  const d = () => gp.data.get(p.id)!;
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const talk = async () => { gp.handle(p, { t: 'deed', seq: 1, id: FINALE_ID }); await gp.idle(); await gp.idle(); };
  const go = (to: { x: number; y: number }) => engine.teleport(p.id, to.x, to.y);
  const knock = async () => { gp.handle(p, { t: 'interact', seq: 1, objectId: hall.door.y * world.W + hall.door.x, option: 0 }); await gp.idle(); };
  const teleport = async (to: string) => { gp.handle(p, { t: 'teleport', seq: 1, to }); await gp.idle(); };
  const owned = () => [...d().inv.inventory, ...d().inv.bank, ...d().inv.equipment].flatMap((s) => (s && (s.item === CAPE || s.item === CAPE_TRIMMED) ? [s.item] : []));
  return { p, got, d, last, talk, go, knock, teleport, owned, quit: async () => { await gp.leave(p.id); engine.leave(p.id); } };
}

// what a finisher of the first hundred quests holds; errands written since are not part of the finale
const HUNDRED = 280;
describe('the finale stays out until every other quest is in', () => {
  it('is hidden with one of the ninety-nine missing', () => {
    expect(finaleReady(new Set(BEFORE_FINALE))).toBe(true);
    for (const id of BEFORE_FINALE) expect(finaleReady(new Set(BEFORE_FINALE.filter((q) => q !== id))), id).toBe(false);
  });
  it('appears with all of them, and the later Hollowmere errands add Renown past the finisher.s 280', () => {
    expect(data.finale).toBe(true);
    expect(BEFORE_FINALE).toHaveLength(99);
    expect(data.deeds).toHaveLength(113); // Palehythe's ten are no part of the gate
    expect(data.deeds.reduce((a, q) => a + RENOWN_BY_TIER[q.tier], 0)).toBe(MAX_RENOWN);
  });
  it('has a real person or creature for every step', () => {
    for (const s of data.deedMap.get(FINALE_ID)!.steps) if (s.check.kind === 'talk' || s.check.kind === 'deliver') expect(() => beside((s.check as { npc: string }).npc, (s.check as { home: string }).home)).not.toThrow();
  });
  it('raises the hall without moving a single creature, sealed from the outside', () => {
    expect(raiseSovereign(world)).toBe(hall);
    expect(spawnMonsters(world)).toEqual(before);
    expect(world.findPath(hall.outside.x, hall.outside.y, (x, y) => inSovereign(hall, x, y), 5000)).toBeNull();
    expect(world.findPath(hall.inside.x, hall.inside.y, (x, y) => Math.max(Math.abs(x - hall.chronicler.x), Math.abs(y - hall.chronicler.y)) === 1, 5000)).not.toBeNull();
  });
});

describe('the last quest, played through', () => {
  it('will not start one quest short', async () => {
    const who = await character(BEFORE_FINALE.slice(1));
    const me = await play(who, beside('reeve', 'Thistlecombe'));
    await me.talk();
    expect(me.d().deeds.has(FINALE_ID)).toBe(false);
    me.go(hall.outside);
    await me.knock();
    expect(inSovereign(hall, me.p.x, me.p.y)).toBe(false);
    await me.quit();
  });

  it('goes from the Reeve to the cape, the hall, the trim and the teleports', async () => {
    const stacks = (item: string, qty: number) => (data.itemMap.get(item)!.stackable ? [[item, qty] as [string, number]] : Array.from({ length: qty }, () => [item, 1] as [string, number]));
    const who = await character(BEFORE_FINALE);
    for (const [i, [item, qty]] of [...stacks('celestial_logs', 20), ...stacks('voidalloy_bar', 8), ...stacks('voidweave_thread', 10)].entries()) await db.insert(itemSlots).values({ characterId: who.id, container: 'inventory', slot: i, itemKey: item, qty });

    const me = await play(who, beside('reeve', 'Thistlecombe'));
    expect(me.last('deeds')!.renown).toBe(HUNDRED - RENOWN_BY_TIER.saga);
    await me.talk();
    expect(me.d().deeds.get(FINALE_ID)).toMatchObject({ step: 0, done: false });
    const steps = data.deedMap.get(FINALE_ID)!.steps;
    for (let i = 0; i < steps.length - 1; i++) {
      const c = steps[i]!.check;
      me.go(hall.outside);
      await me.knock();
      expect(inSovereign(hall, me.p.x, me.p.y), `door before step ${i}`).toBe(false);
      if (c.kind === 'talk' || c.kind === 'deliver') { me.go(beside(c.npc, c.home!)); await me.talk(); }
      else if (c.kind === 'stat') { gp.bump(me.p, me.d(), c.stat, 1); await gp.idle(); await gp.idle(); }
      expect(me.d().deeds.get(FINALE_ID)!.step, `step ${i}`).toBe(i + 1);
    }
    expect(me.owned()).toEqual([]);
    me.go(hall.outside);
    await me.knock();
    expect({ x: me.p.x, y: me.p.y }).toEqual(hall.inside);
    me.go(beside('chronicler', 'Thistlecombe'));
    await me.talk();
    expect(me.d().deeds.get(FINALE_ID)!.done).toBe(true);
    expect(me.last('deeds')!.renown).toBe(HUNDRED);
    // gilded at once: Palehythe's sagas are still to do, and take nothing from it
    expect(me.owned()).toEqual([CAPE_TRIMMED]);
    expect(me.last('finale')!.deeds).toHaveLength(100);

    // wearing it, Magic 1 goes anywhere; without it, no
    const far = 'Brackenford'; // not a waystone, which Renown opens by itself
    me.go(world.spawn);
    await me.teleport(far);
    expect({ x: me.p.x, y: me.p.y }).toEqual({ x: world.spawn.x, y: world.spawn.y });
    const slot = me.d().inv.inventory.findIndex((s) => s?.item === CAPE_TRIMMED);
    gp.handle(me.p, { t: 'item', seq: 1, action: 'equip', slot } as never);
    await gp.idle();
    expect(finale.wearsCape(me.d())).toBe(true);
    await me.teleport(far);
    expect({ x: me.p.x, y: me.p.y }).not.toEqual({ x: world.spawn.x, y: world.spawn.y });
    await me.teleport(SOVEREIGN_NAME);
    expect(inSovereign(hall, me.p.x, me.p.y)).toBe(true);
    await me.quit();

  });

  it('leaves a cape already worn exactly as it was when new sagas arrive, perks and all', async () => {
    const who = await character([...BEFORE_FINALE, FINALE_ID]);
    await db.insert(itemSlots).values({ characterId: who.id, container: 'equipment', slot: L.EQUIP_SLOTS.indexOf('back'), itemKey: CAPE_TRIMMED, qty: 1 });
    data.deeds.push({ ...data.deedMap.get('S19')!, id: 'S90', name: 'A newer saga' });
    data.deedMap.set('S90', data.deeds.at(-1)!);
    const me = await play(who, world.spawn);
    expect(me.d().inv.equipment[L.EQUIP_SLOTS.indexOf('back')]?.item).toBe(CAPE_TRIMMED);
    expect(me.owned()).toEqual([CAPE_TRIMMED]);
    expect(me.got.filter((m) => m.t === 'msg' && /Chronicle Cape/.test(m.text))).toEqual([]);
    expect(finale.wearsCape(me.d())).toBe(true);
    await me.teleport('Brackenford');
    expect({ x: me.p.x, y: me.p.y }).not.toEqual({ x: world.spawn.x, y: world.spawn.y });
    await me.teleport(SOVEREIGN_NAME);
    expect(inSovereign(hall, me.p.x, me.p.y)).toBe(true);
    await me.quit();
    data.deeds.pop();
    data.deedMap.delete('S90');
  });

  it('gives a finisher the cape again if it is gone, and puts others found in the hall back outside', async () => {
    const who = await character([...BEFORE_FINALE, FINALE_ID]);
    const me = await play(who, world.spawn);
    expect(me.owned()).toEqual([CAPE_TRIMMED]);
    await me.quit();
    const stray = await play(await character([], [], hall.inside), hall.inside);
    expect({ x: stray.p.x, y: stray.p.y }).toEqual(hall.outside);
    await stray.quit();
  });
});

describe('the cape', () => {
  it('is not given again while one sits in the saddlebags', async () => {
    const who = await character([FINALE_ID]);
    await db.insert(itemSlots).values({ characterId: who.id, container: 'mount', slot: 1, itemKey: CAPE_TRIMMED, qty: 1 });
    const w = await play(who, world.spawn);
    expect(w.owned()).toEqual([]);
    expect(w.d().inv.mount[1]?.item).toBe(CAPE_TRIMMED);
    await w.quit();
  });
});
