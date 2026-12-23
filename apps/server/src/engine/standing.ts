import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { renownGatePasses } from '../db/schema.js';

/**
 * Which accounts are past the new-account limits. A pass is for good. The table was made for the Renown gate and is
 * what that gate will read, so everyone trusted now stays trusted when it arrives.
 */
export interface StandingService {
  has(accountId: number): Promise<boolean>;
  grant(accountId: number): Promise<void>;
}

export function createStandingService(db: Db): StandingService {
  return {
    async has(accountId) {
      const rows = await db.select().from(renownGatePasses).where(eq(renownGatePasses.accountId, accountId));
      return rows.length > 0;
    },
    async grant(accountId) {
      await db.insert(renownGatePasses).values({ accountId }).onConflictDoNothing();
    },
  };
}

/** In-memory stand-in. It trusts everyone unless told not to, so tests of other things are not about this. */
export function createMemoryStanding(everyone = true): StandingService {
  const passed = new Set<number>();
  return {
    async has(accountId) { return everyone || passed.has(accountId); },
    async grant(accountId) { passed.add(accountId); },
  };
}
