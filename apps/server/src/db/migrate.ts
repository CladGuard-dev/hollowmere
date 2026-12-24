import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './client.js';
import { safeError } from '../ops/safe-log.js';

export const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../drizzle');

export async function runMigrations(url: string) {
  const { db, close } = createDb(url);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  // A database that is restarting or unreachable for a moment must not leave the game down: keep
  // trying for a few minutes before handing the failure to the platform.
  for (let attempt = 1; ; attempt++) {
    try {
      await runMigrations(url);
      break;
    } catch (err) {
      if (attempt >= 30) throw err;
      console.error(`migrations failed (try ${attempt}), trying again in 10s: ${safeError(err).message}`);
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
  console.log('migrations applied');
}
