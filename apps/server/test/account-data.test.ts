import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { makeApp, startSmtp, uniq } from './helpers.js';
import { deleteAccount, exportAccount, DEPARTED } from '../src/ops/account-data.js';
import { cleanUp } from '../src/ops/cleanup.js';

let smtp: Awaited<ReturnType<typeof startSmtp>>;
let server: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => {
  smtp = await startSmtp();
  server = await makeApp(smtp.url);
});
afterAll(async () => {
  await server.app.close();
  await smtp.close();
});

async function register() {
  const name = `Del${uniq()}`.slice(0, 12), email = `${name.toLowerCase()}@example.test`;
  await server.app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'correct horse battery', displayName: name , over13: true} });
  const [a] = await server.db.execute(sql`update accounts set email_verified_at = now() where email = ${email} returning id`);
  return { name, email, id: Number(a!.id) };
}
const one = async (q: ReturnType<typeof sql>) => Number((await server.db.execute(q))[0]!.n);

describe('a player asking about their data', () => {
  it('gets a copy without the password, then is removed, leaving other people’s replies', async () => {
    const me = await register(), other = await register();
    const [t] = await server.db.execute(sql`insert into forum_threads (board, author_id, author_name, title) values ('general', ${me.id}, ${me.name}, 'hello') returning id`);
    await server.db.execute(sql`insert into forum_posts (thread_id, author_id, author_name, body) values (${t!.id}, ${me.id}, ${me.name}, 'mine'), (${t!.id}, ${other.id}, ${other.name}, 'a reply')`);

    const copy = await exportAccount(server.db, me.email);
    expect(copy.characters).toHaveLength(1);
    expect(copy.game.item_slots!.length).toBeGreaterThan(0);
    expect(copy.forumPosts).toHaveLength(1);
    expect(JSON.stringify(copy)).not.toContain('argon2');

    await deleteAccount(server.db, me.email);
    expect(await one(sql`select count(*) as n from characters where account_id = ${me.id}`)).toBe(0);
    expect(await one(sql`select count(*) as n from accounts where email = ${me.email} or display_name = ${me.name}`)).toBe(0);
    const posts = await server.db.execute(sql`select author_name, body from forum_posts where thread_id = ${t!.id} order by id`);
    expect(posts.map((p) => p.body)).toContain('a reply');
    expect(posts[0]!.author_name).toBe(DEPARTED);
    expect(JSON.stringify([...posts])).not.toContain('mine');
    await expect(deleteAccount(server.db, me.email)).rejects.toThrow('no account');
  });

  it('clears sessions and links that have run out, and keeps the rest', async () => {
    const me = await register();
    await server.db.execute(sql`insert into refresh_tokens (account_id, family_id, token_hash, expires_at, ip) values (${me.id}, gen_random_uuid(), ${uniq()}, now() - interval '1 day', '1.2.3.4'), (${me.id}, gen_random_uuid(), ${uniq()}, now() + interval '1 day', '1.2.3.4')`);
    await cleanUp(server.db);
    expect(await one(sql`select count(*) as n from refresh_tokens where account_id = ${me.id}`)).toBe(1);
  });
});
