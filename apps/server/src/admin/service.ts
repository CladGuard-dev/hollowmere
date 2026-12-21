import { eq, ilike, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { accounts, characters, refreshTokens } from '../db/schema.js';
import { audit } from '../lib/audit.js';
import { AuthError } from '../auth/service.js';
import type { ItemService } from '../items/service.js';
import * as L from '../items/logic.js';
import type { GameData } from '@hollowmere/game-data';

export type Role = 'player' | 'moderator' | 'admin';

/** Staff operations on accounts and characters. Every action is audit-logged with its actor. */
export function createAdminService(db: Db, items: ItemService, game: GameData) {
  const mustAccount = async (accountId: number) => {
    const a = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    if (!a) throw new AuthError(404, 'no_account', 'No such account.');
    return a;
  };
  return {
    async search(q: string) {
      const like = `%${q.replace(/[%_]/g, '')}%`;
      return db.select({ accountId: accounts.id, email: accounts.email, name: accounts.displayName, role: accounts.role, bannedUntil: accounts.bannedUntil, verified: accounts.emailVerifiedAt, characterId: characters.id, characterName: characters.name, mode: characters.mode })
        .from(accounts).leftJoin(characters, eq(characters.accountId, accounts.id))
        .where(or(ilike(accounts.email, like), ilike(accounts.displayName, like))).limit(20);
    },
    async setRole(actor: number, accountId: number, role: Role) {
      await mustAccount(accountId);
      await db.update(accounts).set({ role, updatedAt: new Date() }).where(eq(accounts.id, accountId));
      await audit(db, 'admin.role', { actor, target: String(accountId), data: { role } });
    },
    /** Bans an account until now + hours and revokes every session, so the ban bites immediately. */
    async ban(actor: number, accountId: number, hours: number, reason?: string) {
      await mustAccount(accountId);
      const until = new Date(Date.now() + hours * 3600_000);
      await db.transaction(async (tx) => {
        await tx.update(accounts).set({ bannedUntil: until, updatedAt: new Date() }).where(eq(accounts.id, accountId));
        await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.accountId, accountId));
        await audit(tx, 'admin.ban', { actor, target: String(accountId), data: { hours, until, reason: reason ?? null } });
      });
      return until;
    },
    async unban(actor: number, accountId: number) {
      await mustAccount(accountId);
      await db.update(accounts).set({ bannedUntil: null, updatedAt: new Date() }).where(eq(accounts.id, accountId));
      await audit(db, 'admin.unban', { actor, target: String(accountId) });
    },
    async grant(actor: number, characterId: number, item: string, qty: number) {
      if (!game.itemMap.get(item)) throw new AuthError(400, 'no_item', `No item called ${item}.`);
      const ch = await db.query.characters.findFirst({ where: eq(characters.id, characterId) });
      if (!ch) throw new AuthError(404, 'no_character', 'No such character.');
      await items.mutate(characterId, (c) => L.addToInventory(game, c, item, qty), 'admin_grant');
      await audit(db, 'admin.grant', { actor, target: String(characterId), data: { item, qty } });
    },
  };
}
export type AdminService = ReturnType<typeof createAdminService>;
