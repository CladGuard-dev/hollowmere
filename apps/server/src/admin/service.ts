import { writOf } from '@hollowmere/shared';
import { eq, ilike, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { accounts, characters, forumPosts, forumThreads, refreshTokens } from '../db/schema.js';
import { audit } from '../lib/audit.js';
import { AuthError } from '../auth/service.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import type { GameData } from '@hollowmere/game-data';

export type Role = 'player' | 'moderator' | 'admin';
const RANK: Record<Role, number> = { player: 0, moderator: 1, admin: 2 };

/** Staff operations on accounts and characters. Every action is audit-logged with its actor. */
export function createAdminService(db: Db, items: ItemService, game: GameData) {
  const mustAccount = async (accountId: number) => {
    const a = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    if (!a) throw new AuthError(404, 'no_account', 'No such account.');
    return a;
  };
  /** Staff may only act on accounts ranked strictly below their own, which also rules out themselves. */
  const mustOutrank = async (actor: number, accountId: number) => {
    const [me, them] = [await mustAccount(actor), await mustAccount(accountId)];
    if (actor === accountId) throw new AuthError(403, 'forbidden', 'You cannot do that to yourself.');
    if (RANK[them.role] >= RANK[me.role]) throw new AuthError(403, 'forbidden', 'You can only do that to someone ranked below you.');
  };
  return {
    async search(q: string) {
      const like = `%${q.replace(/[%_]/g, '')}%`;
      return db.select({ accountId: accounts.id, email: accounts.email, name: accounts.displayName, role: accounts.role, bannedUntil: accounts.bannedUntil, verified: accounts.emailVerifiedAt, characterId: characters.id, characterName: characters.name, mode: characters.mode })
        .from(accounts).leftJoin(characters, eq(characters.accountId, accounts.id))
        .where(or(ilike(accounts.email, like), ilike(accounts.displayName, like))).limit(20);
    },
    async setRole(actor: number, accountId: number, role: Role) {
      // not yourself, and not another admin: the owner cannot be locked out by a slip
      await mustOutrank(actor, accountId);
      await db.update(accounts).set({ role, updatedAt: new Date() }).where(eq(accounts.id, accountId));
      await audit(db, 'admin.role', { actor, target: String(accountId), data: { role } });
    },
    /** Bans an account until now + hours and revokes every session, so the ban bites immediately. */
    async ban(actor: number, accountId: number, hours: number, reason?: string) {
      await mustOutrank(actor, accountId);
      const until = new Date(Date.now() + hours * 3600_000);
      await db.transaction(async (tx) => {
        await tx.update(accounts).set({ bannedUntil: until, updatedAt: new Date() }).where(eq(accounts.id, accountId));
        await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.accountId, accountId));
        await audit(tx, 'admin.ban', { actor, target: String(accountId), data: { hours, until, reason: reason ?? null } });
      });
      return until;
    },
    async unban(actor: number, accountId: number) {
      await mustOutrank(actor, accountId);
      await db.update(accounts).set({ bannedUntil: null, updatedAt: new Date() }).where(eq(accounts.id, accountId));
      await audit(db, 'admin.unban', { actor, target: String(accountId) });
    },
    /** Removes an online player from the world. */
    async kick(actor: number, accountId: number, world: { has(accountId: number): boolean; disconnect(accountId: number): void }) {
      await mustOutrank(actor, accountId);
      if (!world.has(accountId)) throw new AuthError(409, 'not_online', 'They are not online.');
      world.disconnect(accountId);
      await audit(db, 'staff.kick', { actor, target: String(accountId) });
    },
    /** Removes one forum post. What it said goes into the audit log. */
    async deletePost(actor: number, postId: number) {
      await db.transaction(async (tx) => {
        const [gone] = await tx.delete(forumPosts).where(eq(forumPosts.id, postId)).returning();
        if (!gone) throw new AuthError(404, 'no_post', 'No such post.');
        await audit(tx, 'admin.forum.delete_post', { actor, target: String(postId), data: { threadId: gone.threadId, authorId: gone.authorId, body: gone.body } });
      });
    },
    /** Removes a thread and every post in it. */
    async deleteThread(actor: number, threadId: number) {
      await db.transaction(async (tx) => {
        const posts = await tx.delete(forumPosts).where(eq(forumPosts.threadId, threadId)).returning();
        const [gone] = await tx.delete(forumThreads).where(eq(forumThreads.id, threadId)).returning();
        if (!gone) throw new AuthError(404, 'no_thread', 'No such thread.');
        await audit(tx, 'admin.forum.delete_thread', { actor, target: String(threadId), data: { board: gone.board, title: gone.title, authorId: gone.authorId, posts: posts.map((p) => ({ id: p.id, authorId: p.authorId, body: p.body })) } });
      });
    },
    async grant(actor: number, characterId: number, item: string, qty: number) {
      if (!game.itemMap.get(item)) throw new AuthError(400, 'no_item', `No item called ${item}.`);
      if (writOf(item)) throw new AuthError(409, 'no_writ', 'Writs and shards cannot be given out by staff.');
      const ch = await db.query.characters.findFirst({ where: eq(characters.id, characterId) });
      if (!ch) throw new AuthError(404, 'no_character', 'No such character.');
      await items.mutate(characterId, (c) => L.addToInventory(game, c, item, qty), 'admin_grant');
      await audit(db, 'admin.grant', { actor, target: String(characterId), data: { item, qty } });
    },
  };
}
export type AdminService = ReturnType<typeof createAdminService>;
