import type { Db } from '../db/client.js';
import { auditLog } from '../db/schema.js';

export async function audit(db: Pick<Db, 'insert'>, action: string, opts: { actor?: number | null; target?: string; data?: unknown } = {}) {
  await db.insert(auditLog).values({ action, actorAccountId: opts.actor ?? null, target: opts.target ?? null, data: (opts.data ?? null) as never });
}
