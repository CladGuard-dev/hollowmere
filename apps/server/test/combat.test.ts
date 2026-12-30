import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadGameData } from '@hollowmere/game-data';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { DEEPWILD_BAND, LEASH_FROM_SPAWN, World, deepwildLevel, inDeepwild } from '@hollowmere/world';
import { eq } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';
import { accounts, characters, characterSkills, itemSlots } from '../src/db/schema.js';
import { type Monster } from '../src/engine/combat.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createPersistence } from '../src/engine/persistence.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const items = createItemService(db, data);
const store = createPersistence(db);
let roll = 0.01;
let engine: GameEngine;
let gp: Gameplay;
beforeEach(() => {
  roll = 0.01;
  engine = new GameEngine(world, store, { warn: () => {}, error: () => {} });
  gp = new Gameplay(engine, items, data, () => roll, store);
  engine.hooks = gp;
});
afterAll(() => close());

let n = 0;
const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing'];
async function spawnPlayer(at: { x: number; y: number }, inv: [string, number][] = [], hp = 10, levels: Record<string, number> = {}, mode: 'wayfarer' | 'lone_hearth' | 'emberbound' = 'wayfarer') {
  const tag = `c${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: hp, mode }).returning();
  await db.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(levels[skill] ?? (skill === 'hitpoints' ? 10 : 1)) })));
  for (const [i, [item, qty]] of inv.entries()) await db.insert(itemSlots).values({ characterId: c!.id, container: 'inventory', slot: i, itemKey: item, qty });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, hp, mode);
  const all = <T extends ServerPacket['t']>(t: T) => got.filter((x) => x.t === t) as Extract<ServerPacket, { t: T }>[];
  const xpIn = (skill: string) => all('xp').filter((x) => x.skill === skill).reduce((s, x) => s + x.gained, 0);
  return { p, got, all, xpIn, data: () => gp.data.get(p.id)!, characterId: c!.id };
}
async function run(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    engine.step();
    await gp.idle();
  }
}
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
/**
 * A monster of this kind with a free tile next to it, alone: monsters live in groups, so any others within
 * `clear` tiles are taken out of the world for the length of the test.
 */
function lonely(kind: string, clear = 6, where: (x: number, y: number) => boolean = () => true) {
  const all = [...gp.combat.monsters.values()];
  for (const m of all) {
    if (m.def.key !== kind || !where(m.x, m.y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) if (world.passable(m.x + dx, m.y + dy)) {
      for (const o of all) if (o !== m && cheb(o.x, o.y, m.x, m.y) <= clear) {
        (gp.combat as unknown as { unfile(x: Monster): void }).unfile(o);
        o.dead = true;
      }
      return { m, stand: { x: m.x + dx, y: m.y + dy } };
    }
  }
  throw new Error('no ' + kind);
}
const freeze = (m: Monster) => {
  // Keep test monsters from wandering off between setup and the first swing.
  m.sx = m.x;
  m.sy = m.y;
};

describe('melee combat', () => {
  it('attacking a mudling trains attack and hitpoints, kills it, and drops loot for the killer', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(30);
    expect(pl.xpIn('attack')).toBeGreaterThan(0);
    expect(pl.xpIn('hitpoints')).toBeGreaterThan(0);
    expect(pl.got.some((x) => x.t === 'msg' && /defeat the mudling/.test(x.text))).toBe(true);
    expect([...gp.ground.values()].some((g) => g.item === 'coins' && g.owner === pl.p.id)).toBe(true);
    expect(pl.all('hits').flatMap((h) => h.list).some(([k, id]) => k === 0 && id === m.id)).toBe(true);
  });
  it('walks over to a monster up to the edge of view', async () => {
    const { m } = lonely('mudling');
    freeze(m);
    const from = world.findPath(m.x, m.y, (x, y) => cheb(x, y, m.x, m.y) >= 20, 20000)!.at(-1)!;
    const pl = await spawnPlayer({ x: from % world.W, y: Math.floor(from / world.W) });
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(45);
    expect(pl.all('hits').flatMap((h) => h.list).some(([k, id, dmg]) => k === 0 && id === m.id && dmg > 0)).toBe(true);
  });
  it('trains the chosen style', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'style', seq: 1, style: 'strength' });
    gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(12);
    expect(pl.xpIn('strength')).toBeGreaterThan(0);
    expect(pl.xpIn('attack')).toBe(0);
  });
  it('a dagger swings every 3 ticks, bare fists every 4', async () => {
    const { m, stand } = lonely('stone_warden', 0);
    freeze(m);
    const bare = await spawnPlayer(stand, [], 99, { hitpoints: 99, defence: 99 });
    gp.handle(bare.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(13);
    const bareSwings = bare.all('hits').flatMap((h) => h.list).filter(([k]) => k === 0).length;
    engine.teleport(bare.p.id, 3, 3);
    gp.combat.stop(bare.p.id);
    m.hp = m.def.hitpoints;
    const stab = await spawnPlayer(stand, [['tin_dagger', 1]], 99, { hitpoints: 99, defence: 99 });
    gp.handle(stab.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(stab.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(13);
    const stabSwings = stab.all('hits').flatMap((h) => h.list).filter(([k]) => k === 0).length;
    expect(bareSwings).toBe(4);
    expect(stabSwings).toBe(5);
  });
  it('walking away stops the attack', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(2);
    engine.queueMove(pl.p.id, stand.x, stand.y, false);
    expect(gp.combat.fighters.get(pl.p.id)!.target).toBeNull();
  });
});

describe('monsters', () => {
  it('aggressive monsters attack low-level players nearby, who fight back', async () => {
    const { m, stand } = lonely('thornwolf');
    freeze(m);
    const pl = await spawnPlayer(stand, [], 10, { hitpoints: 30, defence: 1 });
    await run(8);
    expect(m.target).toBe(pl.p.id);
    expect(pl.data().hp).toBeLessThan(30);
    expect(pl.all('hp').length).toBeGreaterThan(0);
    expect(gp.combat.fighters.get(pl.p.id)!.target).toBe(m.id);
  });
  it('give up the chase once you run far enough', async () => {
    const { m, stand } = lonely('thornwolf');
    freeze(m);
    const pl = await spawnPlayer(stand, [], 30, { hitpoints: 30 });
    await run(3);
    expect(m.target).toBe(pl.p.id);
    engine.teleport(pl.p.id, world.spawn.x, world.spawn.y);
    gp.combat.stop(pl.p.id);
    await run(2);
    expect(m.target).toBeNull();
    expect(m.hp).toBe(m.def.hitpoints);
  });
  it('walk home after being led too far, and can be fought again', async () => {
    const { m } = lonely('mudling');
    const home = { x: m.sx, y: m.sy };
    const far = world.findPath(m.x, m.y, (x, y) => cheb(x, y, home.x, home.y) === LEASH_FROM_SPAWN + 1, 5000)!;
    expect(far).toBeTruthy();
    const end = far.at(-1)!;
    (gp.combat as unknown as { moveTo(m: Monster, x: number, y: number): void }).moveTo(m, end % world.W, Math.floor(end / world.W));
    const stand = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).filter((t) => world.passable(t.x, t.y)).sort((a, b) => cheb(b.x, b.y, home.x, home.y) - cheb(a.x, a.y, home.x, home.y))[0]!;
    const pl = await spawnPlayer(stand, [], 99, { hitpoints: 99, attack: 99, strength: 99, defence: 99 });
    await run(30);
    expect(cheb(m.x, m.y, home.x, home.y)).toBeLessThanOrEqual(LEASH_FROM_SPAWN);
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(60);
    expect(pl.xpIn('attack')).toBeGreaterThan(0);
  });
  it('respawn where they started', async () => {
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    m.hp = 1;
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(5);
    expect(m.dead).toBe(true);
    engine.teleport(pl.p.id, world.spawn.x, world.spawn.y);
    await run(m.def.respawnTicks + 1);
    expect(m.dead).toBe(false);
    expect(cheb(m.x, m.y, m.sx, m.sy)).toBeLessThanOrEqual(4);
  });
});

describe('a monster shared by two players', () => {
  async function twoOnOne() {
    const { m, stand } = lonely('basilisk');
    freeze(m);
    const tough = { hitpoints: 99, defence: 99 };
    const other = ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const)
      .map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).find((t) => world.passable(t.x, t.y) && (t.x !== stand.x || t.y !== stand.y))!;
    const first = await spawnPlayer(stand, [], 99, tough);
    const second = await spawnPlayer(other, [], 99, tough);
    gp.handle(first.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(2);
    gp.handle(second.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(6);
    expect(m.target).toBe(first.p.id);
    expect(m.hp).toBeLessThan(m.def.hitpoints);
    return { m, first, second };
  }
  it('turns on the other attacker, still wounded, when the first one leaves', async () => {
    const { m, first, second } = await twoOnOne();
    const hp = m.hp;
    engine.leave(first.p.id);
    expect(m.target).toBe(second.p.id);
    expect(m.hp).toBe(hp);
    expect(m.damage.has(first.p.id)).toBe(false);
  });
  it('heals once nobody is left fighting it', async () => {
    const { m, first, second } = await twoOnOne();
    engine.leave(second.p.id);
    engine.leave(first.p.id);
    expect(m.target).toBe(null);
    expect(m.hp).toBe(m.def.hitpoints);
  });
});

describe('death', () => {
  it('wakes you in Hollowmere with full health, and half your coins wait where you fell', async () => {
    const { m, stand } = lonely('thornwolf', 6, (x, y) => !inDeepwild(world, x, y));
    freeze(m);
    const pl = await spawnPlayer(stand, [['coins', 101]], 1, { hitpoints: 10 });
    await run(6);
    expect(pl.all('died')).toHaveLength(1);
    expect([pl.p.x, pl.p.y]).toEqual([world.spawn.x, world.spawn.y]);
    expect(pl.data().hp).toBe(10);
    const pile = [...gp.ground.values()].find((g) => g.item === 'coins');
    expect(pile).toMatchObject({ qty: 50, x: stand.x, y: stand.y, owner: pl.p.id });
    // The pack at the moment of death (later snapshots add discovery and achievement rewards at respawn).
    const diedAt = pl.got.findIndex((x) => x.t === 'died');
    const inv = (pl.got.slice(diedAt).find((x) => x.t === 'items') as Extract<ServerPacket, { t: 'items' }>).inv;
    expect(inv).toEqual([[0, 'coins', 51]]);
    expect(m.target).toBeNull();
  });
});

describe('recovery and visibility', () => {
  it('hitpoints come back slowly over time', async () => {
    const pl = await spawnPlayer(world.spawn, [], 5);
    await run(101);
    expect(pl.data().hp).toBe(6);
  });
  it('players only hear about monsters in view', async () => {
    // beside a creature of the wild: none stands within sight of a town's middle
    const near = [...gp.combat.monsters.values()].find((m) => !m.def.aggressive && world.passable(m.x + 2, m.y))!;
    const pl = await spawnPlayer({ x: near.x + 2, y: near.y });
    await run(1);
    const seen = pl.all('npcs').flatMap((x) => x.add);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(([, , x, y]) => cheb(x, y, pl.p.x, pl.p.y) <= 24)).toBe(true);
  });
});

/** A walkable pair of tiles at this Deepwild level, away from monsters. */
function deepSpot(level = 30) {
  const mons = [...gp.combat.monsters.values()];
  const y = world.data.deepwildY - 1 - (level - 1) * DEEPWILD_BAND - 4;
  for (let x = 200; x < world.W - 2; x++) {
    if (!world.passable(x, y) || !world.passable(x + 1, y)) continue;
    if (mons.some((m) => cheb(m.x, m.y, x, y) <= 10)) continue;
    return { a: { x, y }, b: { x: x + 1, y } };
  }
  throw new Error('no quiet deepwild spot');
}

describe('the Deepwild', () => {
  it('tells players when they enter it', async () => {
    const { a } = deepSpot();
    const pl = await spawnPlayer(a);
    await run(1);
    expect(pl.all('zone').at(-1)).toEqual({ t: 'zone', danger: true, name: 'the Deepwild', level: 30 });
  });
  it('lets players fight each other there, and the winner gets the pack', async () => {
    const { a, b } = deepSpot(10); // shallow ground: no Spoil Key
    const hunter = await spawnPlayer(a, [], 30, { attack: 10, strength: 10, hitpoints: 20 });
    const prey = await spawnPlayer(b, [['coins', 40], ['pike', 2], ['tin_axe', 1]], 1, { hitpoints: 25 });
    await run(1);
    hunter.data().trusted = prey.data().trusted = true;
    gp.handle(hunter.p, { t: 'attack', seq: 1, npcId: prey.p.id });
    await run(6);
    expect(prey.all('died')).toHaveLength(1);
    expect([prey.p.x, prey.p.y]).toEqual([world.spawn.x, world.spawn.y]);
    const fallen = [...gp.ground.values()].filter((g) => g.x === b.x && g.y === b.y);
    // unmarked, the prey holds on to their three most valuable things; coins are never held
    expect(fallen.map((g) => g.item).sort()).toEqual(['coins']);
    expect(fallen.every((g) => g.owner === hunter.p.id)).toBe(true);
    // The prey's pack was empty at death (later snapshots add discovery and achievement rewards at respawn).
    const preyDiedAt = prey.got.findIndex((x) => x.t === 'died');
    expect(JSON.stringify((prey.got.slice(preyDiedAt).find((x) => x.t === 'items') as Extract<ServerPacket, { t: 'items' }>).inv)).not.toContain('coins');
    expect(hunter.xpIn('attack')).toBe(0); // player targets pay no combat XP
  });
  it('blocks fights outside it, and between far-apart levels', async () => {
    const safe = await spawnPlayer(world.spawn);
    const other = await spawnPlayer(world.spawn);
    gp.handle(safe.p, { t: 'attack', seq: 1, npcId: other.p.id });
    expect(safe.got.some((x) => x.t === 'msg' && /only fight other players in the Deepwild/.test(x.text))).toBe(true);
    const { a, b } = deepSpot();
    const big = await spawnPlayer(a, [], 99, { attack: 70, strength: 70, defence: 70, hitpoints: 70 });
    const small = await spawnPlayer(b);
    gp.handle(big.p, { t: 'attack', seq: 2, npcId: small.p.id });
    expect(big.got.some((x) => x.t === 'msg' && /combat levels from you.*move deeper/.test(x.text))).toBe(true);
    expect(gp.combat.fighters.get(big.p.id)!.target).toBeNull();
  });
});

describe('Deepwild levels', () => {
  const fighter = { attack: 20, strength: 20, defence: 20, hitpoints: 20 };
  it('widens the bracket by depth tier, decided by the shallower of the two', async () => {
    const shallow = deepSpot(3);
    const strong = await spawnPlayer(shallow.a, [], 20, fighter);
    const weak = await spawnPlayer(shallow.b);
    strong.data().trusted = true;
    const gap = gp.combat.combatLevel(strong.data().xp) - gp.combat.combatLevel(weak.data().xp);
    expect(gap).toBeGreaterThan(18);
    expect(gap).toBeLessThanOrEqual(30);
    expect(gp.combat.pvpBlocked(strong.p, weak.p)).toMatch(/only 5 apart/);
    const at = (level: number) => {
      const s = deepSpot(level);
      engine.teleport(strong.p.id, s.a.x, s.a.y);
      engine.teleport(weak.p.id, s.b.x, s.b.y);
      return gp.combat.pvpBlocked(strong.p, weak.p);
    };
    expect(at(24)).not.toBeNull();
    expect(at(25)).toBeNull();
    // Stepping back to the shallows protects again: the lower of the two counts.
    engine.teleport(weak.p.id, shallow.b.x, shallow.b.y);
    expect(gp.combat.pvpBlocked(strong.p, weak.p)).not.toBeNull();
  });
  it('tells the player each new level, and the way out', async () => {
    const one = deepSpot(1);
    const pl = await spawnPlayer({ x: one.a.x, y: world.data.deepwildY });
    const go = async (at: { x: number; y: number }) => {
      engine.teleport(pl.p.id, at.x, at.y);
      await run(1);
    };
    await go(one.a);
    await go(deepSpot(2).a);
    await go(deepSpot(2).b);
    await go(world.spawn);
    expect(pl.all('zone').map((z) => [z.danger, z.level])).toEqual([[true, 1], [true, 2], [false, 0]]);
  });
  it('teleports at once in the shallows, after a channel deeper, and not at all from the Deep Core', async () => {
    const cast = async (level: number) => {
      const s = deepSpot(level);
      const pl = await spawnPlayer(s.a, [], 40, { hitpoints: 40 });
      gp.data.get(pl.p.id)!.xp.magic = xpForLevel(99);
      expect(deepwildLevel(world, pl.p.x, pl.p.y)).toBe(level);
      gp.handle(pl.p, { t: 'teleport', seq: 1, to: 'Hollowmere' });
      return pl;
    };
    const out = (pl: Awaited<ReturnType<typeof cast>>) => !inDeepwild(world, pl.p.x, pl.p.y);
    expect(out(await cast(14))).toBe(true);
    const slow = await cast(20);
    expect(out(slow)).toBe(false);
    await run(8);
    expect(out(slow)).toBe(true);
    const struck = await cast(30);
    gp.combat.hurt(struck.p, 1, 0);
    await run(8);
    expect(out(struck)).toBe(false);
    const core = await cast(45);
    await run(8);
    expect(out(core)).toBe(false);
    expect(core.got.some((x) => x.t === 'msg' && /exit shrine/.test(x.text))).toBe(true);
  });
});

describe('sleeping monsters', () => {
  it('stand still with nobody near, but still come back from the dead', async () => {
    const all = [...gp.combat.monsters.values()];
    const before = all.map((m) => m.x * world.H + m.y);
    await run(5);
    expect(all.map((m) => m.x * world.H + m.y)).toEqual(before);
    const { m, stand } = lonely('mudling');
    freeze(m);
    const pl = await spawnPlayer(stand);
    m.hp = 1;
    gp.handle(pl.p, { t: 'attack', seq: 1, npcId: m.id });
    await run(5);
    expect(m.dead).toBe(true);
    engine.teleport(pl.p.id, world.spawn.x + 0, world.data.deepwildY + 30);
    await run(m.def.respawnTicks + 1);
    expect(m.dead).toBe(false);
  });
});

describe('dying in the Deepwild', () => {
  it('drops the whole pack where you fell, still yours for a minute', async () => {
    const { m, stand } = lonely('duskbear', 6, (x, y) => inDeepwild(world, x, y));
    freeze(m);
    const pl = await spawnPlayer(stand, [['coins', 10], ['tin_ore', 1]], 1);
    await run(6);
    expect(pl.all('died')).toHaveLength(1);
    const fallen = [...gp.ground.values()].filter((g) => g.x === stand.x && g.y === stand.y);
    expect(fallen.map((g) => [g.item, g.qty, g.owner])).toEqual(expect.arrayContaining([['coins', 10, pl.p.id], ['tin_ore', 1, pl.p.id]]));
  });
});

describe('account modes', () => {
  it('a Lone Hearth cannot see or take items other players dropped', async () => {
    const spot = world.spawn;
    const giver = await spawnPlayer(spot, [['pike', 1]]);
    const lone = await spawnPlayer(spot, [], 10, {}, 'lone_hearth');
    gp.handle(giver.p, { t: 'item', seq: 1, slot: 0, action: 'drop' });
    await run(102);
    const pile = [...gp.ground.values()].find((g) => g.item === 'pike')!;
    expect(lone.all('ground').some((x) => x.add.some((g) => g[0] === pile.id))).toBe(false);
    gp.handle(lone.p, { t: 'pickup', seq: 1, groundId: pile.id });
    expect(lone.got.some((x) => x.t === 'msg' && /Lone Hearth/.test(x.text))).toBe(true);
    expect(gp.ground.has(pile.id)).toBe(true);
  });
  it('an emberbound ember goes out on the first death, for good', async () => {
    const { m, stand } = lonely('duskbear');
    freeze(m);
    const pl = await spawnPlayer(stand, [], 1, {}, 'emberbound');
    const watcher = await spawnPlayer(world.spawn);
    await run(6);
    expect(pl.all('mode')).toEqual([{ t: 'mode', mode: 'wayfarer' }]);
    expect(watcher.got.some((x) => x.t === 'chat' && x.channel === 'system' && x.text.includes('ember has gone out'))).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    const [row] = await db.select().from(characters).where(eq(characters.id, pl.characterId));
    expect(row!.mode).toBe('wayfarer');
    expect(row!.emberOutAt).toBeInstanceOf(Date);
  });
});

describe('bows and staves', () => {
  /** A free tile `dist` tiles from the monster with a clear line of sight to it. */
  function shotSpot(m: Monster, dist: number) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
      const x = m.x + dx * dist, y = m.y + dy * dist;
      if (world.passable(x, y) && gp.combat.lineOfSight(x, y, m.x, m.y)) return { x, y };
    }
    return null;
  }
  it('a bow shoots from range without walking up, trains Ranged, and shows the arrow', async () => {
    const { m } = lonely('mudling', 8);
    freeze(m);
    const spot = shotSpot(m, 4)!;
    const pl = await spawnPlayer(spot, [['ash_shortbow', 1], ['tin_arrows', 50]], 10, { ranged: 5 });
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(3);
    expect([pl.p.x, pl.p.y]).toEqual([spot.x, spot.y]);
    expect(pl.xpIn('ranged')).toBeGreaterThan(0);
    expect(pl.data().inv.inventory.find((s) => s?.item === 'tin_arrows')!.qty).toBeLessThan(50); // shots consumed arrows
    expect(pl.xpIn('attack')).toBe(0);
    expect(pl.all('shots').flatMap((x) => x.list)).toContainEqual([1, pl.p.id, 0, m.id, 'arrow']);
  });
  it('walks into range when the target is too far', async () => {
    const { m } = lonely('mudling', 8);
    freeze(m);
    const far = shotSpot(m, 12) ?? shotSpot(m, 10)!;
    const pl = await spawnPlayer(far, [['ash_shortbow', 1], ['tin_arrows', 50]]);
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(10);
    expect(Math.max(Math.abs(pl.p.x - m.x), Math.abs(pl.p.y - m.y))).toBeLessThanOrEqual(7);
    expect(pl.all('shots').length).toBeGreaterThan(0);
  });
  it('a bow with no arrows cannot shoot, and a crossbow needs bolts not arrows', async () => {
    const { m } = lonely('mudling', 8);
    freeze(m);
    const spot = shotSpot(m, 4)!;
    const pl = await spawnPlayer(spot, [['ash_shortbow', 1]], 10, { ranged: 5 });
    gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(4);
    expect(pl.all('shots').length).toBe(0);
    expect(pl.xpIn('ranged')).toBe(0);
    expect(pl.all('msg').some((x) => /no arrows/.test(x.text))).toBe(true);

    const cb = await spawnPlayer(spot, [['ash_crossbow', 1], ['tin_arrows', 50]], 10, { ranged: 5 });
    gp.handle(cb.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(cb.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(4);
    expect(cb.all('shots').length).toBe(0); // arrows do not fit a crossbow
    const cb2 = await spawnPlayer(spot, [['ash_crossbow', 1], ['tin_bolts', 50]], 10, { ranged: 5 });
    gp.handle(cb2.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
    await gp.idle();
    gp.handle(cb2.p, { t: 'attack', seq: 2, npcId: m.id });
    await run(4);
    expect(cb2.all('shots').flatMap((x) => x.list)).toContainEqual([1, cb2.p.id, 0, m.id, 'bolt']);
    expect(cb2.data().inv.inventory.find((s) => s?.item === 'tin_bolts')!.qty).toBeLessThan(50);
  });
  it('trees and walls block a shot', () => {
    const W = world.W;
    for (let i = 0; i < world.data.obj.length; i++) {
      if (world.data.obj[i]?.t !== 'tree') continue;
      const x = i % W, y = Math.floor(i / W);
      if (world.passable(x - 2, y) && world.passable(x + 2, y) && world.passable(x - 1, y) && world.passable(x + 1, y)) {
        expect(gp.combat.lineOfSight(x - 2, y, x + 2, y)).toBe(false);
        expect(gp.combat.inReach(x - 2, y, x + 2, y, 7)).toBe(false);
        return;
      }
    }
    throw new Error('no tree to test with');
  });
  it('a staff casts magic, and an elemental staff hits a weakness harder', async () => {
    roll = 0.5;
    const hitWith = async (staff: string) => {
      const { m } = lonely('thornwolf', 8, (x, y) => !inDeepwild(world, x, y));
      freeze(m);
      m.hp = m.def.hitpoints;
      const spot = shotSpot(m, 3)!;
      const pl = await spawnPlayer(spot, [[staff, 1]], 99, { magic: 99, hitpoints: 99, defence: 99 });
      gp.handle(pl.p, { t: 'item', seq: 1, slot: 0, action: 'equip' });
      await gp.idle();
      gp.handle(pl.p, { t: 'attack', seq: 2, npcId: m.id });
      await run(2);
      const hit = pl.all('hits').flatMap((h) => h.list).find(([k, id]) => k === 0 && id === m.id)!;
      engine.teleport(pl.p.id, 3, 3);
      gp.combat.stop(pl.p.id);
      return { dmg: hit[2], pl };
    };
    const plain = await hitWith('ash_staff');
    const fire = await hitWith('ash_staff_fire');
    expect(plain.pl.xpIn('magic')).toBeGreaterThan(0);
    expect(fire.dmg).toBe(Math.round(plain.dmg * 1.3));
    expect(fire.pl.all('shots').flatMap((x) => x.list).some((s) => s[4] === 'fire')).toBe(true);
    expect(fire.pl.got.some((x) => x.t === 'msg' && /reels from the fire/.test(x.text))).toBe(true);
  });
  it('magic creatures strike from a distance', async () => {
    const { m } = lonely('aether_wisp', 5);
    freeze(m);
    const spot = shotSpot(m, 3)!;
    const pl = await spawnPlayer(spot, [], 40, { hitpoints: 40 });
    let gapAtFirstHit = -1;
    for (let i = 0; i < 8 && gapAtFirstHit < 0; i++) {
      await run(1);
      if (pl.all('hits').flatMap((h) => h.list).some(([k, id]) => k === 1 && id === pl.p.id)) gapAtFirstHit = Math.max(Math.abs(m.x - pl.p.x), Math.abs(m.y - pl.p.y));
    }
    expect(m.target).toBe(pl.p.id);
    expect(gapAtFirstHit).toBeGreaterThan(1);
    expect(pl.all('shots').flatMap((x) => x.list)).toContainEqual([0, m.id, 1, pl.p.id, 'magic']);
  });
  it('wearing a full set adds up its bonuses', async () => {
    const pl = await spawnPlayer(world.spawn, [['tin_chainbody', 1], ['tin_open_helm', 1], ['tin_shortsword', 1]]);
    for (const slot of [0, 1, 2]) gp.handle(pl.p, { t: 'item', seq: slot, slot, action: 'equip' });
    await gp.idle();
    const sum = ['tin_chainbody', 'tin_open_helm', 'tin_shortsword'].reduce((n, k) => n + data.itemMap.get(k)!.equip!.accuracy, 0);
    expect(gp.combat.bonus(pl.p.id, 'accuracy')).toBe(sum);
    expect(gp.combat.profile(pl.p).accuracy).toBe(1 + sum);
  });
});
