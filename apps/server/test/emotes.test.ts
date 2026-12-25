import { afterAll, describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, WYRDMERE_EMOTES, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterSkills, characters, itemSlots } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';
import { createQuestService } from '../src/engine/quests.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, createItemService(db, data), data, () => 0.5, undefined, createProgressService(db), undefined, createQuestService(db));
afterAll(async () => { await gp.idle(); await close(); });

let n = 0;
async function player({ level = 1, lantern = false, contracts = 0, at = world.spawn } = {}) {
  const tag = `e${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? Math.max(10, level) : level) })));
  if (lantern) await db.insert(itemSlots).values({ characterId: c!.id, container: 'equipment', slot: 6, itemKey: 'festival_lantern', qty: 1 });
  if (contracts) await db.insert(characterCounters).values({ characterId: c!.id, key: 'kill_vaelen', value: 1 });
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await gp.idle();
  const open = () => got.flatMap((x) => (x.t === 'emotes' ? [x.open] : [])).at(-1)!;
  const seen = () => got.flatMap((x) => (x.t === 'emote' ? [[x.id, x.emote]] : []));
  const ask = (id?: string) => gp.handle(p, { t: 'emote', seq: 1, ...(id ? { id } : {}) });
  return { p, got, open, seen, ask, said: () => got.flatMap((x) => (x.t === 'msg' ? [x.text] : [])).at(-1) };
}

const starters = WYRDMERE_EMOTES.filter((e) => e.unlockRequirement.type === 'DEFAULT').map((e) => e.id);

describe('emotes', () => {
  it('tells a new character which are open', async () => {
    const g = await player();
    expect(g.open()).toEqual(starters);
  });

  it('opens skill, light and boss emotes from the server\'s own records', async () => {
    const g = await player({ level: 20, lantern: true, contracts: 1 });
    expect(g.open()).toEqual([...starters, 'WHET_BLADE', 'BREW_TOAST', 'LANTERN_SWEEP', 'RELIC_KNEEL']);
  });

  it('refuses a locked emote and shows nobody', async () => {
    const g = await player();
    g.ask('CHRONICLE_FLOURISH');
    expect(g.seen()).toEqual([]);
    expect(g.said()).toBe('Chronicle Flourish is locked: 200 Renown.');
    g.ask('NOT_AN_EMOTE');
    expect(g.seen()).toEqual([]);
  });

  it('shows an emote to those in view and not to those far off, one at a time', async () => {
    const a = await player(), b = await player(), far = await player({ at: { x: world.spawn.x + 80, y: world.spawn.y } });
    a.p.visible.add(b.p.id); b.p.visible.add(a.p.id);
    a.ask('HEARTH_WAVE');
    a.ask('TIP_HAT'); // too soon
    expect(a.seen()).toEqual([[a.p.id, 'HEARTH_WAVE']]);
    expect(b.seen()).toEqual([[a.p.id, 'HEARTH_WAVE']]);
    expect(far.seen()).toEqual([]);
  });

  it('stops you walking', async () => {
    const g = await player();
    g.p.path = [g.p.y * world.W + g.p.x + 1];
    g.ask('TIP_HAT');
    expect(g.p.path).toEqual([]);
  });
});
