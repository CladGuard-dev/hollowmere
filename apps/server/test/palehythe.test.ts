import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { xpForLevel } from '@hollowmere/shared';
import { SkillId, loadGameData } from '@hollowmere/game-data';
import { PALEHYTHE_COMBAT, World, inPalehythe, raiseSovereign } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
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
// The last quest ends in the Sovereign Hall, which the server raises when the game holds that quest.
if (data.finale) raiseSovereign(world);
const { db, close } = createDb(process.env.DATABASE_URL!);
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

/** The tile of one of the two boats. */
function boat(way: 'out' | 'back') {
  const i = world.data.obj.findIndex((o) => o?.t === 'hythe' && o.k === way);
  return { id: i, x: i % world.W, y: Math.floor(i / world.W) };
}

describe('the Palehythe boat', () => {
  const made: number[] = [];
  afterAll(async () => {
    await gp.idle();
    for (const id of made) await db.delete(characterSkills).where(eq(characterSkills.characterId, id));
  });
  /** Stands a new character on the jetty beside the boat and takes it. */
  async function take(skills: Partial<Record<string, number>>, way: 'out' | 'back') {
    const who = await character(skills), b = boat(way);
    made.push(who.id);
    const beside = { x: way === 'out' ? b.x + 1 : b.x - 1, y: b.y };
    const me = await play(who, beside);
    gp.handle(me.p, { t: 'interact', seq: 1, objectId: b.id, option: 0 });
    await gp.idle();
    return { me, beside };
  }

  it(`will not row out anyone under combat level ${PALEHYTHE_COMBAT}`, async () => {
    const { me, beside } = await take({}, 'out');
    expect({ x: me.p.x, y: me.p.y }).toEqual(beside);
    await me.quit();
  });
  it('rows a fighter out to the island and back again', async () => {
    const fighter = { attack: 70, strength: 70, defence: 70, hitpoints: 70 };
    const { me } = await take(fighter, 'out');
    expect(inPalehythe(me.p.x, me.p.y)).toBe(true);
    expect(world.passable(me.p.x, me.p.y)).toBe(true);
    await me.quit();
    const { me: home } = await take(fighter, 'back');
    expect(inPalehythe(home.p.x, home.p.y)).toBe(false);
    expect(world.passable(home.p.x, home.p.y)).toBe(true);
    await home.quit();
  });
});
