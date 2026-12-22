import { and, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { levelForXp } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { characters, characterSkills, forumPosts, forumThreads } from '../db/schema.js';
import type { TokenService, AccessClaims } from '../auth/tokens.js';
import type { AccessCheck } from '../auth/access.js';
import type { createReportsService } from './reports.js';

/** The forum boards. Announcements are read-only for players: staff start threads there. */
export const BOARDS: readonly { id: string; name: string; desc: string; staffPost?: boolean }[] = [
  { id: 'announcements', name: 'Announcements', desc: 'News and patch notes from the Hollowmere team.', staffPost: true },
  { id: 'general', name: 'General', desc: 'Talk about anything in Hollowmere.' },
  { id: 'help', name: 'Help & Guides', desc: 'Stuck? Ask here — or share what you have learned.' },
  { id: 'bugs', name: 'Bugs & Suggestions', desc: 'Report problems and pitch ideas.' },
];

const boardOf = (id: string) => BOARDS.find((b) => b.id === id);
const POST_COOLDOWN_MS = 5_000;

export function registerForumRoutes(app: FastifyInstance, db: Db, tokens: TokenService, skills: readonly { id: string; name: string }[], access: AccessCheck, reports: ReturnType<typeof createReportsService>) {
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
  const cooldown = (claims: AccessClaims, kind: 'thread' | 'post' | 'report') => {
    const key = `${claims.sub}:${kind}`;
    const now = Date.now();
    if (now - (lastPost.get(key) ?? 0) < POST_COOLDOWN_MS) return true;
    lastPost.set(key, now);
    return false;
  };

  /** Public highscores: top 5 per skill by level (then xp), plus overall. Cached for a minute. */
  let hsCache: { at: number; body: unknown } | null = null;
  app.get('/highscores', async (_req, reply) => {
    if (hsCache && Date.now() - hsCache.at < 60_000) return reply.send(hsCache.body);
    const rows = await db
      .select({ name: characters.name, skill: characterSkills.skill, xp: characterSkills.xp })
      .from(characterSkills)
      .innerJoin(characters, eq(characters.id, characterSkills.characterId));
    const bySkill = new Map<string, { name: string; xp: number }[]>();
    const totals = new Map<string, { xp: number; total: number }>();
    for (const r of rows) {
      (bySkill.get(r.skill) ?? bySkill.set(r.skill, []).get(r.skill)!).push({ name: r.name, xp: r.xp });
      const t = totals.get(r.name) ?? { xp: 0, total: 0 };
      t.xp += r.xp;
      t.total += levelForXp(r.xp);
      totals.set(r.name, t);
    }
    const top = (list: { name: string; xp: number }[]) =>
      list.sort((a, b) => b.xp - a.xp).slice(0, 5).map((r) => ({ name: r.name, level: levelForXp(r.xp), xp: r.xp }));
    const body = {
      overall: [...totals.entries()].sort((a, b) => b[1].total - a[1].total || b[1].xp - a[1].xp).slice(0, 5).map(([name, t]) => ({ name, level: t.total, xp: t.xp })),
      skills: skills.map((s) => ({ id: s.id, name: s.name, top: top(bySkill.get(s.id) ?? []) })),
    };
    hsCache = { at: Date.now(), body };
    return reply.send(body);
  });

  app.get('/forum/boards', async (_req, reply) => {
    const counts = await db.select({ board: forumThreads.board, n: sql<number>`count(*)::int` }).from(forumThreads).groupBy(forumThreads.board);
    const out = [];
    for (const b of BOARDS) {
      const latest = await db.select({ id: forumThreads.id, title: forumThreads.title, authorName: forumThreads.authorName, createdAt: forumThreads.createdAt })
        .from(forumThreads).where(eq(forumThreads.board, b.id)).orderBy(desc(forumThreads.id)).limit(1);
      out.push({ ...b, threads: counts.find((c) => c.board === b.id)?.n ?? 0, latest: latest[0] ?? null });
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
    return reply.send({
      threads: threads.map((t) => ({ id: t.id, title: t.title, author: t.authorName, at: t.createdAt, posts: byId.get(t.id)?.n ?? 0, lastAt: byId.get(t.id)?.last ?? t.createdAt })),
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
    return reply.send({
      thread: { id: thread.id, board: thread.board, title: thread.title, author: thread.authorName, at: thread.createdAt },
      posts: posts.map((p) => ({ id: p.id, author: p.authorName, body: p.body, at: p.createdAt })),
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
    if (board.staffPost && claims.role === 'player') return fail(reply, 403, 'Only the Hollowmere team can post announcements.');
    const title = String(body.title ?? '').trim();
    const text = String(body.body ?? '').trim();
    if (title.length < 3 || title.length > 80) return fail(reply, 400, 'Give the thread a title of 3 to 80 characters.');
    if (text.length < 1 || text.length > 2000) return fail(reply, 400, 'Posts can be up to 2,000 characters.');
    if (cooldown(claims, 'thread')) return fail(reply, 429, 'One post at a time — wait a few seconds.');
    const accountId = Number(claims.sub);
    const thread = (await db.insert(forumThreads).values({ board: board.id, authorId: accountId, authorName: claims.name, title }).returning())[0]!;
    await db.insert(forumPosts).values({ threadId: thread.id, authorId: accountId, authorName: claims.name, body: text });
    return reply.send({ id: thread.id });
  });

  app.post('/forum/threads/:id/posts', async (req, reply) => {
    const claims = await who(req);
    if (!claims) return fail(reply, 401, 'Log in to post.');
    if (!claims.verified) return fail(reply, 403, 'Verify your email before posting.');
    if (claims.banned) return fail(reply, 403, 'This account is banned.');
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1) return fail(reply, 400, 'No such thread.');
    const [thread] = await db.select({ id: forumThreads.id }).from(forumThreads).where(eq(forumThreads.id, id)).limit(1);
    if (!thread) return fail(reply, 404, 'No such thread.');
    const text = String(((req.body ?? {}) as { body?: string }).body ?? '').trim();
    if (text.length < 1 || text.length > 2000) return fail(reply, 400, 'Posts can be up to 2,000 characters.');
    if (cooldown(claims, 'post')) return fail(reply, 429, 'One post at a time — wait a few seconds.');
    const accountId = Number(claims.sub);
    const post = (await db.insert(forumPosts).values({ threadId: id, authorId: accountId, authorName: claims.name, body: text }).returning())[0]!;
    return reply.send({ id: post.id });
  });

  app.post('/forum/posts/:id/report', async (req, reply) => {
    const claims = await who(req);
    if (!claims) return fail(reply, 401, 'Log in to report a post.');
    if (!claims.verified) return fail(reply, 403, 'Verify your email first.');
    if (claims.banned) return fail(reply, 403, 'This account is banned.');
    const id = num((req.params as { id: string }).id, 0);
    const reason = String(((req.body ?? {}) as { reason?: string }).reason ?? '').trim();
    if (reason.length < 3 || reason.length > 200) return fail(reply, 400, 'Say what is wrong in 3 to 200 characters.');
    const [post] = await db.select().from(forumPosts).where(eq(forumPosts.id, id)).limit(1);
    if (!post) return fail(reply, 404, 'No such post.');
    const reporterId = Number(claims.sub);
    if (await reports.hasPost(reporterId, id)) return reply.send({ ok: true });
    if (cooldown(claims, 'report')) return fail(reply, 429, 'One report at a time — wait a few seconds.');
    await reports.add({ kind: 'post', reporterId, targetId: post.authorId, targetName: post.authorName, reason, postId: post.id, threadId: post.threadId, excerpt: post.body });
    return reply.send({ ok: true });
  });
}
