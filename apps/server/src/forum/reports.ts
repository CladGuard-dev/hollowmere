import { and, desc, eq, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { characters, reports } from '../db/schema.js';

export interface NewReport {
  kind: 'post' | 'player';
  reporterId: number;
  targetId: number;
  targetName: string;
  reason: string;
  postId?: number;
  threadId?: number;
  /** The reported words as they stood, so deleting the post does not delete the evidence. */
  excerpt?: string;
}

/** Player reports for staff to read: forum posts and `/report` from in-game chat. */
export interface ReportsService {
  findPlayer(name: string): Promise<{ accountId: number; name: string } | null>;
  add(r: NewReport): Promise<void>;
}

export function createReportsService(db: Db) {
  return {
    async findPlayer(name: string) {
      const [c] = await db.select({ accountId: characters.accountId, name: characters.name }).from(characters).where(sql`lower(${characters.name}) = lower(${name})`).limit(1);
      return c ?? null;
    },
    async add(r: NewReport) {
      await db.insert(reports).values(r);
    },
    /** Whether this account has already reported this post. */
    async hasPost(reporterId: number, postId: number) {
      const [r] = await db.select({ id: reports.id }).from(reports).where(and(eq(reports.reporterId, reporterId), eq(reports.postId, postId))).limit(1);
      return !!r;
    },
    async list(before?: number, limit = 100) {
      const rows = await db.select().from(reports).where(before ? lt(reports.id, before) : undefined).orderBy(desc(reports.id)).limit(limit + 1);
      return { reports: rows.slice(0, limit), more: rows.length > limit };
    },
  };
}

/** In-memory stand-in (tests and any embedder without a database). Nobody can be found in it. */
export function createMemoryReports(): ReportsService {
  return { async findPlayer() { return null; }, async add() {} };
}
