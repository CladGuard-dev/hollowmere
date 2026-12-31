/*
 * What a player can ask for under data protection law: a copy of what is held about them, and its
 * removal. Run by the owner from the command line (see src/tools/account.ts).
 */
import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { hashPassword } from '../lib/crypto.js';

export const DEPARTED = 'Departed adventurer';
const REMOVED = '[removed at the writer’s request]';

/** Every table that holds rows for a character, found by its column, so that a new one is not forgotten. */
async function characterTables(db: Pick<Db, 'execute'>) {
  const rows = await db.execute(sql`select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name in ('character_id', 'seller_id') order by table_name`);
  return rows.map((r) => ({ table: String(r.table_name), column: String(r.column_name) }));
}

async function findAccount(db: Pick<Db, 'execute'>, email: string) {
  const [a] = await db.execute(sql`select id, email, display_name, role, email_verified_at, created_at, updated_at, banned_until, failed_logins, locked_until from accounts where lower(email) = lower(${email})`);
  if (!a) throw new Error(`no account uses ${email}`);
  return a;
}

/**
 * `forPlayer` is the download a signed-in player takes without staff looking it over first, so it leaves out what
 * other people wrote or did: the chat lines kept with a report about them, and staff's own log entries.
 */
export async function exportAccount(db: Db, email: string, opts: { forPlayer?: boolean } = {}) {
  const account = await findAccount(db, email);
  const id = Number(account.id);
  const characters = await db.execute(sql`select * from characters where account_id = ${id}`);
  const game: Record<string, unknown[]> = {};
  for (const c of characters) for (const t of await characterTables(db)) {
    const rows = await db.execute(sql`select * from ${sql.identifier(t.table)} where ${sql.identifier(t.column)} = ${Number(c.id)}`);
    if (rows.length) game[t.table] = [...(game[t.table] ?? []), ...rows];
  }
  const all = async (q: ReturnType<typeof sql>) => [...(await db.execute(q))];
  return {
    madeAt: new Date().toISOString(),
    account,
    characters: [...characters],
    game,
    sessions: await all(sql`select created_at, expires_at, revoked_at, ip, user_agent from refresh_tokens where account_id = ${id} order by created_at`),
    forumThreads: await all(sql`select board, title, created_at from forum_threads where author_id = ${id} order by id`),
    forumPosts: await all(sql`select thread_id, body, created_at from forum_posts where author_id = ${id} order by id`),
    reportsYouMade: await all(sql`select kind, target_name, reason, note, created_at, handled_at from reports where reporter_id = ${id} order by id`),
    // Who reported them is another person's data, so only what was reported.
    reportsAboutYou: await all(opts.forPlayer ? sql`select kind, reason, created_at, handled_at from reports where target_id = ${id} order by id` : sql`select kind, reason, excerpt, evidence, urgency, created_at, handled_at from reports where target_id = ${id} order by id`),
    kinship: {
      settings: await all(sql`select privacy, split_chat, share_location, last_seen_at from social_settings where account_id = ${id}`),
      // your own two lists; who else has listed you is their data
      lists: await all(sql`select l.kind, a.display_name, l.added_at from social_links l join accounts a on a.id = l.target_id where l.account_id = ${id} order by l.added_at`),
    },
    charter: {
      held: await all(sql`select until, kept from account_charter where account_id = ${id}`),
      days: await all(sql`select days, source from charter_grants where account_id = ${id}`),
      purchases: await all(sql`select product, days, status from charter_purchases where account_id = ${id}`),
      monthly: await all(sql`select subscription, active from charter_subscriptions where account_id = ${id}`),
    },
    auditLog: await all(opts.forPlayer ? sql`select at, action, data from audit_log where actor_account_id = ${id} order by id` : sql`select at, action, data from audit_log where actor_account_id = ${id} or target = ${String(id)} order by id`),
  };
}

/**
 * Removes a player: their character and everything it owns, their sessions, their posts and their
 * email address. What stays is a nameless account row, so that reports, ban and audit records (which
 * the privacy policy keeps) and other people's replies still make sense. Records of what was paid stay too,
 * against the nameless row, since accounts and refunds need them.
 */
export async function deleteAccount(db: Db, email: string) {
  const account = await findAccount(db, email);
  const id = Number(account.id);
  if (account.role !== 'player') throw new Error('this is a staff account: make it a player first');
  const paying = await db.execute(sql`select 1 from charter_subscriptions where account_id = ${id} and active`);
  if (paying.length) throw new Error('this account still pays for the Charter: cancel that at Stripe first');
  const unusable = await hashPassword(randomBytes(32).toString('base64'));
  await db.transaction(async (tx) => {
    await tx.execute(sql`delete from characters where account_id = ${id}`);
    for (const table of ['refresh_tokens', 'email_tokens', 'idempotency_keys', 'renown_gate_passes', 'account_charter', 'social_settings']) await tx.execute(sql`delete from ${sql.identifier(table)} where account_id = ${id}`);
    await tx.execute(sql`delete from social_links where account_id = ${id} or target_id = ${id}`);
    await tx.execute(sql`delete from saved_ground where owner = ${id} or kept = ${id}`);
    // A thread of theirs that others replied to stays, with their own words taken out of it.
    const shared = sql`select t.id from forum_threads t where t.author_id = ${id} and exists (select 1 from forum_posts p where p.thread_id = t.id and p.author_id <> ${id})`;
    await tx.execute(sql`update forum_posts set body = ${REMOVED}, author_name = ${DEPARTED} where author_id = ${id} and thread_id in (${shared})`);
    await tx.execute(sql`update forum_threads set author_name = ${DEPARTED}, title = ${REMOVED} where id in (${shared})`);
    await tx.execute(sql`delete from forum_posts where author_id = ${id} and thread_id not in (select id from forum_threads where author_id = ${id})`);
    await tx.execute(sql`delete from forum_threads where author_id = ${id} and author_name <> ${DEPARTED}`);
    await tx.execute(sql`update reports set target_name = ${DEPARTED} where target_id = ${id}`);
    // Not an address anyone can sign in or register with, which frees the real one.
    await tx.execute(sql`update accounts set email = ${`deleted-${id}`}, display_name = ${`Departed ${id}`}, password_hash = ${unusable}, email_verified_at = null, failed_logins = 0, locked_until = null, updated_at = now() where id = ${id}`);
    await tx.execute(sql`insert into audit_log (action, target) values ('account.deleted', ${String(id)})`);
  });
  return { id };
}
