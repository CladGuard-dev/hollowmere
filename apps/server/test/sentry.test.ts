/** The border sentries: who is turned back from Mossbank, Stonereach and the Deepwild, and that no quest is shut out. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, teleportTable, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { World, wardName, type WardName } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { createDeedService } from '../src/engine/deeds.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createProgressService } from '../src/engine/progress.js';
import { createStandingService, openGate } from '../src/engine/standing.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const standing = createStandingService(db);
let engine: GameEngine;
let gp: Gameplay;
beforeAll(async () => {
  await openGate(db);
  engine = new GameEngine(world, createPersistence(db), { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => 0.99, undefined, createProgressService(db), undefined, undefined, undefined, undefined, undefined, undefined, createDeedService(db), standing);
  engine.hooks = gp;
});
afterAll(async () => { await gp.idle(); await close(); });

const settle = async () => { await gp.idle(); await new Promise((r) => setTimeout(r, 120)); await gp.idle(); };
type Spot = { x: number; y: number };
/** Two neighbouring open squares, one outside a warded place and one inside it. */
function border(zone: WardName): { out: Spot; in: Spot } {
  const town = world.data.settlements.find((s) => s.name === zone);
  for (let k = 0; k < 400; k++) {
    // a town's ring is crossed coming from any side; the Deepwild's line is crossed going north
    const rays: [number, number, number, number][] = town ? [[town.x + k % 20, town.y - 90, 0, 1], [town.x - 90, town.y + k % 20, 1, 0], [town.x + 90, town.y + k % 20, -1, 0], [town.x + k % 20, town.y + 90, 0, -1]] : [[world.spawn.x - 200 + k, world.data.deepwildY + 3, 0, -1]];
    for (const [sx, sy, dx, dy] of rays) for (let i = 0; i < 90; i++) {
      const a = { x: sx + dx * i, y: sy + dy * i }, b = { x: a.x + dx, y: a.y + dy };
      if (wardName(world.data, a.x, a.y) || wardName(world.data, b.x, b.y) !== zone) continue;
      if (world.passable(a.x, a.y) && world.passable(b.x, b.y) && world.canStep(a.x, a.y, dx, dy)) return { out: a, in: b };
    }
  }
  throw new Error(`no way into ${zone}`);
}
const ZONES: WardName[] = ['Mossbank', 'Stonereach', 'Deepwild'];

let n = 0;
async function newcomer(at: Spot = world.spawn) {
  const tag = `s${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(data.skills.map((s) => ({ characterId: c!.id, skill: s.id, xp: xpForLevel(s.id === 'hitpoints' ? 10 : 1) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await settle();
  const d = gp.data.get(a!.id)!;
  const said = (re: RegExp) => got.filter((x) => x.t === 'msg' && re.test(x.text)).length;
  const walk = (to: Spot) => {
    expect(engine.queueMove(p.id, to.x, to.y, false)).toBe(true);
    for (let i = 0; i < 6; i++) engine.step();
  };
  // nothing left that could take them anywhere: every quest behind them, no task, the story finished
  const clean = () => { d.deeds = new Map(data.deeds.map((q) => [q.id, { deed: q.id, step: 0, done: true } as never])); d.tasks = []; d.story.done = true; };
  return { p, d, said, walk, clean };
}

describe('the border', () => {
  it('turns a new arrival back from each warded place, and says why', async () => {
    for (const zone of ZONES) {
      const b = border(zone);
      const who = await newcomer(b.out);
      expect(who.d.trusted).toBeFalsy();
      who.clean();
      who.walk(b.in);
      expect([who.p.x, who.p.y], zone).toEqual([b.out.x, b.out.y]);
      expect(who.said(/A sentry halts you/), zone).toBe(1);
      engine.leave(who.p.id);
    }
  });

  it('never holds anyone who is already inside, or on their way out', async () => {
    for (const zone of ZONES) {
      const b = border(zone);
      const who = await newcomer(b.in); // logged out in there
      who.clean();
      expect([who.p.x, who.p.y]).toEqual([b.in.x, b.in.y]);
      who.walk(b.out);
      expect([who.p.x, who.p.y], zone).toEqual([b.out.x, b.out.y]);
      engine.leave(who.p.id);
    }
  });

  it('lets a trade pass through', async () => {
    const b = border('Stonereach');
    const who = await newcomer(b.out);
    who.clean();
    who.d.trusted = true;
    who.walk(b.in);
    expect([who.p.x, who.p.y]).toEqual([b.in.x, b.in.y]);
    engine.leave(who.p.id);
  });

  it('cannot be jumped with a teleport', async () => {
    const who = await newcomer();
    who.clean();
    who.d.xp.magic = xpForLevel(99);
    for (const name of ['Stonereach', 'Mossbank']) {
      if (!teleportTable(world.data.settlements).some((t) => t.name === name)) continue;
      gp.handle(who.p, { seq: 1, t: 'teleport', to: name } as never);
      await settle();
      expect(wardName(world.data, who.p.x, who.p.y), name).toBeNull();
    }
    engine.leave(who.p.id);
  });
});

describe('a brand new arrival', () => {
  it('may walk to Mossbank for its first errand, and not after it', async () => {
    const b = border('Mossbank');
    const who = await newcomer(b.out);
    who.d.deeds = new Map();
    expect(gp.halts(who.p, b.in.x, b.in.y)).toBe(false);
    who.d.deeds.set('E08', { deed: 'E08', step: 0, done: true } as never);
    for (const q of data.deeds) if (q.giver.home === 'Mossbank') who.d.deeds.set(q.id, { deed: q.id, step: 0, done: true } as never);
    who.d.story.done = true; who.d.tasks = [];
    expect(gp.halts(who.p, b.in.x, b.in.y)).toBe(true);
    engine.leave(who.p.id);
  });
});

describe('no quest is shut out', () => {
  /** What a quest asks for in warded places, read straight from the game data. */
  const townsOf = (checks: readonly { kind: string; home?: string }[]) =>
    checks.flatMap((c) => (c.kind === 'talk' || c.kind === 'deliver') && (c.home === 'Mossbank' || c.home === 'Stonereach') ? [c.home as WardName] : []);

  it('lets every quest under way into every warded place it needs', async () => {
    const who = await newcomer();
    const sentry = (gp as any).sentry;
    const seen: string[] = [];
    for (const q of data.deeds) {
      who.clean();
      who.d.deeds.set(q.id, { deed: q.id, step: 0, done: false } as never);
      const need = new Set<WardName>([...sentry.deedZones(q), ...townsOf(q.steps.map((s) => s.check) as never)]);
      for (const zone of need) {
        const b = border(zone);
        who.p.x = b.out.x; who.p.y = b.out.y;
        expect(gp.halts(who.p, b.in.x, b.in.y), `${q.id} into ${zone}`).toBe(false);
        seen.push(`${q.id}:${zone}`);
      }
    }
    // the ones that send a hunter or gatherer somewhere with no other source are found too
    expect(seen).toContain('T30:Deepwild');
    expect(seen).toContain('E16:Stonereach');
    engine.leave(who.p.id);
  });

  it('lets anyone ready for a quest walk to whoever offers it', async () => {
    const who = await newcomer();
    for (const s of data.skills) who.d.xp[s.id] = xpForLevel(99);
    const givers = data.deeds.filter((q) => q.giver.home === 'Mossbank' || q.giver.home === 'Stonereach');
    expect(givers.length).toBeGreaterThan(0);
    for (const q of givers) {
      who.clean(); // so whatever this one asks for first is done
      who.d.deeds.delete(q.id);
      const b = border(q.giver.home as WardName);
      who.p.x = b.out.x; who.p.y = b.out.y;
      expect(gp.halts(who.p, b.in.x, b.in.y), q.id).toBe(false);
    }
    engine.leave(who.p.id);
  });

  it('lets the story in wherever its step is', async () => {
    const who = await newcomer();
    for (const quest of data.quests) for (const [i, step] of quest.steps.entries()) for (const zone of townsOf([step.check] as never)) {
      who.clean();
      who.d.story = { ...who.d.story, quest: quest.key, step: i, done: false } as never;
      const b = border(zone);
      who.p.x = b.out.x; who.p.y = b.out.y;
      expect(gp.halts(who.p, b.in.x, b.in.y), `${quest.key} step ${i}`).toBe(false);
    }
    engine.leave(who.p.id);
  });
});
