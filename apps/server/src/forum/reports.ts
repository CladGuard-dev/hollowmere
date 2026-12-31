import { and, asc, desc, eq, isNotNull, isNull, lt, ne, sql, type SQL } from 'drizzle-orm';
import { REPORT_NOTE_MAX, REPORT_REASONS, REPORT_TEXT_MAX, REPORT_TEXT_MIN } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { accounts, characters, forumPosts, reports } from '../db/schema.js';
import type { AccessCheck } from '../auth/access.js';
import type { Role } from '../auth/tokens.js';
import { audit } from '../lib/audit.js';
import { createChatLog, type ChatLine, type ChatLog } from './chat-log.js';

export const REPORT_COOLDOWN_MS = 30_000;

export type ReportTarget = { name: string } | { accountId: number } | { postId: number };
export interface ReportInput {
  reporterId: number;
  target: ReportTarget;
  /** One of the one-tap reasons… */
  category?: unknown;
  /** …or a typed reason (/report, and the forum's older form). */
  text?: unknown;
  note?: unknown;
}
export type ReportResult =
  | { ok: true; name: string }
  | { ok: false; status: 400 | 401 | 403 | 404 | 409 | 429; message: string };

/** Player reports: forum posts and players, filed from a button or `/report`, read by staff. */
export interface ReportsService {
  findPlayer(name: string): Promise<{ accountId: number; name: string } | null>;
  submit(input: ReportInput): Promise<ReportResult>;
}

/** What a player typed, without control characters or runs of blank space. */
const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim() : '');
const fail = (status: 400 | 401 | 403 | 404 | 409 | 429, message: string) => ({ ok: false as const, status, message });
const RANK: Record<Role, number> = { player: 0, moderator: 1, admin: 2 };
const PAGE = 30;

export function createReportsService(db: Db, access: AccessCheck, chatLog: ChatLog = createChatLog(), filed: () => void = () => {}, privately: (from: number, to: number) => ChatLine[] = () => []) {
  const lastSent = new Map<number, number>();

  const findPlayer = async (name: string) => {
    // A character whose account was never confirmed has never played, and is nobody to report.
    const [c] = await db.select({ accountId: characters.accountId, name: characters.name }).from(characters).innerJoin(accounts, eq(accounts.id, characters.accountId)).where(and(sql`lower(${characters.name}) = lower(${name})`, isNotNull(accounts.emailVerifiedAt))).limit(1);
    return c ?? null;
  };
  const playerById = async (accountId: number) => {
    const [c] = await db.select({ accountId: characters.accountId, name: characters.name }).from(characters).where(eq(characters.accountId, accountId)).limit(1);
    return c ?? null;
  };
  const isId = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 2_147_483_647;

  /**
   * The one way a report is made, whichever button or command asked for it: the same checks, limits,
   * cooldown and duplicate rule, and the evidence taken from the server's own record.
   */
  async function submit(input: ReportInput): Promise<ReportResult> {
    const { reporterId, target } = input;
    const who = await access(reporterId);
    if (!who) return fail(401, 'Log in to send a report.');
    if (who.banned) return fail(403, 'This account is banned.');

    const category = REPORT_REASONS.find((r) => r.id === input.category);
    if (input.category !== undefined && !category) return fail(400, 'Choose a reason.');
    const typed = clean(input.text);
    if (!category && (typed.length < REPORT_TEXT_MIN || typed.length > REPORT_TEXT_MAX)) return fail(400, `Say what is wrong in ${REPORT_TEXT_MIN} to ${REPORT_TEXT_MAX} characters.`);
    if (input.note !== undefined && typeof input.note !== 'string') return fail(400, 'That note could not be read.');
    const note = clean(input.note);
    if (note.length > REPORT_NOTE_MAX) return fail(400, `Keep the note to ${REPORT_NOTE_MAX} characters.`);

    let against: { accountId: number; name: string };
    let post: typeof forumPosts.$inferSelect | undefined;
    if ('postId' in target) {
      if (isId(target.postId)) [post] = await db.select().from(forumPosts).where(eq(forumPosts.id, target.postId)).limit(1);
      if (!post) return fail(404, 'No such post.');
      against = { accountId: post.authorId, name: post.authorName };
    } else {
      const found = 'name' in target ? await findPlayer(clean(target.name).slice(0, 80)) : isId(target.accountId) ? await playerById(target.accountId) : null;
      if (!found) return fail(404, 'name' in target ? `There is nobody called ${clean(target.name).slice(0, 40)}.` : 'That player could not be found.');
      against = found;
    }
    if (against.accountId === reporterId) return fail(400, 'You cannot report yourself.');

    // One open report per reporter and thing reported (a player, or one post). The lock makes two
    // requests arriving together take turns, so both cannot find nothing open.
    const result = await db.transaction(async (tx): Promise<ReportResult> => {
      await tx.execute(sql`select pg_advisory_xact_lock(${reporterId}::int, ${against.accountId}::int)`);
      const same = post
        ? and(eq(reports.kind, 'post'), eq(reports.postId, post.id))
        : and(eq(reports.kind, 'player'), eq(reports.targetId, against.accountId));
      const [open] = await tx.select({ id: reports.id }).from(reports).where(and(eq(reports.reporterId, reporterId), isNull(reports.handledAt), same)).limit(1);
      if (open) return fail(409, post ? 'You have already reported that post. Staff will look at it.' : `You have already reported ${against.name}. Staff will look at it.`);
      const now = Date.now();
      if (now - (lastSent.get(reporterId) ?? 0) < REPORT_COOLDOWN_MS) return fail(429, 'You have only just sent a report. Wait a moment before another.');
      // Taken before the insert, so two different reports sent together cannot both slip through.
      const before = lastSent.get(reporterId);
      lastSent.set(reporterId, now);
      if (lastSent.size > 5_000) for (const [id, at] of lastSent) if (now - at >= REPORT_COOLDOWN_MS) lastSent.delete(id);
      try {
        // public lines, and any Missives they sent the reporter: nobody else's are ever read
        const said = [...chatLog.recent(against.accountId), ...privately(against.accountId, reporterId)].sort((a, b) => a.at - b.at);
        await tx.insert(reports).values({
          kind: post ? 'post' : 'player', reporterId, targetId: against.accountId, targetName: against.name,
          reason: category ? category.label : typed, category: category?.id ?? null, note: note || null,
          evidence: said.length ? said : null,
          ...(post ? { postId: post.id, threadId: post.threadId, excerpt: post.body } : {}),
        });
      } catch (err) {
        if (before === undefined) lastSent.delete(reporterId);
        else lastSent.set(reporterId, before);
        throw err;
      }
      return { ok: true, name: against.name };
    });
    if (result.ok) filed();
    return result;
  }

  /** Staff do not see reports about themselves, except admins, who see everything. */
  const visible = (viewer: { id: number; role: Role }) => (viewer.role === 'admin' ? undefined : ne(reports.targetId, viewer.id));

  return {
    findPlayer,
    submit,
    /**
     * Open reports first, the most urgent of them first and newest first within each rank; then the
     * handled ones, newest first. A report not yet sorted stands with the "soon" ones. `cursor` is the
     * `next` of the page before: "o<rank>.<id>" carries on down the open ones, "h<id>" down the handled.
     */
    async list(viewer: { id: number; role: Role }, cursor?: string, limit = PAGE) {
      const m = /^(?:o([012])\.|(h))(\d{1,10})$/.exec(cursor ?? '');
      const from = m ? Math.min(Number(m[3]), 2_147_483_647) : undefined;
      const rank = sql<number>`(case ${reports.urgency} when 'urgent' then 0 when 'low' then 2 else 1 end)`;
      const half = async (handled: boolean, n: number, after?: SQL) => db.select({
        report: reports, rank, reporterName: characters.name, targetRole: accounts.role, bannedUntil: accounts.bannedUntil, postStill: forumPosts.id,
      }).from(reports)
        .innerJoin(accounts, eq(accounts.id, reports.targetId))
        .leftJoin(characters, eq(characters.accountId, reports.reporterId))
        .leftJoin(forumPosts, eq(forumPosts.id, reports.postId))
        .where(and(handled ? isNotNull(reports.handledAt) : isNull(reports.handledAt), after, visible(viewer)))
        .orderBy(...(handled ? [desc(reports.id)] : [asc(rank), desc(reports.id)])).limit(n);
      const rows = m?.[2] ? [] : await half(false, limit + 1, m ? sql`(${rank} > ${Number(m[1])} or (${rank} = ${Number(m[1])} and ${reports.id} < ${from}))` : undefined);
      if (rows.length <= limit) rows.push(...await half(true, limit + 1 - rows.length, m?.[2] ? lt(reports.id, from!) : undefined));
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const more = rows.length > limit;
      // If the page ends exactly where the open ones do, the next one starts at the top of the handled ones.
      const next = !more || !last ? null : !last.report.handledAt && rows[limit]!.report.handledAt ? 'h2147483647' : last.report.handledAt ? `h${last.report.id}` : `o${last.rank}.${last.report.id}`;
      return {
        reports: page.map(({ report, reporterName, targetRole, bannedUntil, postStill }) => ({
          ...report,
          reporterName: reporterName ?? 'Unknown',
          banned: !!bannedUntil && bannedUntil > new Date(),
          /** Whether this viewer outranks the target, which kicking and banning need. */
          outranked: report.targetId !== viewer.id && RANK[targetRole] < RANK[viewer.role],
          postExists: postStill !== null,
        })),
        more,
        next,
      };
    },
    async openCount(viewer: { id: number; role: Role }) {
      const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(reports).where(and(isNull(reports.handledAt), visible(viewer)));
      return r?.n ?? 0;
    },
    /** Marks one report dealt with, once, saying who did it and when, and writes it to the audit log. */
    async handle(viewer: { id: number; role: Role }, id: number): Promise<ReportResult> {
      const me = await playerById(viewer.id);
      const [a] = me ? [] : await db.select({ name: accounts.displayName }).from(accounts).where(eq(accounts.id, viewer.id)).limit(1);
      const by = me?.name ?? a?.name ?? 'Staff';
      return db.transaction(async (tx): Promise<ReportResult> => {
        const [done] = await tx.update(reports).set({ handledAt: new Date(), handledBy: viewer.id, handledByName: by })
          .where(and(eq(reports.id, id), isNull(reports.handledAt), visible(viewer))).returning();
        if (!done) {
          const [there] = await tx.select({ by: reports.handledByName }).from(reports).where(and(eq(reports.id, id), visible(viewer))).limit(1);
          return there ? fail(409, `Already marked handled by ${there.by ?? 'another member of staff'}.`) : fail(404, 'No such report.');
        }
        await audit(tx, 'admin.report.handle', { actor: viewer.id, target: String(id), data: { targetId: done.targetId, reason: done.reason } });
        return { ok: true, name: done.targetName };
      });
    },
  };
}
export type Reports = ReturnType<typeof createReportsService>;

/** In-memory stand-in (tests and any embedder without a database). Nobody can be found in it. */
export function createMemoryReports(): ReportsService {
  return { async findPlayer() { return null; }, async submit() { return fail(404, 'There is nobody to report.'); } };
}
