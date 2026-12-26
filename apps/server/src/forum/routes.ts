import { and, desc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Db } from '../db/client.js';
import { imitatesStaff } from '@hollowmere/shared';
import { accounts, characters, forumPosts, forumThreads } from '../db/schema.js';
import type { TokenService, AccessClaims } from '../auth/tokens.js';
import type { AccessCheck } from '../auth/access.js';
import type { ReportsService } from './reports.js';
import { maskLanguage } from '../lib/language.js';

/** The forum boards. Announcements are read-only for players: staff start threads there. */
export const BOARDS: readonly { id: string; name: string; desc: string; staffPost?: boolean }[] = [
  { id: 'announcements', name: 'Announcements', desc: 'News and patch notes from the Wyrdmere team.', staffPost: true },
  { id: 'general', name: 'General', desc: 'Talk about anything in Wyrdmere.' },
  { id: 'help', name: 'Help & Guides', desc: 'Stuck? Ask here — or share what you have learned.' },
  { id: 'bugs', name: 'Bugs & Suggestions', desc: 'Report problems and pitch ideas.' },
];

const boardOf = (id: string) => BOARDS.find((b) => b.id === id);
const POST_COOLDOWN_MS = 5_000;
/** Threads and replies one player may post in an hour. Staff are not counted. */
const POSTS_PER_HOUR = 30;

export function registerForumRoutes(app: FastifyInstance, db: Db, tokens: TokenService, access: AccessCheck, reports: ReportsService, refusal: (accountId: number, text: string) => string | null = () => null) {
  const lastPost = new Map<string, number>();

  /** The signed-in poster, with their role and ban read from the database rather than the token. */
  const who = async (req: FastifyRequest): Promise<(AccessClaims & { banned: boolean }) | null> => {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return null;
    const claims = await tokens.verifyAccess(h.slice(7));
    const now = claims && (await access(Number(claims.sub)));
    return claims && now ? { ...claims, role: now.role, banned: now.banned } : null;
  };
  /** A query number within int4, or the fallback. */
  const num = (v: unknown, fallback: number, max = 2_147_483_647) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
  };
  const fail = (reply: { status: (n: number) => { send: (b: unknown) => unknown } }, status: number, message: string) =>
    reply.status(status).send({ error: 'forum', message });
  const overCap = async (claims: AccessClaims) => {
    if (claims.role !== 'player') return false;
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(forumPosts).where(and(eq(forumPosts.authorId, Number(claims.sub)), gt(forumPosts.createdAt, new Date(Date.now() - 3_600_000))));
    return r!.n >= POSTS_PER_HOUR;
  };
  const cooldown = (claims: AccessClaims, kind: 'thread' | 'post') => {
    const key = `${claims.sub}:${kind}`;
    const now = Date.now();
    if (now - (lastPost.get(key) ?? 0) < POST_COOLDOWN_MS) return true;
    lastPost.set(key, now);
    return false;
  };

  /** Which of these authors are staff now, so that their names carry the badge. */
  const staffOf = async (ids: (number | null)[]) => {
    const wanted = [...new Set(ids.filter((n): n is number => n !== null))];
    const rows = wanted.length ? await db.select({ id: accounts.id, role: accounts.role }).from(accounts).where(and(inArray(accounts.id, wanted), ne(accounts.role, 'player'))) : [];
    return new Map(rows.map((r) => [r.id, r.role]));
  };

  app.get('/forum/boards', async (_req, reply) => {
    const counts = await db.select({ board: forumThreads.board, n: sql<number>`count(*)::int` }).from(forumThreads).groupBy(forumThreads.board);
    const out = [];
    for (const b of BOARDS) {
      const latest = await db.select({ id: forumThreads.id, title: forumThreads.title, authorId: forumThreads.authorId, authorName: forumThreads.authorName, createdAt: forumThreads.createdAt })
        .from(forumThreads).where(eq(forumThreads.board, b.id)).orderBy(desc(forumThreads.id)).limit(1);
      const one = latest[0], by = one ? await staffOf([one.authorId]) : null;
      out.push({ ...b, threads: counts.find((c) => c.board === b.id)?.n ?? 0, latest: one ? { id: one.id, title: one.title, authorName: one.authorName, createdAt: one.createdAt, staff: by!.get(one.authorId!) } : null });
    }
    return reply.send({ boards: out });
  });

  app.get('/forum/threads', async (req, reply) => {
    const board = (req.query as { board?: string }).board ?? '';
    if (!boardOf(board)) return fail(reply, 400, 'No such board.');
    const query = req.query as { before?: string; limit?: string };
    const before = num(query.before, 0);
    const limit = num(query.limit, 20, 50);
    const rows = await db.select().from(forumThreads).where(and(eq(forumThreads.board, board), before ? lt(forumThreads.id, before) : undefined)).orderBy(desc(forumThreads.id)).limit(limit + 1);
    const threads = rows.slice(0, limit);
    const more = rows.length > limit;
    if (!threads.length) return reply.send({ threads: [], more });
    const ids = threads.map((t) => t.id);
    const counts = await db.select({ threadId: forumPosts.threadId, n: sql<number>`count(*)::int`, last: sql<string>`max(${forumPosts.createdAt})` })
      .from(forumPosts).where(inArray(forumPosts.threadId, ids)).groupBy(forumPosts.threadId);
    const byId = new Map(counts.map((c) => [c.threadId, c]));
    const staff = await staffOf(threads.map((t) => t.authorId));
    return reply.send({
      threads: threads.map((t) => ({ id: t.id, title: t.title, author: t.authorName, staff: staff.get(t.authorId!), at: t.createdAt, posts: byId.get(t.id)?.n ?? 0, lastAt: byId.get(t.id)?.last ?? t.createdAt })),
      more,
    });
  });

  app.get('/forum/threads/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1) return fail(reply, 400, 'No such thread.');
    const [thread] = await db.select().from(forumThreads).where(eq(forumThreads.id, id)).limit(1);
    if (!thread) return fail(reply, 404, 'No such thread.');
    const query = req.query as { after?: string; limit?: string };
    const after = num(query.after, 0);
    const limit = num(query.limit, 50, 200);
    const rows = await db.select().from(forumPosts).where(and(eq(forumPosts.threadId, id), gt(forumPosts.id, after))).orderBy(forumPosts.id).limit(limit + 1);
    const posts = rows.slice(0, limit);
    const staff = await staffOf([thread.authorId, ...posts.map((p) => p.authorId)]);
    return reply.send({
      thread: { id: thread.id, board: thread.board, title: thread.title, author: thread.authorName, staff: staff.get(thread.authorId!), at: thread.createdAt },
      posts: posts.map((p) => ({ id: p.id, author: p.authorName, staff: staff.get(p.authorId!), body: p.body, at: p.createdAt })),
      more: rows.length > limit,
    });
  });

  app.post('/forum/threads', async (req, reply) => {
    const claims = await who(req);
    if (!claims) return fail(reply, 401, 'Log in to post.');
    if (!claims.verified) return fail(reply, 403, 'Verify your email before posting.');
    if (claims.banned) return fail(reply, 403, 'This account is banned.');
    const body = (req.body ?? {}) as { board?: string; title?: string; body?: string };
    const board = boardOf(String(body.board ?? ''));
    if (!board) return fail(reply, 400, 'No such board.');
    if (board.staffPost && claims.role === 'player') return fail(reply, 403, 'Only the Wyrdmere team can post announcements.');
    const title = String(body.title ?? '').trim();
    const text = String(body.body ?? '').trim();
    if (title.length < 3 || title.length > 80) return fail(reply, 400, 'Give the thread a title of 3 to 80 characters.');
    if (text.length < 1 || text.length > 2000) return fail(reply, 400, 'Posts can be up to 2,000 characters.');
    const no = refusal(Number(claims.sub), `${title} ${text}`) ?? (claims.role === 'player' && imitatesStaff(title) ? 'That title looks like a message from staff. Please word it another way.' : null);
    if (no) return fail(reply, 403, no);
    if (await overCap(claims)) return fail(reply, 429, 'That is enough posts for one hour. Try again later.');
    if (cooldown(claims, 'thread')) return fail(reply, 429, 'One post at a time — wait a few seconds.');
    const accountId = Number(claims.sub);
    const thread = (await db.insert(forumThreads).values({ board: board.id, authorId: accountId, authorName: claims.name, title: maskLanguage(title) }).returning())[0]!;
    await db.insert(forumPosts).values({ threadId: thread.id, authorId: accountId, authorName: claims.name, body: maskLanguage(text) });
    return reply.send({ id: thread.id });
  });

  app.post('/forum/threads/:id/posts', async (req, reply) => {
    const claims = await who(req);
    if (!claims) return fail(reply, 401, 'Log in to post.');
    if (!claims.verified) return fail(reply, 403, 'Verify your email before posting.');
    if (claims.banned) return fail(reply, 403, 'This account is banned.');
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1) return fail(reply, 400, 'No such thread.');
    const [thread] = await db.select({ id: forumThreads.id, locked: forumThreads.locked }).from(forumThreads).where(eq(forumThreads.id, id)).limit(1);
    if (!thread) return fail(reply, 404, 'No such thread.');
    if (thread.locked && claims.role === 'player') return fail(reply, 403, 'This thread is locked.');
    const text = String(((req.body ?? {}) as { body?: string }).body ?? '').trim();
    if (text.length < 1 || text.length > 2000) return fail(reply, 400, 'Posts can be up to 2,000 characters.');
    const no = refusal(Number(claims.sub), text);
    if (no) return fail(reply, 403, no);
    if (await overCap(claims)) return fail(reply, 429, 'That is enough posts for one hour. Try again later.');
    if (cooldown(claims, 'post')) return fail(reply, 429, 'One post at a time — wait a few seconds.');
    const accountId = Number(claims.sub);
    const post = (await db.insert(forumPosts).values({ threadId: id, authorId: accountId, authorName: claims.name, body: maskLanguage(text) }).returning())[0]!;
    return reply.send({ id: post.id });
  });

  app.post('/forum/posts/:id/report', async (req, reply) => {
    const claims = await who(req);
    if (!claims) return fail(reply, 401, 'Log in to report a post.');
    if (!claims.verified) return fail(reply, 403, 'Verify your email first.');
    const b = (req.body ?? {}) as { category?: unknown; reason?: unknown; note?: unknown };
    const r = await reports.submit({ reporterId: Number(claims.sub), target: { postId: num((req.params as { id: string }).id, 0) }, category: b.category, text: b.reason, note: b.note });
    return r.ok ? reply.send({ ok: true }) : fail(reply, r.status, r.message);
  });
}
