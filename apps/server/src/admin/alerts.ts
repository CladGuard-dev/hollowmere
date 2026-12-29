/* Who has come into a lot of wealth in the last day, worked out from the item history. */
import { eq, gt, inArray } from 'drizzle-orm';
import type { GameData } from '@hollowmere/game-data';
import type { Db } from '../db/client.js';
import { accounts, characters, itemHistory } from '../db/schema.js';

/** Coins' worth gained in a day, all told, and received from other players, before it is worth a look. */
export const ALERT_GAINED = 50_000, ALERT_FROM_PLAYERS = 20_000;
/** Given by staff: not the player's doing. */
const STAFF = new Set(['admin_give', 'admin_grant']);

export async function alerts(db: Db, game: GameData, now = new Date()) {
  const rows = await db.select().from(itemHistory).where(gt(itemHistory.at, new Date(now.getTime() - 24 * 3600_000)));
  const by = new Map<number, { gained: number; fromPlayers: number; items: Map<string, number> }>();
  for (const r of rows) {
    if (STAFF.has(r.reason)) continue;
    const worth = r.delta * (r.itemKey === 'coins' ? 1 : game.itemMap.get(r.itemKey)?.value ?? 0);
    const who = by.get(r.characterId) ?? { gained: 0, fromPlayers: 0, items: new Map<string, number>() };
    // losses count against gains, so moving your own goods out and back is not a windfall
    who.gained += worth;
    if (r.otherAccountId && r.gain && r.reason !== 'exchange_buy') who.fromPlayers += worth;
    who.items.set(r.itemKey, (who.items.get(r.itemKey) ?? 0) + r.delta);
    by.set(r.characterId, who);
  }
  const loud = [...by].filter(([, w]) => w.gained >= ALERT_GAINED || w.fromPlayers >= ALERT_FROM_PLAYERS);
  if (!loud.length) return [];
  const names = await db.select({ character: characters.id, id: accounts.id, name: accounts.displayName }).from(characters).innerJoin(accounts, eq(accounts.id, characters.accountId)).where(inArray(characters.id, loud.map(([id]) => id)));
  return loud.map(([character, w]) => {
    const who = names.find((n) => n.character === character);
    const top = [...w.items].filter(([, n]) => n > 0).map(([key, qty]) => ({ name: game.itemMap.get(key)?.name ?? key, qty, worth: qty * (key === 'coins' ? 1 : game.itemMap.get(key)?.value ?? 0) })).sort((a, b) => b.worth - a.worth).slice(0, 3);
    return { accountId: who?.id ?? 0, name: who?.name ?? 'Someone', gained: Math.max(0, w.gained), fromPlayers: w.fromPlayers, top: top.map(({ name, qty }) => ({ name, qty })) };
  }).filter((a) => a.accountId).sort((a, b) => b.gained - a.gained);
}
