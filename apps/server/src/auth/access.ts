import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { accounts } from '../db/schema.js';
import type { Role } from './tokens.js';

/**
 * What an account may do right now. Access tokens live for 15 minutes and carry the role
 * they were signed with, so anything that matters asks the database: a ban or a demotion
 * takes effect at once.
 */
export function createAccessCheck(db: Db) {
  return async (accountId: number): Promise<{ role: Role; banned: boolean } | null> => {
    const [a] = await db.select({ role: accounts.role, bannedUntil: accounts.bannedUntil }).from(accounts).where(eq(accounts.id, accountId)).limit(1);
    return a ? { role: a.role, banned: !!a.bannedUntil && a.bannedUntil > new Date() } : null;
  };
}
export type AccessCheck = ReturnType<typeof createAccessCheck>;
