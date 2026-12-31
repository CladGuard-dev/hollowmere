/*
 * The daily tidy: sign-in sessions and emailed links that can no longer be used are removed, with the
 * address and browser recorded beside them. Player reports, with the chat saved in them, go after twelve
 * months, and item history and new arrivals' first steps after ninety days, as the privacy page says. The audit log is deliberately left alone.
 */
import { isNotNull, lt, or } from 'drizzle-orm';
import { FIRST_STEPS_DAYS } from '../engine/firstSteps.js';
import { HISTORY_DAYS } from '../items/service.js';
import type { Db } from '../db/client.js';
import { emailTokens, firstSteps, idempotencyKeys, itemHistory, refreshTokens, reports } from '../db/schema.js';

export const CLEAN_EVERY_MS = 24 * 3600_000;
const KEYS_KEPT_MS = 7 * 24 * 3600_000;

export async function cleanUp(db: Db, now = new Date()) {
  // A used session is kept until it would have expired anyway: seeing it again is how a stolen one is caught.
  const sessions = await db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, now)).returning({ id: refreshTokens.id });
  const links = await db.delete(emailTokens).where(or(lt(emailTokens.expiresAt, now), isNotNull(emailTokens.usedAt))).returning({ id: emailTokens.id });
  const keys = await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, new Date(now.getTime() - KEYS_KEPT_MS))).returning({ key: idempotencyKeys.key });
  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const old = await db.delete(reports).where(lt(reports.createdAt, yearAgo)).returning({ id: reports.id });
  const history = await db.delete(itemHistory).where(lt(itemHistory.at, new Date(now.getTime() - HISTORY_DAYS * 24 * 3600_000))).returning({ id: itemHistory.id });
  const steps = await db.delete(firstSteps).where(lt(firstSteps.at, new Date(now.getTime() - FIRST_STEPS_DAYS * 24 * 3600_000))).returning({ mark: firstSteps.mark });
  return { steps: steps.length, history: history.length, sessions: sessions.length, links: links.length, keys: keys.length, reports: old.length };
}
