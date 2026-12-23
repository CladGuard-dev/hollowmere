import { sql, type SQL } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AccountMode, levelForXp, MAX_LEVEL, xpForLevel } from '@hollowmere/shared';
import type { Db } from '../db/client.js';
import { createCache } from './cache.js';

/*
 * The public highscores. Ranking happens in Postgres. Nobody banned is listed, nor any staff account. An adventurer is ranked
 * once they have earned experience: in a skill, more than they began with there; overall, anywhere.
 * Level is a step function of experience, so a skill is ranked by experience alone; overall goes by
 * total level and then total experience. Equal scores share a rank.
 */
const START: Record<string, number> = { hitpoints: xpForLevel(10) };
const START_TOTAL = xpForLevel(10);
/** `width_bucket` over the XP table is exactly levelForXp, done by the database. */
const THRESHOLDS = sql.raw(`'{${Array.from({ length: MAX_LEVEL }, (_, i) => xpForLevel(i + 1)).join(',')}}'::bigint[]`);
const COMBAT = ['attack', 'strength', 'defence', 'hitpoints'] as const;
/** The same formula the game shows. */
const combatOf = (xp: (skill: string) => number) => Math.max(3, Math.floor((COMBAT.reduce((n, k) => n + levelForXp(xp(k)), 0) / 4) * 1.15));

interface Row { id: number; name: string; mode: string; level: number; xp: number }
export interface ScoreRow { rank: number; name: string; mode: string; combat: number; level: number; xp: number }

export function registerScoreRoutes(app: FastifyInstance, db: Db, skills: readonly { id: string; name: string }[]) {
  const ids = skills.map((s) => s.id);
  const cached = createCache(30_000);
  const run = async <T>(q: SQL) => (await db.execute(q)) as unknown as T[];

  /** Characters who may be listed, filtered by way of playing. */
  const listed = (mode: string) => sql`characters c JOIN accounts a ON a.id = c.account_id AND a.role = 'player'
    AND (a.banned_until IS NULL OR a.banned_until <= now())${mode === 'all' ? sql`` : sql` AND c.mode = ${mode}::character_mode`}`;
  const inList = (list: readonly (string | number)[]) => sql.join(list.map((v) => sql`${v}`), sql`, `);
  const totals = (mode: string) => sql`SELECT c.id, c.name, c.mode, sum(width_bucket(s.xp, ${THRESHOLDS}))::int AS level, sum(s.xp)::float8 AS xp
    FROM character_skills s JOIN ${listed(mode)} ON c.id = s.character_id
    WHERE s.skill IN (${inList(ids)}) GROUP BY c.id HAVING sum(s.xp) > ${START_TOTAL}`;
  const ofSkill = (skill: string, mode: string) => sql`character_skills s JOIN ${listed(mode)} ON c.id = s.character_id
    WHERE s.skill = ${skill} AND s.xp > ${START[skill] ?? 0}`;

  /** One page of a table, best first; `offset` rows are skipped. */
  async function page(skill: string, mode: string, offset: number, size: number) {
    let total: number, rows: Row[], above = 0;
    if (skill === 'overall') {
      const got = await run<Row & { rank: number; total: number }>(sql`SELECT *, rank() OVER (ORDER BY level DESC, xp DESC)::int AS rank, count(*) OVER ()::int AS total
        FROM (${totals(mode)}) t ORDER BY level DESC, xp DESC, id LIMIT ${size} OFFSET ${offset}`);
      total = got[0]?.total ?? (offset ? (await run<{ n: number }>(sql`SELECT count(*)::int AS n FROM (${totals(mode)}) t`))[0]!.n : 0);
      rows = got;
    } else {
      total = (await run<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${ofSkill(skill, mode)}`))[0]!.n;
      rows = await run<Row>(sql`SELECT c.id, c.name, c.mode, 0 AS level, s.xp::float8 AS xp FROM ${ofSkill(skill, mode)}
        ORDER BY s.xp DESC, s.character_id LIMIT ${size} OFFSET ${offset}`);
      // the first row's rank: everyone with more; the rest follow from their places on the page
      if (rows.length && offset) above = (await run<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${ofSkill(skill, mode)} AND s.xp > ${rows[0]!.xp}`))[0]!.n;
    }
    const combat = new Map<number, Map<string, number>>();
    if (rows.length) {
      const got = await run<{ id: number; skill: string; xp: number }>(sql`SELECT character_id AS id, skill, xp::float8 AS xp FROM character_skills
        WHERE character_id IN (${inList(rows.map((r) => r.id))}) AND skill IN (${inList(COMBAT)})`);
      for (const r of got) (combat.get(r.id) ?? combat.set(r.id, new Map()).get(r.id)!).set(r.skill, r.xp);
    }
    let rank = 0, last: number | null = null;
    const out: ScoreRow[] = rows.map((r, i) => {
      if (skill === 'overall') rank = (r as Row & { rank: number }).rank;
      else if (r.xp !== last) rank = i === 0 ? above + 1 : offset + i + 1;
      last = r.xp;
      return { rank, name: r.name, mode: r.mode, combat: combatOf((k) => combat.get(r.id)?.get(k) ?? 0), level: skill === 'overall' ? r.level : levelForXp(r.xp), xp: r.xp };
    });
    return { total, rows: out };
  }

  const findByName = async (name: string) => (await run<{ id: number; name: string; mode: string }>(sql`SELECT c.id, c.name, c.mode FROM ${listed('all')} WHERE lower(c.name) = lower(${name}) LIMIT 1`))[0];

  /** How many rows come before this character in a table, or null when they are not on it. */
  async function placeOf(id: number, skill: string, mode: string) {
    if (skill === 'overall') {
      const [r] = await run<{ n: number }>(sql`WITH t AS (${totals(mode)}), me AS (SELECT * FROM t WHERE id = ${id})
        SELECT (SELECT count(*) FROM t WHERE t.level > me.level OR (t.level = me.level AND (t.xp > me.xp OR (t.xp = me.xp AND t.id < me.id))))::int AS n FROM me`);
      return r?.n ?? null;
    }
    const [me] = await run<{ xp: number }>(sql`SELECT s.xp::float8 AS xp FROM ${ofSkill(skill, mode)} AND s.character_id = ${id}`);
    if (!me) return null;
    return (await run<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${ofSkill(skill, mode)} AND (s.xp > ${me.xp} OR (s.xp = ${me.xp} AND s.character_id < ${id}))`))[0]!.n;
  }

  async function card(name: string) {
    const c = await findByName(name);
    if (!c) return null;
    const mine = new Map((await run<{ skill: string; xp: number }>(sql`SELECT skill, xp::float8 AS xp FROM character_skills WHERE character_id = ${c.id}`)).map((r) => [r.skill, r.xp]));
    const xp = (k: string) => mine.get(k) ?? 0;
    const ranked = ids.filter((k) => xp(k) > (START[k] ?? 0));
    // one pass over the rank index for every skill at once: how many listed players have more
    const better = new Map<string, number>();
    if (ranked.length) {
      const wanted = sql.join(ranked.map((k) => sql`(${k}::text, ${xp(k)}::bigint)`), sql`, `);
      const got = await run<{ skill: string; n: number }>(sql`SELECT m.skill, count(c.id)::int AS n FROM (VALUES ${wanted}) AS m(skill, xp)
        LEFT JOIN (character_skills s JOIN ${listed('all')} ON c.id = s.character_id) ON s.skill = m.skill AND s.xp > m.xp GROUP BY m.skill`);
      for (const r of got) better.set(r.skill, r.n);
    }
    const total = { level: ids.reduce((n, k) => n + levelForXp(xp(k)), 0), xp: ids.reduce((n, k) => n + xp(k), 0) };
    let rank: number | null = null;
    if (total.xp > START_TOTAL) rank = (await run<{ n: number }>(sql`SELECT count(*)::int + 1 AS n FROM (${totals('all')}) t WHERE t.level > ${total.level} OR (t.level = ${total.level} AND t.xp > ${total.xp})`))[0]!.n;
    return {
      name: c.name, mode: c.mode, combat: combatOf(xp), total: { ...total, rank },
      skills: skills.map((s) => ({ id: s.id, name: s.name, level: levelForXp(xp(s.id)), xp: xp(s.id), rank: better.has(s.id) ? better.get(s.id)! + 1 : null })),
    };
  }

  const Name = z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9 _-]+$/);
  const TableQuery = z.object({
    skill: z.string().refine((s) => s === 'overall' || ids.includes(s)).default('overall'),
    mode: z.enum(['all', ...AccountMode.options]).default('all'),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    size: z.coerce.number().int().min(1).max(50).default(25),
    /** Open the page this adventurer is on, instead of `page`. */
    find: Name.optional(),
  });
  const bad = { error: 'highscores', message: 'That is not a table we keep.' };
  const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } });

  app.get('/highscores/table', limit(60), async (req, reply) => {
    const q = TableQuery.safeParse(req.query);
    if (!q.success) return reply.status(400).send(bad);
    const { skill, mode, size, find } = q.data;
    let n = q.data.page, found: string | null = null;
    if (find) {
      const c = await findByName(find);
      const place = c ? await cached(`at:${skill}:${mode}:${c.id}`, () => placeOf(c.id, skill, mode)) : null;
      if (place !== null) { n = Math.floor(place / size) + 1; found = c!.name; }
      else n = 1;
    }
    const t = await cached(`t:${skill}:${mode}:${n}:${size}`, () => page(skill, mode, (n - 1) * size, size));
    return reply.send({ skill, mode, page: n, size, total: t.total, rows: t.rows, ...(find ? { found } : {}) });
  });

  app.get('/highscores/player', limit(30), async (req, reply) => {
    const q = z.object({ name: Name }).safeParse(req.query);
    if (!q.success) return reply.status(400).send({ error: 'highscores', message: 'Names are letters, numbers, spaces, - and _.' });
    const c = await cached(`p:${q.data.name.toLowerCase()}`, () => card(q.data.name));
    if (!c) return reply.status(404).send({ error: 'not_found', message: 'No adventurer goes by that name.' });
    return reply.send(c);
  });

  /** The top five of everything, as the home page and the game first asked for it. Cached for a minute. */
  const summary = createCache(60_000, 1);
  app.get('/highscores', async (_req, reply) => reply.send(await summary('all', async () => {
    // here everyone counts, played or not, as before; only staff and the banned are left out
    const overall = await run<{ name: string; level: number; xp: number }>(sql`SELECT c.name, sum(width_bucket(s.xp, ${THRESHOLDS}))::int AS level, sum(s.xp)::float8 AS xp
      FROM character_skills s JOIN ${listed('all')} ON c.id = s.character_id GROUP BY c.id ORDER BY level DESC, xp DESC, c.id LIMIT 5`);
    const top: { id: string; name: string; top: { name: string; level: number; xp: number }[] }[] = [];
    for (const s of skills) {
      const rows = await run<{ name: string; xp: number }>(sql`SELECT c.name, s.xp::float8 AS xp FROM character_skills s JOIN ${listed('all')} ON c.id = s.character_id
        WHERE s.skill = ${s.id} ORDER BY s.xp DESC, s.character_id LIMIT 5`);
      top.push({ id: s.id, name: s.name, top: rows.map((r) => ({ name: r.name, level: levelForXp(r.xp), xp: r.xp })) });
    }
    return { overall: overall.map((r) => ({ name: r.name, level: r.level, xp: r.xp })), skills: top };
  })));
}
