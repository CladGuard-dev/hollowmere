/*
 * The daily tidy: sign-in sessions and emailed links that can no longer be used are removed, with the
 * address and browser recorded beside them. Reports and the audit log are deliberately left alone.
 */
import { isNotNull, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { emailTokens, idempotencyKeys, refreshTokens } from '../db/schema.js';

export const CLEAN_EVERY_MS = 24 * 3600_000;
const KEYS_KEPT_MS = 7 * 24 * 3600_000;

export async function cleanUp(db: Db, now = new Date()) {
  // A used session is kept until it would have expired anyway: seeing it again is how a stolen one is caught.
  const sessions = await db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, now)).returning({ id: refreshTokens.id });
  const links = await db.delete(emailTokens).where(or(lt(emailTokens.expiresAt, now), isNotNull(emailTokens.usedAt))).returning({ id: emailTokens.id });
  const keys = await db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, new Date(now.getTime() - KEYS_KEPT_MS))).returning({ key: idempotencyKeys.key });
  return { sessions: sessions.length, links: links.length, keys: keys.length };
}
