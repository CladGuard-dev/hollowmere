import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { xpForLevel } from '@hollowmere/shared';
import { RENOWN_BY_TIER, SkillId, bulkHandOver, loadGameData, taleRecipes, taleUnlocks, unlockMap } from '@hollowmere/game-data';
import { World, raiseSovereign } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import * as L from '../src/items/logic.js';
import { RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createDeedService } from '../src/engine/deeds.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { BALANCE } from '@hollowmere/shared';

// making takes time in the game (balance.ts); these tests are about what is made, not how long it takes
BALANCE.makeTicks = 0;

const data = loadGameData();
const SKILLS = SkillId.options;
const world = new World();
// The last quest ends in the Sovereign Hall, which the server raises when the game holds that quest.
if (data.finale) raiseSovereign(world);
const { db, sql, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
let n = 0;

function boot() {
  engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.5, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
  gp.islandAccess = 'open'; // the island's tales are played here too; who may go there is palehythe.test.ts's business
}
beforeAll(boot);
afterAll(async () => { await gp.idle(); await close(); });

/** A walkable tile beside the named person, as the world file places them. */
function beside(npc: string, home: string) {
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const o = world.object(x, y);
    if (o?.t !== 'npc' || o.k !== npc || o.home !== home) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy! };
  }
  throw new Error(`no ${npc} in ${home}`);
}

async function character(skills: Partial<Record<string, number>> = {}, inv: [string, number][] = []) {
  const tag = `d${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: world.spawn.x, y: world.spawn.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skills[skill] ?? (skill === 'hitpoints' ? 10 : 1)) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  return { account: a!.id, id: c!.id, tag };
}
async function play(who: Awaited<ReturnType<typeof character>>, at: { x: number; y: number }) {
  const got: ServerPacket[] = [];
  const p = engine.join(who.account, who.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, who.id, 10, 'wayfarer');
  await gp.idle();
  const last = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t).at(-1) as Extract<ServerPacket, { t: T }> | undefined;
  const talk = async (id?: string) => { gp.handle(p, { t: 'deed', seq: 1, ...(id ? { id } : {}) }); await gp.idle(); };
  const count = async (stat: string, k: number) => { gp.bump(p, (gp as unknown as { data: Map<number, never> }).data.get(p.id)!, stat, k); await gp.idle(); await gp.idle(); };
  const go = (to: { x: number; y: number }) => engine.teleport(p.id, to.x, to.y);
  const has = (item: string) => (last('items')?.inv ?? []).filter((s) => s[1] === item).reduce((a, s) => a + s[2], 0);
  return { p, got, last, talk, count, go, has, quit: async () => { await gp.leave(p.id); engine.leave(p.id); } };
}

const long = data.deeds.filter((q) => q.tier !== 'errand');
const top = Object.fromEntries(SKILLS.map((s) => [s, 99]));

describe('tales and sagas', () => {
  // These characters are level 99 in everything: left behind they would top the highscores other tests read.
  const made: number[] = [];
  afterAll(async () => {
    await gp.idle();
    for (const id of made) await db.delete(characterSkills).where(eq(characterSkills.characterId, id));
  });

  it('asks only for levels the spec skills can meet at every step', () => {
    for (const q of long) {
      const lv = Object.fromEntries(q.requires.skills);
      for (const s of q.steps) {
        const c = s.check;
        if (c.kind !== 'stat' || c.stat === 'fires' || c.stat.startsWith('ward_')) continue;
        const node = data.nodes.find((n) => `gather_${n.key}` === c.stat);
        const r = data.recipes.find((x) => c.stat === `make_${x.key}` || (x.output && (c.stat === `smelt_${x.output.item}` || c.stat === `cook_${x.output.item}`)));
        const need = node ?? r;
        if (need) expect(lv[need.skill] ?? 0, `${q.id} ${c.stat}`).toBeGreaterThanOrEqual(need.level);
        else expect(data.npcs.some((n) => `kill_${n.key}` === c.stat), `${q.id} ${c.stat}`).toBe(true);
      }
    }
  });

  const bulk = (items: { item: string; qty: number }[]) => bulkHandOver(items, (k) => !!data.itemMap.get(k)!.stackable);
  it('draws on the bank only for the two hand-overs no pack can hold', () => {
    const big = long.filter((q) => q.steps.some((s) => s.check.kind === 'deliver' && bulk(s.check.items)));
    expect(big.map((q) => q.id).sort()).toEqual(['S08', 'S20']);
  });

  it.each(long.map((q) => [q.id, q] as const))('%s can be taken on and finished, step by step', async (_id, q) => {
    const who = await character(top);
    made.push(who.id);
    const me = await play(who, beside(q.giver.npc, q.giver.home));
    const before = gp.renownOf((gp as unknown as { data: Map<number, never> }).data.get(me.p.id)!);
    // Deeds that come after others are started with those already done.
    for (const id of q.requires.deeds) (gp as unknown as { data: Map<number, { deeds: Map<string, unknown> }> }).data.get(me.p.id)!.deeds.set(id, { deed: id, step: 99, base: 0, done: true });
    await me.talk(q.id);
    for (const step of q.steps) {
      const c = step.check;
      if (c.kind === 'stat') await me.count(c.stat, c.gte);
      else if (c.kind === 'talk' || c.kind === 'deliver') {
        if (c.kind === 'deliver') {
          const d = (gp as unknown as { data: Map<number, { inv: unknown }> }).data.get(me.p.id)!;
          // a hand-over too big for the pack is left in the bank
          d.inv = (await items.mutate(who.id, (cc) => { for (const i of c.items) if (bulk(c.items)) cc.bank.push({ item: i.item, qty: i.qty }); else L.addToInventory(data, cc, i.item, i.qty); }, 'test')).state;
        }
        me.go(beside(c.npc, c.home!));
        await me.talk(q.id);
      }
    }
    const last = me.last('deeds')!;
    expect(last.list.find((r) => r.id === q.id)?.done, q.id).toBe(true);
    expect(last.renown - before).toBeGreaterThanOrEqual(RENOWN_BY_TIER[q.tier]);
    await me.quit();
  });
});

describe('what the tales and sagas open', () => {
  const made: number[] = [];
  afterAll(async () => {
    await gp.idle();
    for (const id of made) await db.delete(characterSkills).where(eq(characterSkills.characterId, id));
  });
  const workplace = (key: string) => {
    for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) if (world.object(x, y)?.t === 'works' && world.object(x, y)!.k === key) return { tile: y * world.W + x, x, y };
    throw new Error(`no ${key} in the world`);
  };
  const ready = async (u: (typeof taleUnlocks)[number], inv: [string, number][] = []) => {
    const who = await character(top, inv);
    made.push(who.id);
    await db.insert(characterDeeds).values({ characterId: who.id, deed: u.deed, step: data.deedMap.get(u.deed)!.steps.length, base: 0, done: true });
    const w = workplace(u.key);
    const pl = await play(who, { x: w.x + 1, y: w.y });
    const tap = async () => { gp.handle(pl.p, { t: 'interact', seq: 1, objectId: w.tile, option: 0 }); await gp.idle(); await gp.idle(); };
    return { pl, tap };
  };

  it.each(taleUnlocks.map((u) => [u.key, u] as const))('%s opens for whoever finished its quest', async (_key, u) => {
    const recipes = taleRecipes.filter((r) => r.station === u.key);
    const inv = u.kind === 'station' ? recipes[0]!.inputs.flatMap((i) => Array.from({ length: i.qty }, () => [i.item, 1] as [string, number])) : [];
    const { pl, tap } = await ready(u, inv);
    if (u.kind === 'claim') {
      await tap();
      await tap();
      expect(pl.has(u.item)).toBe(u.qty);
    } else if (u.kind === 'bank') {
      await tap();
      expect(pl.last('bank')).toBeDefined();
    } else if (u.kind === 'passage') {
      await tap();
      const far = workplace(u.to);
      expect(Math.max(Math.abs(pl.p.x - far.x), Math.abs(pl.p.y - far.y))).toBe(1);
      expect(unlockMap.get(u.to)!.deed).toBe(u.deed);
    } else {
      gp.handle(pl.p, { t: 'make', seq: 1, recipe: recipes[0]!.key });
      await gp.idle(); await gp.idle();
      expect(pl.has(recipes[0]!.output!.item)).toBe(recipes[0]!.output!.qty);
    }
    await pl.quit();
  });
});
