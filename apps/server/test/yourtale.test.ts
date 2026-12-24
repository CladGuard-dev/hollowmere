import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { RUN_ENERGY_MAX, xpForLevel, type ServerPacket } from '@hollowmere/shared';
import { FINALE_ID, SkillId, loadGameData } from '@hollowmere/game-data';
import { World } from '@hollowmere/world';
import { createWriter, type Writer } from '../src/ai/writer.js';
import { createDb } from '../src/db/client.js';
import { accounts, characterSkills, characters } from '../src/db/schema.js';
import { GameEngine } from '../src/engine/engine.js';
import { Gameplay } from '../src/engine/gameplay.js';
import { createProgressService } from '../src/engine/progress.js';
import { createTaleStore } from '../src/engine/taleStore.js';
import { Tales } from '../src/engine/tales.js';
import { createItemService } from '../src/items/service.js';

const data = loadGameData();
const world = new World();
const { db, close } = createDb(process.env.DATABASE_URL!);
const engine = new GameEngine(world, { save: async () => {} } as never, { warn: () => {}, error: () => {} });
const gp = new Gameplay(engine, createItemService(db, data), data, () => 0.5, undefined, createProgressService(db));
const store = createTaleStore(db);
afterAll(async () => { await gp.idle(); await close(); });

let n = 0;
async function traveller() {
  const tag = `t${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag }).returning();
  const at = world.spawn;
  const [c] = await db.insert(characters).values({ accountId: a!.id, name: tag, x: at.x, y: at.y, hitpoints: 10 }).returning();
  await db.insert(characterSkills).values(SkillId.options.map((skill) => ({ characterId: c!.id, skill, xp: xpForLevel(skill === 'hitpoints' ? 10 : 1) })));
  const got: ServerPacket[] = [];
  const p = engine.join(a!.id, tag, at.x, at.y, RUN_ENERGY_MAX, (pk) => void got.push(pk));
  await gp.join(p, c!.id, 10, 'wayfarer');
  await gp.idle();
  const d = (gp as unknown as { data: Map<number, Parameters<Tales['note']>[0]> }).data.get(a!.id)!;
  const last = () => got.filter((x) => x.t === 'tale').at(-1) as Extract<ServerPacket, { t: 'tale' }>;
  return { tag, p, d, c: c!.id, got, last };
}
/** A writer that answers with whatever it is told to, keeping what it was asked. */
function scripted(answer: string | null) {
  const asked: { system: string; prompt: string }[] = [];
  const writer: Writer = { write: async (system, prompt) => { asked.push({ system, prompt }); return answer; } };
  return { writer, asked };
}
const good = 'You came to the Stone Warden with nothing but your nerve, and you put it down. The smoke stayed in your hair for days afterwards.';

async function read(tales: Tales, who: Awaited<ReturnType<typeof traveller>>) {
  gp.tales = tales;
  await tales.open(who.p, who.d);
  await tales.idle();
  return who.last();
}

describe('Your Tale', () => {
  it('writes a plain page with no AI, once a day, and spends the facts', async () => {
    let now = Date.now();
    const tales = new Tales(store, data, null, () => {}, () => now);
    const who = await traveller();
    expect((await read(tales, who)).pages).toEqual([]);
    tales.note(who.d, 'boss', 'Stone Warden');
    tales.note(who.d, 'boss', 'Stone Warden');
    tales.note(who.d, 'fell', 'Field rat');
    const first = await read(tales, who);
    expect(first).toMatchObject({ title: 'Your Tale', writing: false });
    expect(first.pages.map((p) => p.ai)).toEqual([false]);
    expect(first.pages[0]!.body.split('\n\n')).toHaveLength(3);
    expect(first.pages[0]!.body).toMatch(/Stone Warden/);
    expect(first.pages[0]!.body).toMatch(/[Aa] Field rat/);
    expect(await store.pending(who.c)).toEqual([]);
    tales.note(who.d, 'place', 'Thistlecombe');
    expect((await read(tales, who)).pages).toHaveLength(1);
    now += 24 * 3600_000;
    const next = await read(tales, who);
    expect(next.pages).toHaveLength(2);
    expect(next.pages[0]!.body).toContain('Thistlecombe');
    expect(next.pages[1]).toEqual(first.pages[0]);
  });

  it('uses the AI words when they keep to the facts, and never sends who the player is', async () => {
    const { writer, asked } = scripted(good);
    const tales = new Tales(store, data, writer);
    const who = await traveller();
    tales.note(who.d, 'boss', 'Stone Warden');
    tales.note(who.d, 'quest', 'E01');
    const page = (await read(tales, who)).pages[0]!;
    expect(page).toMatchObject({ body: good, ai: true });
    expect(asked[0]!.prompt).toContain("You saw The Miller's Measure, a matter in Thistlecombe, through to the end.");
    expect(asked[0]!.system + asked[0]!.prompt).not.toContain(who.tag);
  });

  it.each([
    ['names something that never happened', 'You walked out of Thistlecombe and found the Sunken Crown of King Aldous lying in the reeds, and took it home with you.'],
    ['gives the ending away', 'You put down the Stone Warden. Far below, the chronicle wrote your name in slow black ink and waited for more.'],
    ['is not there at all', null],
  ])('falls back to a plain page when the AI page %s', async (_, answer) => {
    const tales = new Tales(store, data, scripted(answer).writer);
    const who = await traveller();
    tales.note(who.d, 'boss', 'Stone Warden');
    const page = (await read(tales, who)).pages[0]!;
    expect(page.ai).toBe(false);
    expect(page.body).toBe(tales.plainPage([{ kind: 'boss', subject: 'Stone Warden' }]));
  });

  it('tells one foe, several places and several level marks once each', () => {
    const tales = new Tales(store, data, null);
    const page = (...facts: [string, string][]) => tales.plainPage(facts.map(([kind, subject]) => ({ kind, subject })));
    const times = (text: string, what: RegExp) => text.match(what)?.length ?? 0;
    const won = page(['fell', 'Stone Warden'], ['boss', 'Stone Warden'], ['close', 'Stone Warden']);
    expect(times(won, /Stone Warden/g)).toBe(1);
    expect(won).toContain('The Stone Warden broke you once');
    expect(won).toContain('next to nothing left');
    expect(page(['boss', 'Stone Warden'], ['fell', 'Stone Warden'])).toContain('You had the better of the Stone Warden once');
    expect(times(page(['boss', 'Stone Warden'], ['close', 'Stone Warden']), /Stone Warden/g)).toBe(1);
    expect(times(page(['close', 'Field rat'], ['fell', 'Field rat']), /Field rat/g)).toBe(1);
    expect(page(['place', 'Thistlecombe'], ['place', 'Cinderlea'])).toContain('to Thistlecombe and Cinderlea, each for the first time');
    expect(times(page(['level', 'mining 25'], ['level', 'fishing 50']), /thankless/g)).toBe(1);
    const rats = page(['fell', 'Field rat'], ['fell', 'Courtyard rat']);
    expect(times(rats, /broke you once|not all triumph|better of you/g)).toBe(2);
    expect(new Set(rats.match(/broke you once|not all triumph|better of you/g)).size).toBe(2);
  });

  it('records bosses the first time, close calls, new places and level marks as they happen', async () => {
    const tales = new Tales(store, data, null);
    gp.tales = tales;
    const who = await traveller();
    const warden = { def: data.npcs.find((x) => x.key === 'stone_warden')! } as Parameters<Gameplay['onKill']>[1];
    (who.d as unknown as { hp: number }).hp = 2;
    gp.onKill(who.p, warden);
    await gp.idle();
    (who.d as unknown as { hp: number }).hp = 10;
    gp.onKill(who.p, warden);
    await gp.idle();
    tales.levelled(who.d, 'mining', 24, 26);
    tales.levelled(who.d, 'mining', 26, 27);
    await tales.idle();
    const kinds = (await store.pending(who.c)).map((f) => `${f.kind}:${f.subject}`);
    expect(kinds).toEqual(expect.arrayContaining(['boss:Stone Warden', 'close:Stone Warden', 'level:mining 25']));
    expect(kinds.filter((k) => k.startsWith('boss'))).toHaveLength(1);
    expect(kinds.filter((k) => k.startsWith('level'))).toHaveLength(1);
  });

  it('takes its true name only once the last quest is done', async () => {
    const tales = new Tales(store, data, null);
    const who = await traveller();
    (who.d as unknown as { deeds: Map<string, object> }).deeds.set(FINALE_ID, { done: true });
    expect((await read(tales, who)).title).toBe('The Chronicle of Wyrdmere');
  });
});

describe('the AI writer', () => {
  it('asks for one short page, takes only a finished answer, and stops at the daily cap', async () => {
    const asked: Record<string, unknown>[] = [];
    let stop = 'end_turn';
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        asked.push(JSON.parse(body) as Record<string, unknown>);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: ' A page. ' }], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }));
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const writer = createWriter({ apiKey: 'test-key', model: 'claude-haiku-5-5', dailyCalls: 2, warn: () => {}, baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
    expect(await writer.write('s', 'p')).toBe('A page.');
    stop = 'refusal';
    expect(await writer.write('s', 'p')).toBeNull();
    expect(await writer.write('s', 'p')).toBeNull();
    expect(asked).toHaveLength(2);
    expect(asked[0]).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 2000, output_config: { effort: 'low' }, system: 's' });
    server.close();
  });
});
