/*
 * The signed-in player's own account: what the website's My Account page shows and changes.
 *
 * Anything that could take an account away (a new email, a new password, the data, deletion) asks for the current
 * password again, with the same count of wrong tries as signing in. A new email and a deletion also wait for a link
 * sent by email. Those links are signed rather than stored: they carry a fingerprint of the account as it was, so a
 * newer request, a password change or a reset puts every older link out.
 */
import { and, asc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { levelForXp } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { accounts, characters, characterSkills, emailTokens, refreshTokens } from '../db/schema.js';
import { hashPassword, newToken, sha256, verifyPassword } from '../lib/crypto.js';
import type { Mailer } from '../lib/mailer.js';
import { audit } from '../lib/audit.js';
import { AuthError } from '../auth/service.js';
import type { TokenService } from '../auth/tokens.js';
import { deleteAccount, exportAccount } from '../ops/account-data.js';

const MAX_FAILED = 8;
const LOCK_MINUTES = 15;
/** Emails one account may set off in a day from this page, so that it cannot be used to fill a stranger's inbox. */
const MAILS_PER_DAY = 6;
const LINK_HOURS = { email: 24, delete: 1 } as const;
type Purpose = keyof typeof LINK_HOURS;

export interface AccountDeps {
  db: Db; mailer: Mailer; tokens: TokenService; secret: string; publicOrigin: string; refreshTtlS: number;
  /** Takes the account's character out of the world, saved, before it changes hands or goes. */
  eject: (accountId: number) => Promise<void>;
  /** Runs before an account is deleted (a payment to stop, say). Throwing keeps the account. */
  beforeDelete?: (accountId: number) => Promise<void>;
  onMailError?: (err: unknown, accountId: number) => void;
}
export interface Meta { ip?: string | undefined; userAgent?: string | undefined }

/** "Chrome on Android", from a browser's own description of itself. */
export function deviceName(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\w*\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'A browser';
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  return system ? `${browser} on ${system}` : browser;
}

export function createAccountService(d: AccountDeps) {
  const key = new TextEncoder().encode(d.secret);
  const mails = new Map<number, { day: number; sent: number }>();

  async function find(accountId: number) {
    const a = await d.db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    // a deleted account leaves a nameless, unconfirmed row behind; a pass signed just before opens nothing
    if (!a || !a.emailVerifiedAt) throw new AuthError(401, 'invalid_session', 'Session is no longer valid.');
    return a;
  }
  type Account = Awaited<ReturnType<typeof find>>;

  function mayMail(accountId: number) {
    const day = Math.floor(Date.now() / 86_400_000);
    const m = mails.get(accountId);
    const now = m && m.day === day ? m : { day, sent: 0 };
    if (now.sent >= MAILS_PER_DAY) throw new AuthError(429, 'too_many', 'That is as many emails as we send for one account in a day. Try again tomorrow.');
    now.sent++;
    mails.set(accountId, now);
  }
  async function notice(accountId: number, to: string, subject: string, text: string) {
    try { await d.mailer.send(to, subject, text); return true; }
    catch (err) { d.onMailError?.(err, accountId); return false; }
  }

  /** The current password, asked for again. Wrong tries are counted and lock the account as they do at sign-in. */
  async function proven(accountId: number, password: string, meta: Meta): Promise<Account> {
    const a = await find(accountId);
    const locked = () => new AuthError(429, 'locked', 'Too many wrong passwords. Try again in a few minutes.');
    const free = or(isNull(accounts.lockedUntil), lte(accounts.lockedUntil, new Date()));
    const [counted] = await d.db.update(accounts).set({ failedLogins: sql`${accounts.failedLogins} + 1` }).where(and(eq(accounts.id, a.id), free)).returning({ tries: accounts.failedLogins });
    const lock = async () => {
      const done = await d.db.update(accounts).set({ failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) }).where(and(eq(accounts.id, a.id), free)).returning({ id: accounts.id });
      if (done.length) await audit(d.db, 'account.locked', { target: String(a.id), data: { ip: meta.ip } });
    };
    if (!counted || counted.tries > MAX_FAILED) {
      if (counted) await lock();
      throw locked();
    }
    if (!await verifyPassword(a.passwordHash, password)) {
      if (counted.tries >= MAX_FAILED) await lock();
      throw new AuthError(403, 'wrong_password', 'That is not your current password.');
    }
    await d.db.update(accounts).set({ failedLogins: 0, lockedUntil: null }).where(eq(accounts.id, a.id));
    return a;
  }

  const fingerprint = (a: Account) => sha256(`${a.id}\n${a.email}\n${a.passwordHash}\n${a.updatedAt.getTime()}`);
  /** Moves the account on, which puts out every link sent before now, and returns it as it then stands. */
  async function turnOver(accountId: number) {
    await d.db.update(accounts).set({ updatedAt: new Date() }).where(eq(accounts.id, accountId));
    return find(accountId);
  }
  const sign = (a: Account, purpose: Purpose, extra: Record<string, string> = {}) => new SignJWT({ ...extra, purpose, was: fingerprint(a) })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(String(a.id)).setIssuer('hollowmere').setAudience('wyrdmere-account')
    .setIssuedAt().setExpirationTime(`${LINK_HOURS[purpose]}h`).sign(key);
  async function open(token: string, purpose: Purpose) {
    const gone = () => new AuthError(400, 'invalid_token', 'This link is invalid, has expired or has been replaced by a newer one.');
    let p;
    try { ({ payload: p } = await jwtVerify(token, key, { issuer: 'hollowmere', audience: 'wyrdmere-account', algorithms: ['HS256'] })); }
    catch { throw gone(); }
    const a = await d.db.query.accounts.findFirst({ where: eq(accounts.id, Number(p.sub)) });
    if (!a || p.purpose !== purpose || p.was !== fingerprint(a)) throw gone();
    return { a, payload: p };
  }

  /** Emailed password links made before a change of password or address must not outlive it. */
  const spendEmailLinks = (tx: Pick<Db, 'update'>, accountId: number) => tx.update(emailTokens).set({ usedAt: new Date() }).where(and(eq(emailTokens.accountId, accountId), isNull(emailTokens.usedAt)));

  async function issue(tx: Pick<Db, 'insert'>, a: Account, familyId: string, meta: Meta) {
    const refreshToken = newToken();
    const refreshExpiresAt = new Date(Date.now() + d.refreshTtlS * 1000);
    await tx.insert(refreshTokens).values({ accountId: a.id, familyId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 300) ?? null });
    return { refreshToken, refreshExpiresAt };
  }
  const access = (a: Account) => d.tokens.signAccess({ sub: String(a.id), name: a.displayName, role: a.role, verified: !!a.emailVerifiedAt });

  /** The sign-in this browser is using, from its cookie. */
  async function familyOf(accountId: number, refreshToken: string | undefined) {
    if (!refreshToken) return null;
    const row = await d.db.query.refreshTokens.findFirst({ where: and(eq(refreshTokens.tokenHash, sha256(refreshToken)), eq(refreshTokens.accountId, accountId), isNull(refreshTokens.revokedAt)) });
    return row?.familyId ?? null;
  }

  async function sessions(accountId: number, current: string | null) {
    const rows = await d.db.select().from(refreshTokens).where(eq(refreshTokens.accountId, accountId)).orderBy(asc(refreshTokens.createdAt));
    const now = new Date();
    const since = new Map<string, Date>();
    for (const r of rows) if (!since.has(r.familyId)) since.set(r.familyId, r.createdAt);
    return rows.filter((r) => !r.revokedAt && r.expiresAt > now)
      .map((r) => ({ id: r.familyId, device: deviceName(r.userAgent), ip: r.ip, since: since.get(r.familyId)!, lastUsed: r.createdAt, current: r.familyId === current }))
      .sort((x, y) => Number(y.current) - Number(x.current) || y.lastUsed.getTime() - x.lastUsed.getTime());
  }

  return {
    async overview(accountId: number, refreshToken: string | undefined) {
      const a = await find(accountId);
      const [c] = await d.db.select().from(characters).where(eq(characters.accountId, a.id)).limit(1);
      const skills = c ? (await d.db.select({ skill: characterSkills.skill, xp: characterSkills.xp }).from(characterSkills).where(eq(characterSkills.characterId, c.id))).map((s) => ({ skill: s.skill, level: levelForXp(s.xp) })) : [];
      return {
        email: a.email, name: a.displayName, role: a.role, joined: a.createdAt,
        character: c ? { name: c.name, mode: c.mode, created: c.createdAt, lastSaved: c.updatedAt, totalLevel: skills.reduce((t, s) => t + s.level, 0), best: skills.sort((x, y) => y.level - x.level || x.skill.localeCompare(y.skill)).slice(0, 6) } : null,
        sessions: await sessions(a.id, await familyOf(a.id, refreshToken)),
      };
    },

    /** Sends a link to the new address and a warning to the old one. Nothing changes until the link is used. */
    async requestEmail(accountId: number, password: string, email: string, meta: Meta) {
      let a = await proven(accountId, password, meta);
      if (email === a.email.toLowerCase()) throw new AuthError(400, 'same_email', 'That is already your email address.');
      mayMail(a.id);
      a = await turnOver(a.id);
      const [owner] = await d.db.select({ id: accounts.id }).from(accounts).where(sql`lower(${accounts.email}) = lower(${email})`).limit(1);
      // An address that already has an account is not said out loud: its owner is told, and the page says the same.
      const sent = owner
        ? await notice(a.id, email, 'Your Wyrdmere account', 'Someone tried to move another Wyrdmere account to this email address, which already has one. Nothing has changed, and you need do nothing.')
        : await notice(a.id, email, 'Confirm your new Wyrdmere email', `Someone, we hope you, asked to use this address for the Wyrdmere account "${a.displayName}".\n\nConfirm it here:\n${d.publicOrigin}/account#email=${await sign(a, 'email', { email })}\n\nThe link lasts 24 hours. If it was not you, ignore this.`);
      if (!sent) throw new AuthError(502, 'mail_failed', 'We could not send the confirmation email. Try again in a few minutes.');
      await notice(a.id, a.email, 'Your Wyrdmere email is being changed', `Someone who knows your password asked to move the Wyrdmere account "${a.displayName}" to another email address.\n\nIf that was you, open the link we sent to the new address.\n\nIf it was NOT you, reset your password now, which cancels the change and signs everyone out:\n${d.publicOrigin}/account#forgot\n\nThen write to support@wyrdmere.co.uk.`);
      await audit(d.db, 'account.email_change_asked', { actor: a.id, data: { ip: meta.ip } });
    },

    async confirmEmail(token: string) {
      const { a, payload } = await open(token, 'email');
      const email = String(payload.email);
      const taken = () => new AuthError(409, 'email_taken', 'That address cannot be used. Ask for the change again with another one.');
      try {
        await d.db.transaction(async (tx) => {
          await tx.update(accounts).set({ email, emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(accounts.id, a.id));
          await spendEmailLinks(tx, a.id);
          await audit(tx, 'account.email_changed', { actor: a.id, target: String(a.id) });
        });
      } catch (err) {
        const e = err as { code?: string; cause?: { code?: string } };
        if ((e.code ?? e.cause?.code) === '23505') throw taken();
        throw err;
      }
      await notice(a.id, a.email, 'Your Wyrdmere email has changed', `The Wyrdmere account "${a.displayName}" now uses another email address, and this one no longer signs in to it.\n\nIf that was not you, write to support@wyrdmere.co.uk at once.`);
    },

    /** A new password signs every other device out; this one carries on with a fresh sign-in. */
    async changePassword(accountId: number, current: string, next: string, meta: Meta) {
      const a = await proven(accountId, current, meta);
      const passwordHash = await hashPassword(next);
      const session = await d.db.transaction(async (tx) => {
        await tx.update(accounts).set({ passwordHash, updatedAt: new Date() }).where(eq(accounts.id, a.id));
        await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.accountId, a.id), isNull(refreshTokens.revokedAt)));
        await spendEmailLinks(tx, a.id);
        await audit(tx, 'account.password_changed', { actor: a.id, target: String(a.id) });
        return issue(tx, a, randomUUID(), meta);
      });
      await d.eject(a.id);
      await notice(a.id, a.email, 'Your Wyrdmere password was changed', `The password for the Wyrdmere account "${a.displayName}" was just changed, and other devices were signed out.\n\nIf that was not you, reset it now:\n${d.publicOrigin}/account#forgot`);
      return { ...session, accessToken: await access(a) };
    },

    /** Signs out one other device, every other device, or all of them including this one. */
    async endSessions(accountId: number, which: { id: string } | { all: 'others' | 'everywhere' }, refreshToken: string | undefined) {
      const a = await find(accountId);
      const current = await familyOf(a.id, refreshToken);
      const mine = eq(refreshTokens.accountId, a.id);
      const rows = 'id' in which ? and(mine, eq(refreshTokens.familyId, which.id)) : which.all === 'everywhere' ? mine : and(mine, current ? sql`${refreshTokens.familyId} <> ${current}` : sql`true`);
      await d.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(rows, isNull(refreshTokens.revokedAt), gt(refreshTokens.expiresAt, new Date())));
      // passes already handed out stop working at once, and whoever is playing has to show a live sign-in again
      await audit(d.db, 'account.sessions_ended', { actor: a.id, target: String(a.id) });
      await d.eject(a.id);
      const here = current && !('id' in which && which.id === current) && !('all' in which && which.all === 'everywhere');
      return { accessToken: here ? await access(a) : null };
    },

    async download(accountId: number, password: string, meta: Meta) {
      const a = await proven(accountId, password, meta);
      await audit(d.db, 'account.exported', { actor: a.id, data: { ip: meta.ip } });
      return exportAccount(d.db, a.email, { forPlayer: true });
    },

    async requestDelete(accountId: number, password: string, meta: Meta) {
      let a = await proven(accountId, password, meta);
      if (a.role !== 'player') throw new AuthError(403, 'staff', 'A staff account cannot be deleted from here.');
      if (a.bannedUntil && a.bannedUntil > new Date()) throw new AuthError(403, 'banned', 'This account is banned. Write to support@wyrdmere.co.uk to have it deleted.');
      mayMail(a.id);
      a = await turnOver(a.id);
      const sent = await notice(a.id, a.email, 'Delete your Wyrdmere account?', `You asked to delete the Wyrdmere account "${a.displayName}": its character, everything it owns and your email address. This cannot be undone.\n\nTo go ahead, open this and press the button:\n${d.publicOrigin}/account#delete=${await sign(a, 'delete')}\n\nThe link lasts one hour. If it was not you, do nothing with it and change your password at ${d.publicOrigin}/account.`);
      if (!sent) throw new AuthError(502, 'mail_failed', 'We could not send the email. Try again in a few minutes.');
    },

    async confirmDelete(token: string) {
      const { a } = await open(token, 'delete');
      if (a.role !== 'player' || (a.bannedUntil && a.bannedUntil > new Date())) throw new AuthError(403, 'refused', 'This account cannot be deleted from here. Write to support@wyrdmere.co.uk.');
      await d.beforeDelete?.(a.id);
      // first nothing may sign back in, then the character is saved and out of the world, then it all goes
      await d.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.accountId, a.id), isNull(refreshTokens.revokedAt)));
      await audit(d.db, 'account.sessions_ended', { target: String(a.id) });
      await d.eject(a.id);
      await deleteAccount(d.db, a.email);
      await notice(a.id, a.email, 'Your Wyrdmere account is deleted', `The Wyrdmere account "${a.displayName}" and its character have been deleted. Backup copies are gone within 30 days.`);
    },
  };
}
export type AccountService = ReturnType<typeof createAccountService>;
