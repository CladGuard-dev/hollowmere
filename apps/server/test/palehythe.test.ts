import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { xpForLevel } from '@hollowmere/shared';
import { BEFORE_FINALE, FINALE_ID, SkillId, loadGameData } from '@hollowmere/game-data';
import { PALEHYTHE_COMBAT, PALEHYTHE_LANDING, World, inPalehythe, raiseSovereign, resourceNodeKey, spawnMonsters } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { RUN_ENERGY_MAX, type ServerPacket } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { accounts, characterDeeds, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createDeedService } from '../src/engine/deeds.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const SKILLS = SkillId.options;
const world = new World();
const PALEHYTHE_LANDED = { ...PALEHYTHE_LANDING };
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
async function play(who: Awaited<ReturnType<typeof character>>, at: { x: number; y: number }, role = 'player') {
  const got: ServerPacket[] = [];
  const p = engine.join(who.account, who.tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, who.id, 10, 'wayfarer', role);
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
  beforeAll(() => { gp.islandAccess = 'open'; });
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

describe('who may go to Palehythe', () => {
  const FIGHTER = { attack: 70, strength: 70, defence: 70, hitpoints: 70 };
  let members = new Set<number>();
  beforeAll(() => { gp.membership = async (id) => members.has(id); });
  afterAll(async () => { gp.membership = async () => false; members = new Set(); });

  const b = () => boat('out');
  const jetty = () => ({ x: b().x + 1, y: b().y });
  const row = async (me: Awaited<ReturnType<typeof play>>) => { gp.handle(me.p, { t: 'interact', seq: 1, objectId: b().id, option: 0 }); await gp.idle(); };
  const said = (me: Awaited<ReturnType<typeof play>>, words: RegExp) => me.got.some((m) => m.t === 'msg' && words.test(m.text));
  const cases = [
    ['members', 'player', false, false], ['members', 'player', true, true], ['members', 'moderator', false, true], ['members', 'admin', false, true],
    ['staff', 'player', true, false], ['staff', 'admin', false, true], ['open', 'player', false, true],
  ] as const;

  it.each(cases)('%s: a %s (member: %s) may cross: %s, by boat, by being moved there and by logging in there', async (access, role, member, may) => {
    gp.islandAccess = access;
    const who = await character(FIGHTER);
    if (member) members.add(who.account);

    const me = await play(who, jetty(), role);
    await row(me);
    expect(inPalehythe(me.p.x, me.p.y)).toBe(may);
    expect(said(me, /ferrywoman does not lift her oars/)).toBe(!may);
    expect(!!me.last('deeds')!.shut).toBe(!may);
    me.go(jetty());
    me.go(PALEHYTHE_LANDED);
    expect(inPalehythe(me.p.x, me.p.y)).toBe(may);
    await me.quit();

    const back = await play(who, PALEHYTHE_LANDED, role);
    expect(inPalehythe(back.p.x, back.p.y)).toBe(may);
    expect(world.passable(back.p.x, back.p.y)).toBe(true);
    await back.quit();
  });

  it('is open to all while membership is free; shut, it lets staff across at any level and puts ashore whoever loses the role', async () => {
    boot();
    expect(gp.islandAccess).toBe('open');
    gp.islandAccess = 'members';
    const who = await character();
    const me = await play(who, jetty(), 'admin');
    await row(me);
    expect(inPalehythe(me.p.x, me.p.y)).toBe(true);
    // a role taken away while standing there puts them ashore on the mainland
    gp.setRole(who.account, 'player');
    expect(inPalehythe(me.p.x, me.p.y)).toBe(false);
    await me.quit();
  });
});

describe('the chapter, played from the first quest to the last', () => {
  const CHAPTER = ['T41', 'T42', 'T43', 'T44', 'T45', 'T46', 'S21', 'S22', 'S23', 'S24'];
  /** A free square beside one of the island's people, or a quest giver anywhere. */
  function beside(npc: string, home: string) {
    for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
      const o = world.object(x, y);
      if (o?.t !== 'npc' || o.k !== npc || o.home !== home) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (world.passable(x + dx!, y + dy!)) return { x: x + dx!, y: y + dy! };
    }
    throw new Error(`no ${npc} in ${home}`);
  }

  it('has, on the island, everything its quests ask to be killed or gathered', () => {
    const living = new Set(spawnMonsters(world).filter((m) => inPalehythe(m.x, m.y)).map((m) => m.kind));
    const growing = new Set(world.data.obj.flatMap((o, i) => (o && inPalehythe(i % world.W, Math.floor(i / world.W)) ? [resourceNodeKey(o as { t: string; k?: string }) ?? ''] : [])));
    for (const id of CHAPTER) for (const s of data.deedMap.get(id)!.steps) {
      if (s.check.kind !== 'stat') continue;
      const [verb, ...rest] = s.check.stat.split('_'), what = rest.join('_');
      if (verb === 'kill') expect(living, `${id} ${what}`).toContain(what);
      if (verb === 'gather') expect(growing, `${id} ${what}`).toContain(what);
    }
  });

  it('can be finished in order, each quest offered, taken through every step and marked done', async () => {
    gp.islandAccess = 'open';
    const who = await character(Object.fromEntries(SKILLS.map((k) => [k, 99])));
    for (const deed of [...BEFORE_FINALE, FINALE_ID]) await db.insert(characterDeeds).values({ characterId: who.id, deed, step: 1, base: 0, done: true, completedAt: new Date() });
    const me = await play(who, PALEHYTHE_LANDED);
    const d = () => (gp as unknown as { data: Map<number, import('../src/engine/gameplay.js').PlayerData> }).data.get(me.p.id)!;
    for (const id of CHAPTER) {
      const def = data.deedMap.get(id)!;
      for (const [i, step] of def.steps.entries()) {
        const c = step.check;
        if (c.kind === 'deliver') {
          let slot = 0;
          await db.delete(itemSlots).where(eq(itemSlots.characterId, who.id));
          for (const { item, qty } of c.items) for (let k = 0; k < (data.itemMap.get(item)!.stackable ? 1 : qty); k++) await db.insert(itemSlots).values({ characterId: who.id, container: 'inventory', slot: slot++, itemKey: item, qty: data.itemMap.get(item)!.stackable ? qty : 1 });
          d().inv = await items.load(who.id);
        }
        if (i === 0 && !d().deeds.has(id)) {
          const g = def.giver as { npc: string; home: string };
          me.go(beside(g.npc, g.home));
          await me.talk(id);
          expect(d().deeds.get(id), `${id} is offered`).toBeTruthy();
          // handing it out can be the first step too
          if (d().deeds.get(id)!.step > 0) continue;
        }
        if (c.kind === 'talk' || c.kind === 'deliver') { me.go(beside(c.npc, c.home!)); await me.talk(id); }
        else if (c.kind === 'stat') await me.count(c.stat, c.gte);
        const row = d().deeds.get(id)!;
        expect(row.done || row.step > i, `${id} step ${i + 1}: ${step.text}`).toBe(true);
      }
      expect(d().deeds.get(id)!.done, `${id} done`).toBe(true);
    }
    await me.quit();
    // the test files share one database, and a ninety-nine in everything would crowd the highscores another of them reads
    await db.delete(characterSkills).where(eq(characterSkills.characterId, who.id));
  });
});
