import { eq, sql } from 'drizzle-orm';
import { CHARTER_ITEMS, isFreeDeed, type GameData } from '@hollowmere/game-data';
import { CHARTER, extendedUntil, levelForXp, type CharterKept, type Entitlement } from '@hollowmere/shared';
import type { Db, Tx } from '../db/client.js';
import { accountCharter, charterGrants, charterLaunch } from '../db/schema.js';

/** Who holds the Charter. Days are only ever added with a `ref`, and the same `ref` adds them once. */
export interface CharterService {
  of(accountId: number): Promise<Entitlement>;
  /** Adds days, in one transaction with the record of why. False if this `ref` was already spent. */
  grant(accountId: number, days: number, source: 'payment' | 'writ' | 'staff', ref: string, tx?: Tx): Promise<boolean>;
  /** Takes days back after a payment is returned. Never earlier than now: what was enjoyed is not undone. */
  revoke(accountId: number, days: number, tx: Tx): Promise<void>;
}

/** `preview`: nothing has been noted yet, so what an account would keep is worked out as it is asked for, never saved. */
export function createCharterService(db: Db, preview?: GameData): CharterService {
  return {
    async of(accountId) {
      const [row] = await db.select().from(accountCharter).where(eq(accountCharter.accountId, accountId));
      const noted = (row?.kept as CharterKept | null | undefined) ?? null;
      return { until: row?.until?.getTime() ?? 0, kept: noted ?? (preview ? ((await keptByAccount(db, preview)).get(accountId) ?? null) : null) };
    },
    async grant(accountId, days, source, ref, outer) {
      if (!Number.isInteger(days) || days <= 0) throw new Error('days must be a positive whole number');
      const work = async (tx: Tx) => {
        const first = await tx.insert(charterGrants).values({ ref, accountId, days, source }).onConflictDoNothing().returning({ ref: charterGrants.ref });
        if (!first.length) return false;
        // the row is made first so that there is something to lock: two grants at once must add up
        await tx.insert(accountCharter).values({ accountId }).onConflictDoNothing();
        const [row] = await tx.select().from(accountCharter).where(eq(accountCharter.accountId, accountId)).for('update');
        await tx.update(accountCharter).set({ until: new Date(extendedUntil(row?.until?.getTime() ?? 0, days)) }).where(eq(accountCharter.accountId, accountId));
        return true;
      };
      return outer ? work(outer) : db.transaction(work);
    },
    async revoke(accountId, days, tx) {
      const [row] = await tx.select().from(accountCharter).where(eq(accountCharter.accountId, accountId)).for('update');
      const until = row?.until?.getTime() ?? 0, now = Date.now();
      if (until <= now) return;
      await tx.update(accountCharter).set({ until: new Date(Math.max(now, until - days * 86_400_000)) }).where(eq(accountCharter.accountId, accountId));
    },
  };
}

/** Far enough ahead never to run out. */
const ALWAYS = Date.UTC(9999, 0, 1);

/** The free Charter (config CHARTER=free): everyone holds it, and nothing is ever written down, so nothing is owed. */
export function createFreeCharter(): CharterService {
  return {
    async of() { return { until: ALWAYS, kept: null, free: true }; },
    async grant() { return false; },
    async revoke() {},
  };
}

/**
 * CHARTER=staff: the live game's free Charter for players, and the paid one, to be tried out, for staff. Days paid for
 * are always written down, so a refund still comes off the right account if its owner has since left the staff.
 */
export function createPreviewCharter(paid: CharterService, isStaff: (accountId: number) => Promise<boolean>): CharterService {
  const free = createFreeCharter();
  return {
    of: async (accountId) => ((await isStaff(accountId)) ? paid : free).of(accountId),
    grant: paid.grant,
    revoke: paid.revoke,
  };
}

export function createMemoryCharter(): CharterService {
  const held = new Map<number, number>(), spent = new Set<string>();
  return {
    async of(accountId) { return { until: held.get(accountId) ?? 0, kept: null }; },
    async grant(accountId, days, _source, ref) {
      if (spent.has(ref)) return false;
      spent.add(ref);
      held.set(accountId, extendedUntil(held.get(accountId) ?? 0, days));
      return true;
    },
    async revoke(accountId, days) {
      held.set(accountId, Math.max(Date.now(), (held.get(accountId) ?? 0) - days * 86_400_000));
    },
  };
}

/** Charter items an account holds: pack, bank, worn, on a mount, or on the Exchange board. */
const HELD = sql`
  select c.account_id as account_id, s.item_key as item from item_slots s join characters c on c.id = s.character_id
  union select c.account_id, l.item from exchange_listings l join characters c on c.id = l.seller_id`;

/** What every account keeps, worked out from the database as it stands. Reads only. */
export async function keptByAccount(db: Pick<Db, 'execute'>, game: GameData): Promise<Map<number, CharterKept>> {
  const out = new Map<number, CharterKept>();
  const of = (id: number) => out.get(id) ?? out.set(id, { skills: {}, items: [], deeds: [], kennel: 0 }).get(id)!;
  const charterItem = (key: string) => {
    const i = game.itemMap.get(key);
    return !!i && (CHARTER_ITEMS.has(key) || !!i.equip?.requires.some((r) => r.level > CHARTER.freeLevel));
  };
  const xp = await db.execute<{ account_id: number; skill: string; xp: string }>(sql`select c.account_id, s.skill, s.xp from character_skills s join characters c on c.id = s.character_id`);
  for (const r of xp) {
    const level = levelForXp(Number(r.xp));
    if (level > CHARTER.freeLevel) of(Number(r.account_id)).skills[r.skill] = level;
  }
  for (const r of await db.execute<{ account_id: number; item: string }>(HELD)) if (charterItem(r.item)) {
    const k = of(Number(r.account_id));
    if (!k.items.includes(r.item)) k.items.push(r.item);
  }
  for (const r of await db.execute<{ account_id: number; deed: string }>(sql`select c.account_id, d.deed from character_deeds d join characters c on c.id = d.character_id`)) {
    if (!isFreeDeed(r.deed)) of(Number(r.account_id)).deeds.push(r.deed);
  }
  for (const r of await db.execute<{ account_id: number; data: { list?: unknown[] } }>(sql`select c.account_id, b.data from character_beasts b join characters c on c.id = b.character_id`)) {
    const n = (r.data.list ?? []).length;
    if (n > 0) of(Number(r.account_id)).kennel = n;
  }
  // established accounts had more board places than a Wayfarer now gets: theirs stay
  for (const r of await db.execute<{ account_id: number }>(sql`select account_id from renown_gate_passes`)) of(Number(r.account_id)).places = CHARTER.oldListingSlots;
  return out;
}

/** The day the Charter opens: what everyone already has is noted as theirs, once ever. Safe to run on every start. */
export async function openCharter(db: Db, game: GameData): Promise<boolean> {
  return db.transaction(async (tx) => {
    const first = await tx.insert(charterLaunch).values({ id: 1 }).onConflictDoNothing().returning({ id: charterLaunch.id });
    if (!first.length) return false;
    for (const [accountId, kept] of await keptByAccount(tx, game)) {
      await tx.insert(accountCharter).values({ accountId, kept: kept as unknown as Record<string, unknown> })
        .onConflictDoUpdate({ target: accountCharter.accountId, set: { kept: kept as unknown as Record<string, unknown> } });
    }
    return true;
  });
}
