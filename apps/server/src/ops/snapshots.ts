/*
 * A copy of each character's things, once a day, so staff can see what someone had and put back what was lost.
 * It is only ever read: nothing is overwritten from it. Seven days are kept, and always the newest one.
 */
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';

export const SNAPSHOT_EVERY_MS = 3600_000;
export const SNAPSHOT_DAYS = 7;

/** Takes today's copy of anyone who has none yet and has played lately (or has none at all). Safe to run often. */
export async function takeSnapshots(db: Db, now = new Date()) {
  const day = now.toISOString().slice(0, 10), lately = new Date(now.getTime() - 48 * 3600_000).toISOString();
  // one statement, so every slot is read as it stood at one moment
  await db.execute(sql`
    insert into character_snapshots (character_id, day, items, at)
    select c.id, ${day},
      coalesce((select jsonb_agg(jsonb_build_object('item', s.item_key, 'qty', s.qty)) from (
        select item_key, qty from item_slots where character_id = c.id
        union all select item_key, qty from trade_held where character_id = c.id
        union all select item, qty from exchange_listings where seller_id = c.id
        union all select 'coins', pending from exchange_accounts where character_id = c.id and pending > 0) s), '[]'::jsonb),
      ${now.toISOString()}
    from characters c
    where c.updated_at > ${lately} or not exists (select 1 from character_snapshots x where x.character_id = c.id)
    on conflict do nothing`);
  const oldest = new Date(now.getTime() - SNAPSHOT_DAYS * 24 * 3600_000).toISOString().slice(0, 10);
  await db.execute(sql`delete from character_snapshots s where s.day < ${oldest}
    and exists (select 1 from character_snapshots n where n.character_id = s.character_id and n.day > s.day)`);
}
