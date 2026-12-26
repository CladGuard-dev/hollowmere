import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { xpForLevel } from '@hollowmere/shared';
import { characters, characterSkills } from '../src/db/schema.js';
import { makeApp, startSmtp, tokenFrom, uniq } from './helpers.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let ctx: Awaited<ReturnType<typeof makeApp>>;

beforeAll(async () => {
  smtp = await startSmtp();
  ctx = await makeApp(smtp.url, { LOGIN_RATE_LIMIT: '100' });
});
afterAll(async () => {
  await ctx.app.close();
  await smtp.close();
});

async function member() {
  const id = uniq();
  const email = `f${id}@example.com`;
  const password = 'correct horse battery';
  const name = `F${id}`;
  const r = await ctx.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, displayName: name , over13: true} });
  expect(r.statusCode).toBe(201);
  const mail = smtp.inbox.filter((m) => m.to === email).at(-1);
  expect((await ctx.app.inject({ method: 'POST', url: '/auth/verify-email', payload: { token: tokenFrom(mail) } })).statusCode).toBe(200);
  const login = await ctx.app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
  expect(login.statusCode).toBe(200);
  return { email, name, token: login.json().accessToken as string };
}
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

describe('forum', () => {
  it('needs the game login to post, then threads and replies flow', { timeout: 20_000 }, async () => {
    const anon = await ctx.app.inject({ method: 'POST', url: '/forum/threads', payload: { board: 'general', title: 'Hello world', body: 'First!' } });
    expect(anon.statusCode).toBe(401);

    const u = await member();
    const staff = await ctx.app.inject({ method: 'POST', url: '/forum/threads', headers: auth(u.token), payload: { board: 'announcements', title: 'News', body: 'Stuff' } });
    expect(staff.statusCode).toBe(403);

    const made = await ctx.app.inject({ method: 'POST', url: '/forum/threads', headers: auth(u.token), payload: { board: 'general', title: 'Best fishing spot?', body: 'The lake by the mill, surely.' } });
    expect(made.statusCode).toBe(200);
    const threadId = made.json().id as number;

    const list = await ctx.app.inject({ method: 'GET', url: '/forum/threads?board=general' });
    expect(list.json().threads.some((t: { id: number; author: string }) => t.id === threadId && t.author === u.name)).toBe(true);

    const read = await ctx.app.inject({ method: 'GET', url: `/forum/threads/${threadId}` });
    expect(read.json().posts).toHaveLength(1);
    expect(read.json().posts[0].body).toContain('mill');

    const reply = await ctx.app.inject({ method: 'POST', url: `/forum/threads/${threadId}/posts`, headers: auth(u.token), payload: { body: 'Agreed.' } });
    expect(reply.statusCode).toBe(200);
    const reread = await ctx.app.inject({ method: 'GET', url: `/forum/threads/${threadId}` });
    expect(reread.json().posts).toHaveLength(2);

    await new Promise((r) => setTimeout(r, 5_100)); // one post at a time
    await ctx.app.inject({ method: 'POST', url: `/forum/threads/${threadId}/posts`, headers: auth(u.token), payload: { body: 'This rod is shit.' } });
    const third = await ctx.app.inject({ method: 'GET', url: `/forum/threads/${threadId}` });
    expect(third.json().posts.at(-1).body).toBe('This rod is ****.');

    const boards = await ctx.app.inject({ method: 'GET', url: '/forum/boards' });
    expect(boards.json().boards.find((b: { id: string }) => b.id === 'general').threads).toBeGreaterThanOrEqual(1);
  });

  it('highscores list the top five per skill from real xp', async () => {
    const u = await member();
    const ch = (await ctx.db.select().from(characters).where(eq(characters.name, u.name)))[0]!;
    // more than any other test's character can have: they share this database, and only five places are listed
    const xp = xpForLevel(99) + 1_000;
    await ctx.db.insert(characterSkills).values({ characterId: ch.id, skill: 'farming', xp })
      .onConflictDoUpdate({ target: [characterSkills.characterId, characterSkills.skill], set: { xp } });
    const r = await ctx.app.inject({ method: 'GET', url: '/highscores' });
    expect(r.statusCode).toBe(200);
    const farming = r.json().skills.find((s: { id: string }) => s.id === 'farming');
    expect(farming.top.some((row: { name: string; level: number }) => row.name === u.name && row.level === 99)).toBe(true);
    expect(r.json().overall.length).toBeGreaterThanOrEqual(1);
    // and it does not stay at the top for the next run
    await ctx.db.delete(characterSkills).where(and(eq(characterSkills.characterId, ch.id), eq(characterSkills.skill, 'farming')));
  });
});
