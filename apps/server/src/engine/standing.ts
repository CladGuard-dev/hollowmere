import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characters, renownGate, renownGatePasses } from '../db/schema.js';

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

/**
 * Opens the 10-Renown gate, once ever: every account that has played by this moment gets a pass for good, including
 * those who joined under the gentler first rule and never met it. Run at start-up, before anyone can join, as soon
 * as the quests in the game are enough for the gate (game-data standingRule). Safe to run on every start.
 */
export async function openGate(db: Db): Promise<boolean> {
  return db.transaction(async (tx) => {
    const first = await tx.insert(renownGate).values({ id: 1 }).onConflictDoNothing().returning({ id: renownGate.id });
    if (!first.length) return false;
    const played = await tx.selectDistinct({ accountId: characters.accountId }).from(characters);
    for (let i = 0; i < played.length; i += 1000) await tx.insert(renownGatePasses).values(played.slice(i, i + 1000)).onConflictDoNothing();
    return true;
  });
}
