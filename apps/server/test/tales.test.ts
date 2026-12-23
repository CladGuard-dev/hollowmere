import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { xpForLevel } from '@hollowmere/shared';
import { RENOWN_BY_TIER, SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import * as L from '../src/items/logic.js';
import { RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createDeedService } from '../src/engine/deeds.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const SKILLS = SkillId.options;
const world = new World();
const { db, sql, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const progress = createProgressService(db);
let engine: GameEngine;
let gp: Gameplay;
let n = 0;

function boot() {
  engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.5, undefined, progress, undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db));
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
        if (c.kind !== 'stat' || c.stat === 'fires') continue;
        const node = data.nodes.find((n) => `gather_${n.key}` === c.stat);
        const r = data.recipes.find((x) => c.stat === `make_${x.key}` || (x.output && (c.stat === `smelt_${x.output.item}` || c.stat === `cook_${x.output.item}`)));
        const need = node ?? r;
        if (need) expect(lv[need.skill] ?? 0, `${q.id} ${c.stat}`).toBeGreaterThanOrEqual(need.level);
        else expect(data.npcs.some((n) => `kill_${n.key}` === c.stat), `${q.id} ${c.stat}`).toBe(true);
      }
    }
  });

  it('never asks for more in one hand-over than a pack with a few tools in it can hold', () => {
    for (const q of long) for (const s of q.steps) {
      if (s.check.kind !== 'deliver') continue;
      const slots = s.check.items.reduce((a, i) => a + (data.itemMap.get(i.item)!.stackable ? 1 : i.qty), 0);
      expect(slots, `${q.id} ${s.text}`).toBeLessThanOrEqual(24);
    }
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
          d.inv = (await items.mutate(who.id, (cc) => { for (const i of c.items) L.addToInventory(data, cc, i.item, i.qty); }, 'test')).state;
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
