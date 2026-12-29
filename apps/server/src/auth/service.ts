import { and, eq, isNull, sql, or, lte } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { COURT_DEED } from '@hollowmere/game-data';
import { isReservedName, xpForLevel, type AccountMode, type Look } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { accounts, characters, characterSkills, emailTokens, itemSlots, refreshTokens, characterDeeds, auditLog } from '../db/schema.js';
import { burnPasswordTime, hashPassword, newToken, sha256, verifyPassword } from '../lib/crypto.js';
import type { Mailer } from '../lib/mailer.js';
import { audit } from '../lib/audit.js';
import type { TokenService } from './tokens.js';

/** What every new character starts with: enough to try each gathering skill. */
export const STARTER_KIT: [string, number][] = [['coins', 25], ['tin_axe', 1], ['tin_pickaxe', 1], ['small_net', 1], ['tinderbox', 1], ['tin_shortsword', 1]];

export class AuthError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const SKILLS = ['attack', 'strength', 'defence', 'hitpoints', 'ranged', 'magic', 'woodcutting', 'mining', 'fishing', 'cooking', 'firemaking', 'smithing', 'fletching', 'crafting', 'farming', 'draughtcraft', 'wardenry', 'taming', 'riding', 'companion'];
const MAX_FAILED = 8;
const LOCK_MINUTES = 15;
const VERIFY_TTL_MS = 24 * 3600_000;
const RESET_TTL_MS = 3600_000;

export interface AuthDeps { db: Db; mailer: Mailer; tokens: TokenService; publicOrigin: string; refreshTtlS: number; arrival: { x: number; y: number }; onMailError?: (err: unknown, accountId: number) => void; onPasswordReset?: (accountId: number) => void; nameRefused: (name: string) => boolean }
export interface Issued { accessToken: string; refreshToken: string; refreshExpiresAt: Date }
interface Meta { ip?: string | undefined; userAgent?: string | undefined }

export function createAuthService(d: AuthDeps) {
  async function issue(accountId: number, familyId: string, meta: Meta, tx: Pick<Db, 'insert'> = d.db): Promise<{ token: string; id: string; expiresAt: Date }> {
    const token = newToken();
    const expiresAt = new Date(Date.now() + d.refreshTtlS * 1000);
    const [row] = await tx.insert(refreshTokens).values({ accountId, familyId, tokenHash: sha256(token), expiresAt, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 300) ?? null }).returning({ id: refreshTokens.id });
    return { token, id: row!.id, expiresAt };
  }
  async function access(accountId: number) {
    const a = await d.db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    if (!a) throw new AuthError(401, 'invalid_session', 'Session is no longer valid.');
    return d.tokens.signAccess({ sub: String(a.id), name: a.displayName, role: a.role, verified: !!a.emailVerifiedAt });
  }
  async function sendEmailToken(accountId: number, email: string, purpose: 'verify' | 'reset') {
    const token = newToken();
    await d.db.insert(emailTokens).values({ accountId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + (purpose === 'verify' ? VERIFY_TTL_MS : RESET_TTL_MS)) });
    const link = `${d.publicOrigin}/${purpose === 'verify' ? 'verify' : 'reset'}?token=${token}`;
    const text = purpose === 'verify'
      ? `Welcome to Wyrdmere!\n\nConfirm your email to start playing:\n${link}\n\nThis link expires in 24 hours. If you didn't sign up, ignore this email.`
      : `Someone asked to reset your Wyrdmere password.\n\nSet a new one here:\n${link}\n\nThis link expires in 1 hour. If it wasn't you, ignore this email; your password hasn't changed.`;
    await d.mailer.send(email, purpose === 'verify' ? 'Confirm your Wyrdmere account' : 'Reset your Wyrdmere password', text);
  }
  /**
   * A mail server having a bad moment must not turn into a 500: the account exists, and on the
   * resend and reset forms an error would also reveal which addresses are registered.
   */
  async function trySendEmailToken(accountId: number, email: string, purpose: 'verify' | 'reset') {
    try {
      await sendEmailToken(accountId, email, purpose);
      return true;
    } catch (err) {
      d.onMailError?.(err, accountId);
      return false;
    }
  }
  async function tryNotice(email: string) {
    try {
      await d.mailer.send(email, 'Your Wyrdmere account', `Someone tried to make a new Wyrdmere account with this email address, which already has one.\n\nIf that was you, sign in instead, or reset your password at ${d.publicOrigin}/account. If it was not, you can ignore this.`);
      return true;
    } catch (err) {
      d.onMailError?.(err, 0);
      return false;
    }
  }
  async function consumeEmailToken(token: string, purpose: 'verify' | 'reset') {
    const [row] = await d.db.update(emailTokens).set({ usedAt: new Date() })
      .where(and(eq(emailTokens.tokenHash, sha256(token)), eq(emailTokens.purpose, purpose), isNull(emailTokens.usedAt), sql`${emailTokens.expiresAt} > now()`))
      .returning({ accountId: emailTokens.accountId });
    if (!row) throw new AuthError(400, 'invalid_token', 'This link is invalid or has expired.');
    return row.accountId;
  }

  /* Wrong guesses at an email nobody has lock in the same way as at a real one, so the lock says nothing. */
  const unknown = new Map<string, { tries: number; until: number }>();
  function countUnknown(email: string) {
    const key = email.toLowerCase();
    const g = unknown.get(key) ?? { tries: 0, until: 0 };
    if (g.until > Date.now()) throw lockedOut();
    if (++g.tries >= MAX_FAILED) Object.assign(g, { tries: 0, until: Date.now() + LOCK_MINUTES * 60_000 });
    unknown.delete(key);
    unknown.set(key, g);
    if (unknown.size > 10_000) unknown.delete(unknown.keys().next().value!);
  }
  const lockedOut = () => new AuthError(429, 'locked', 'Too many failed attempts. Try again in a few minutes.');
  /* One answer for a wrong password, an email nobody has and an account not yet confirmed. */
  const refused = () => new AuthError(401, 'bad_credentials', 'Email or password is wrong, or the email is not confirmed yet.');

  return {
    async register(input: { email: string; password: string; displayName: string; mode?: AccountMode; appearance?: Look }, meta: Meta) {
      if (isReservedName(input.displayName) || d.nameRefused(input.displayName)) throw new AuthError(409, 'name_taken', 'That name is not available.');
      const passwordHash = await hashPassword(input.password);
      const id = await d.db.transaction(async (tx) => {
        // Names are compared as they look: 0 as o, 1 and i as l, 5 as s, spacing and punctuation ignored.
        const looks = (v: unknown) => sql`translate(lower(${v}), '01i5 _-.', 'olls')`;
        const named = await tx.select({ id: accounts.id }).from(accounts).where(sql`${looks(accounts.displayName)} = ${looks(sql`${input.displayName}::text`)}`).limit(1);
        const held = await tx.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.action, 'account.name_held'), sql`${looks(sql`${auditLog.data}->>'name'`)} = ${looks(sql`${input.displayName}::text`)}`)).limit(1);
        if (named.length || held.length) throw new AuthError(409, 'name_taken', 'That name is taken.');
        // A taken email is not said out loud: the answer is the same, and its owner is told by email.
        const owned = await tx.select({ id: accounts.id }).from(accounts).where(sql`lower(${accounts.email}) = lower(${input.email})`).limit(1);
        // The name asked for is kept back all the same, as it would have been had an account been made.
        if (owned.length) {
          await audit(tx, 'account.name_held', { data: { name: input.displayName } });
          return null;
        }
        const [acc] = await tx.insert(accounts).values({ email: input.email, passwordHash, displayName: input.displayName }).returning({ id: accounts.id });
        const [ch] = await tx.insert(characters).values({ accountId: acc!.id, name: input.displayName, x: d.arrival.x, y: d.arrival.y, mode: input.mode ?? 'wayfarer', appearance: input.appearance ?? null }).returning({ id: characters.id });
        await tx.insert(characterSkills).values(SKILLS.map((skill) => ({ characterId: ch!.id, skill, xp: skill === 'hitpoints' ? xpForLevel(10) : 0 })));
        await tx.insert(itemSlots).values(STARTER_KIT.map(([itemKey, qty], slot) => ({ characterId: ch!.id, container: 'inventory' as const, slot, itemKey, qty })));
        // A new arrival wakes in the starter courtyard with its deed running; finishing it opens the gate.
        await tx.insert(characterDeeds).values({ characterId: ch!.id, deed: COURT_DEED });
        await audit(tx, 'account.register', { actor: acc!.id, data: { ip: meta.ip, over13: true } });
        return acc!.id;
      });
      if (id === null) return { mailed: await tryNotice(input.email) };
      return { mailed: await trySendEmailToken(id, input.email, 'verify') };
    },

    async verifyEmail(token: string) {
      const accountId = await consumeEmailToken(token, 'verify');
      await d.db.update(accounts).set({ emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(accounts.id, accountId));
      return { accountId };
    },

    async resendVerification(email: string) {
      const a = await d.db.query.accounts.findFirst({ where: sql`lower(${accounts.email}) = lower(${email})` });
      if (a && !a.emailVerifiedAt) await trySendEmailToken(a.id, a.email, 'verify');
    },

    async login(input: { email: string; password: string }, meta: Meta): Promise<Issued> {
      const a = await d.db.query.accounts.findFirst({ where: sql`lower(${accounts.email}) = lower(${input.email})` });
      if (!a) {
        countUnknown(input.email);
        await burnPasswordTime(input.password);
        throw refused();
      }
      // A lock set off by guesses from elsewhere does not shut out an address that has signed in before.
      const locked = !!a.lockedUntil && a.lockedUntil > new Date();
      const known = locked && !!meta.ip && !!(await d.db.select({ id: refreshTokens.id }).from(refreshTokens).where(and(eq(refreshTokens.accountId, a.id), eq(refreshTokens.ip, meta.ip))).limit(1)).length;
      if (locked && !known) throw lockedOut();
      // Each try is counted, in one statement, before the password is looked at.
      const [counted] = known ? [{ tries: 0 }] : await d.db.update(accounts).set({ failedLogins: sql`${accounts.failedLogins} + 1` })
        .where(and(eq(accounts.id, a.id), or(isNull(accounts.lockedUntil), lte(accounts.lockedUntil, new Date())))).returning({ tries: accounts.failedLogins });
      const lock = async () => {
        const done = await d.db.update(accounts).set({ failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) })
          .where(and(eq(accounts.id, a.id), or(isNull(accounts.lockedUntil), lte(accounts.lockedUntil, new Date())))).returning({ id: accounts.id });
        if (done.length) await audit(d.db, 'account.locked', { target: String(a.id), data: { ip: meta.ip } });
      };
      if (!counted || counted.tries > MAX_FAILED) {
        if (counted) await lock();
        throw lockedOut();
      }
      const right = await verifyPassword(a.passwordHash, input.password);
      if (!right || !a.emailVerifiedAt) {
        if (counted.tries >= MAX_FAILED) await lock();
        throw refused();
      }
      if (!known) await d.db.update(accounts).set({ failedLogins: 0, lockedUntil: null }).where(eq(accounts.id, a.id));
      if (a.bannedUntil && a.bannedUntil > new Date()) throw new AuthError(403, 'banned', 'This account is banned.');
      const r = await issue(a.id, randomUUID(), meta);
      return { accessToken: await access(a.id), refreshToken: r.token, refreshExpiresAt: r.expiresAt };
    },

    /** Rotates a refresh token. Reusing an already-rotated token revokes its whole family (stolen-token defence). */
    async refresh(token: string, meta: Meta): Promise<Issued> {
      const now = new Date();
      const out = await d.db.transaction(async (tx) => {
        const rows = await tx.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(token))).for('update');
        const row = rows[0];
        if (!row) throw new AuthError(401, 'invalid_session', 'Session is no longer valid.');
        if (row.revokedAt) {
          await tx.update(refreshTokens).set({ revokedAt: now }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
          await audit(tx, 'auth.refresh_reuse', { target: String(row.accountId), data: { family: row.familyId, ip: meta.ip } });
          return { reuse: true as const };
        }
        if (row.expiresAt <= now) throw new AuthError(401, 'invalid_session', 'Session expired.');
        const next = await issue(row.accountId, row.familyId, meta, tx);
        await tx.update(refreshTokens).set({ revokedAt: now, replacedBy: next.id }).where(eq(refreshTokens.id, row.id));
        return { reuse: false as const, accountId: row.accountId, next };
      });
      if (out.reuse) throw new AuthError(401, 'invalid_session', 'Session is no longer valid.');
      return { accessToken: await access(out.accountId), refreshToken: out.next.token, refreshExpiresAt: out.next.expiresAt };
    },

    async logout(token: string) {
      const row = await d.db.query.refreshTokens.findFirst({ where: eq(refreshTokens.tokenHash, sha256(token)) });
      if (row) await d.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
    },

    async requestReset(email: string) {
      const a = await d.db.query.accounts.findFirst({ where: sql`lower(${accounts.email}) = lower(${email})` });
      if (a) await trySendEmailToken(a.id, a.email, 'reset');
    },

    async resetPassword(token: string, password: string) {
      const accountId = await consumeEmailToken(token, 'reset');
      const passwordHash = await hashPassword(password);
      await d.db.transaction(async (tx) => {
        await tx.update(accounts).set({ passwordHash, failedLogins: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(accounts.id, accountId));
        await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.accountId, accountId), isNull(refreshTokens.revokedAt)));
        await audit(tx, 'account.password_reset', { target: String(accountId) });
      });
      d.onPasswordReset?.(accountId);
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
