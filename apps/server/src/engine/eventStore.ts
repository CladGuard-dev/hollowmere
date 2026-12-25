/* The owner's world events, kept with the other staff settings so that a restart does not forget them. */
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { staffSettings } from '../db/schema.js';
import type { EventStore } from './events.js';

export function createEventStore(db: Db): EventStore {
  return {
    async load() {
      const [row] = await db.select().from(staffSettings).where(eq(staffSettings.key, 'world'));
      return (row?.value as Awaited<ReturnType<EventStore['load']>>) ?? null;
    },
    async save(value) {
      await db.insert(staffSettings).values({ key: 'world', value }).onConflictDoUpdate({ target: staffSettings.key, set: { value } });
    },
  };
}
