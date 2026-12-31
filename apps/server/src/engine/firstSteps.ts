import type { Db } from '../db/client.js';
import { firstSteps } from '../db/schema.js';

/**
 * A new arrival's first steps: 'in' (first time in the world), 'court_1' and on (each step of the starter
 * courtyard finished) and 'left' (through the gate). Only the first time of each is kept.
 */
export interface FirstSteps {
  /** Never throws: a lost mark is only a lost mark, and must not stop anyone playing. */
  mark(characterId: number, mark: string): Promise<void>;
}

export const FIRST_STEPS_DAYS = 90;

export function createFirstSteps(db: Db, log: (err: unknown) => void = () => {}): FirstSteps {
  return {
    async mark(characterId, mark) {
      try { await db.insert(firstSteps).values({ characterId, mark }).onConflictDoNothing(); }
      catch (err) { log(err); }
    },
  };
}
