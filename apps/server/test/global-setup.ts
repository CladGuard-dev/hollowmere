import postgres from 'postgres';
import { runMigrations } from '../src/db/migrate.js';

/** Runs against a real PostgreSQL and Redis (local services or CI service containers). */
export default async function setup() {
  const url = process.env.DATABASE_URL ?? 'postgres://hollowmere:hollowmere@localhost:5432/hollowmere_test';
  process.env.DATABASE_URL = url;
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await sql.unsafe('drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;');
  await sql.end();
  await runMigrations(url);
}
