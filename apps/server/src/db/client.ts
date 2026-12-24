import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export function createDb(url: string) {
  const sql = postgres(url, { max: 20, idle_timeout: 30, connect_timeout: 10, onnotice: () => {} });
  const db = drizzle(sql, { schema });
  return { db, sql, close: () => sql.end({ timeout: 5 }) };
}
export type Db = ReturnType<typeof createDb>['db'];
/** A transaction in progress, for services whose writes have to land together or not at all. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
