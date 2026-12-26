import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { accounts, auditLog } from '../db/schema.js';
import type { Role } from './tokens.js';

/**
 * What an account may do right now. Access tokens live for 15 minutes and carry the role
 * they were signed with, so anything that matters asks the database: a ban or a demotion
 * takes effect at once.
 */
export function createAccessCheck(db: Db) {
  /** `issuedAt` (seconds), when given, also asks whether the password or the sign-ins have been reset since that pass was signed. */
  return async (accountId: number, issuedAt?: number): Promise<{ role: Role; banned: boolean; stale?: boolean } | null> => {
    const [a] = await db.select({ role: accounts.role, bannedUntil: accounts.bannedUntil }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
    if (!a) return null;
    const [reset] = issuedAt === undefined ? [] : await db.select({ id: auditLog.id }).from(auditLog)
      .where(and(inArray(auditLog.action, ['account.password_reset', 'account.password_changed', 'account.sessions_ended', 'account.deleted']), eq(auditLog.target, String(accountId)), sql`date_trunc('second', ${auditLog.at}) > to_timestamp(${issuedAt})`)).limit(1);
    return { role: a.role, banned: !!a.bannedUntil && a.bannedUntil > new Date(), stale: !!reset };
  };
}
export type AccessCheck = ReturnType<typeof createAccessCheck>;
