import { afterAll, describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import { createDb } from '../src/db/client.js';
import { accounts, characterCounters, characterSkills, characters } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { CRIER, LINES, News, cry, many } from '../src/engine/news.js';
import { createNewsStore } from '../src/engine/newsStore.js';
import { createProgressService } from '../src/engine/progress.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const progress = createProgressService(db);
const gp = new Gameplay(engine, createItemService(db, data), data, () => 0.5, undefined, progress);
const store = createNewsStore(db);
const news = new News(engine, data, store, progress);
gp.news = news;
afterAll(async () => { await gp.idle(); await news.idle(); await close(); });

let n = 0;
const unique = () => `n${Date.now().toString(36).slice(-6)}${n++}`;
type Who = Awaited<ReturnType<typeof traveller>>;
async function traveller() {
  const tag = unique();
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const at = world.spawn;
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? 10 : 1) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await gp.idle();
  const d = (gp as unknown as { data: Map<number, Parameters<News['cape']>[0]> }).data.get(a!.id)!;
  const cried = () => got.flatMap((x) => (x.t === 'chat' && x.from === CRIER ? [x.text] : []));
  return { tag, p, d, c: c!.id, got, cried };
}
const naming = (who: Who, texts: string[]) => texts.filter((t) => t.includes(who.tag) || t.includes(who.tag.charAt(0).toUpperCase() + who.tag.slice(1)));

describe('town crier', () => {
  it('cries a boss once, the first time anybody brings it down', async () => {
    const first = await traveller(), second = await traveller(), kind = unique();
    news.bossFelled(first.d, kind, 'The Vault Colossus');
    await news.idle();
    news.bossFelled(second.d, kind, 'The Vault Colossus');
    await news.idle();
    expect(naming(first, second.cried())).toHaveLength(1);
    expect(second.cried().join()).toMatch(/[Tt]he Vault Colossus/);
    expect(naming(second, first.cried())).toEqual([]);
  });

  it('says nothing of a boss somebody had already felled before there was a crier', async () => {
    const old = await traveller(), late = await traveller(), kind = unique();
    await db.insert(characterCounters).values({ characterId: old.c, key: `kill_${kind}`, value: 1 });
    const before = late.cried().length;
    news.bossFelled(late.d, kind, 'The Slag Tyrant');
    await news.idle();
    expect(late.cried()).toHaveLength(before);
  });

  it('tells a newcomer the latest news, and leaves out the name of anyone who asked', async () => {
    const hero = await traveller();
    await news.setQuiet(hero.p, hero.d, false);
    news.cape(hero.d);
    news.cape(hero.d);
    await news.idle();
    const arriving = await traveller();
    expect(naming(hero, arriving.cried())).toHaveLength(1);
    expect(arriving.cried().length).toBeLessThanOrEqual(3);
    gp.handle(hero.p, { t: 'crier', seq: 1, quiet: true });
    await gp.idle();
    expect(hero.got.filter((x) => x.t === 'crier').at(-1)).toEqual({ t: 'crier', quiet: true });
    const later = await traveller();
    expect(naming(hero, later.cried())).toEqual([]);
    expect(later.cried().join()).toMatch(/[Oo]ne who would not be named/);
  });

  it('forgets news older than a day', async () => {
    const hero = await traveller();
    news.cape(hero.d);
    await news.idle();
    expect(await store.recent(Date.now() + 1000, 3)).toEqual([]);
  });

  it('cries a rush on the Exchange only when goods of some worth run dear, once a day', async () => {
    const listener = await traveller();
    const item = [...data.itemMap.values()].find((i) => i.value >= 100)!;
    const cheap = [...data.itemMap.values()].find((i) => i.value < 20)!;
    // a day of its own each run, so that an earlier run has not cried it already
    const day = Date.UTC(1700, 0, 1) + (Date.now() % 100_000) * 24 * 3600_000;
    const then = new News(engine, data, store, progress, () => {}, () => day);
    const before = listener.cried().length;
    then.bought(item.key, 1.2);
    then.bought(cheap.key, 1.9);
    then.bought(item.key, 1.6);
    then.bought(item.key, 1.7);
    await then.idle();
    expect(listener.cried()).toHaveLength(before + 1);
    expect(listener.cried().at(-1)!.toLowerCase()).toContain(many(item.name));
  });

  it('speaks of goods in the plural, and keeps each line short enough for the chat box', () => {
    expect(['Iron bar', 'Oak Fire Staff', 'Raw pike', 'Iron ore', 'Ash logs', 'Potato', 'Tin Boots', 'Rough gem'].map(many))
      .toEqual(['iron bars', 'oak fire staves', 'raw pike', 'iron ore', 'ash logs', 'potatoes', 'tin boots', 'rough gems']);
    for (const line of Object.values(LINES).flat()) expect(line.length).toBeLessThanOrEqual(110);
  });

  it('starts every sentence with a capital and fills every gap', () => {
    for (const [kind, lines] of Object.entries(LINES)) {
      for (let i = 0; i < lines.length * 4; i++) {
        const text = cry({ kind, key: `${kind}:${i}`, subject: 'the Stone Warden', name: null })!;
        expect(text).not.toMatch(/[{}]/);
        expect(text).not.toMatch(/(^|[.!?] )\p{Ll}/u);
      }
    }
  });
});
