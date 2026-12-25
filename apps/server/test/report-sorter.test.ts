import { eq, isNull } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createAccessCheck } from '../src/auth/access.js';
import { createDb } from '../src/db/client.js';
import { accounts, characters, reports } from '../src/db/schema.js';
import { createReportSorter, readRank } from '../src/forum/report-sorter.js';
import { createReportsService } from '../src/forum/reports.js';

const { db, close } = createDb(process.env.DATABASE_URL!);
// open reports left by others would be sorted too and crowd the pages; ours must not be left for them
const clear = async () => { await db.update(reports).set({ handledAt: new Date() }).where(isNull(reports.handledAt)); };
beforeEach(clear);
afterAll(async () => { await clear(); await close(); });

let n = 0;
async function player() {
  const tag = `s${Date.now().toString(36).slice(-6)}${n++}`;
  const [a] = await db.insert(accounts).values({ email: `${tag}@example.com`, passwordHash: 'x', displayName: tag, emailVerifiedAt: new Date() }).returning();
  await db.insert(characters).values({ accountId: a!.id, name: tag, x: 1, y: 1, hitpoints: 10 });
  return { id: a!.id, name: tag };
}
const file = async (reporterId: number, target: { id: number; name: string }, extra: Partial<typeof reports.$inferInsert> = {}) =>
  (await db.insert(reports).values({ kind: 'player', reporterId, targetId: target.id, targetName: target.name, reason: 'Something else', ...extra }).returning())[0]!;
const rankOf = async (id: number) => (await db.select().from(reports).where(eq(reports.id, id)))[0]!;

describe('report sorting', () => {
  it('ranks open reports without sending who anyone is', async () => {
    const a = await player(), b = await player(), asked: string[] = [];
    const r = await file(a.id, b, { note: `${b.name} asked for mum@example.com and 07700 900123`, evidence: [{ at: 1, channel: 'local', text: 'tell me where you live' }] });
    const sorter = createReportSorter(db, { write: async (_s, prompt) => { asked.push(prompt); return '```json\n{"rank":"urgent","why":"Asks where the other player lives."}\n```'; } });
    sorter.nudge();
    await sorter.idle();
    expect(await rankOf(r.id)).toMatchObject({ urgency: 'urgent', urgencyWhy: 'Asks where the other player lives.' });
    expect(asked[0]).toContain('tell me where you live');
    for (const secret of [a.name, b.name, 'example.com', '900123']) expect(asked[0]).not.toContain(secret);
  });

  it('leaves a report alone when the answer is no use, and does not ask again', async () => {
    const a = await player(), b = await player();
    let calls = 0;
    const r = await file(a.id, b);
    const sorter = createReportSorter(db, { write: async () => { calls++; return 'ban them now'; } });
    sorter.nudge();
    await sorter.idle();
    sorter.nudge();
    await sorter.idle();
    expect(calls).toBe(1);
    expect((await rankOf(r.id)).urgency).toBeNull();
  });

  it('takes only the three ranks, with a reason', () => {
    for (const bad of [null, '', '{', '{"rank":"ban","why":"x"}', '{"rank":"low"}', '{"rank":"low","why":"  "}']) expect(readRank(bad)).toBeNull();
    expect(readRank(`{"rank":"low","why":"${'x'.repeat(400)}"}`)!.why).toHaveLength(160);
  });

  it('is asked as soon as a report is filed', async () => {
    const a = await player(), b = await player();
    let filed = 0;
    const service = createReportsService(db, createAccessCheck(db), undefined, () => filed++);
    expect(await service.submit({ reporterId: a.id, target: { accountId: b.id }, category: 'spam' })).toMatchObject({ ok: true });
    expect(await service.submit({ reporterId: a.id, target: { accountId: b.id }, category: 'spam' })).toMatchObject({ ok: false });
    expect(filed).toBe(1);
  });

  it('lists the most urgent first and pages through them without losing any', async () => {
    const a = await player(), service = createReportsService(db, createAccessCheck(db));
    const made: number[] = [];
    for (const urgency of ['low', 'urgent', null, 'soon', 'urgent', 'low'] as const) made.push((await file(a.id, await player(), { urgency })).id);
    const [low1, urgent1, none, soon, urgent2, low2] = made;
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 4; i++) {
      const page = await service.list({ id: a.id, role: 'admin' }, cursor, 2);
      seen.push(...page.reports.filter((r) => !r.handledAt).map((r) => r.id));
      if (!page.next || page.next.startsWith('h')) break;
      cursor = page.next;
    }
    expect(seen).toEqual([urgent2, urgent1, soon, none, low2, low1]);
  });
});
