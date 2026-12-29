// The brewing skill was renamed. Characters saved under its old key must keep every point of experience.
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { levelForXp } from '@hollowmere/shared';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';

const steps = readFileSync(new URL('../drizzle/0035_draughtcraft.sql', import.meta.url), 'utf8').split('--> statement-breakpoint');

describe('the Draughtcraft rename', () => {
  let h: ReturnType<typeof createDb>;
  beforeAll(async () => { await runMigrations(process.env.DATABASE_URL!); h = createDb(process.env.DATABASE_URL!); });
  afterAll(() => h.close());

  it('moves an old character, its task and its tale across with nothing lost', async () => {
    const undo = new Error('undo');
    await expect(h.db.transaction(async (tx) => {
      const rows = async <T>(q: ReturnType<typeof sql>) => [...(await tx.execute(q))] as T[];
      const make = async (name: string) => {
        const [a] = await rows<{ id: number }>(sql`INSERT INTO accounts (email, password_hash, display_name) VALUES (${`${name}@example.com`}, 'x', ${name}) RETURNING id`);
        const [c] = await rows<{ id: number }>(sql`INSERT INTO characters (account_id, name, x, y) VALUES (${a!.id}, ${name}, 1, 1) RETURNING id`);
        return c!.id;
      };
      const old = await make('OldBrewer'), both = await make('BothKeys');
      await tx.execute(sql`INSERT INTO character_skills (character_id, skill, xp) VALUES (${old}, 'herblore', 123456), (${old}, 'cooking', 500), (${both}, 'herblore', 9000), (${both}, 'draughtcraft', 10)`);
      await tx.execute(sql`INSERT INTO character_tasks (character_id, slot, stat, n, text, coins, xp, skill, renown) VALUES (${old}, 0, 'make_brew_marshwort', 3, 'Brew for Herblore', 1, 1, 'herblore', 1)`);
      await tx.execute(sql`INSERT INTO character_tale_facts (character_id, kind, subject) VALUES (${old}, 'level', 'herblore 50')`);
      await tx.execute(sql`INSERT INTO character_tales (character_id, body) VALUES (${old}, 'Your herblore has reached 50.')`);
      for (const step of steps) await tx.execute(sql.raw(step));

      const skills = (id: number) => rows<{ skill: string; xp: string }>(sql`SELECT skill, xp FROM character_skills WHERE character_id = ${id} ORDER BY skill`);
      const after = await skills(old);
      expect(after.map((r) => [r.skill, Number(r.xp)])).toEqual([['cooking', 500], ['draughtcraft', 123456]]);
      expect(levelForXp(Number(after[1]!.xp))).toBe(levelForXp(123456));
      expect((await skills(both)).map((r) => [r.skill, Number(r.xp)])).toEqual([['draughtcraft', 9000]]);
      expect((await rows<{ skill: string; text: string }>(sql`SELECT skill, text FROM character_tasks WHERE character_id = ${old}`))[0]).toMatchObject({ skill: 'draughtcraft', text: 'Brew for Draughtcraft' });
      expect((await rows<{ subject: string }>(sql`SELECT subject FROM character_tale_facts WHERE character_id = ${old}`))[0]!.subject).toBe('draughtcraft 50');
      expect((await rows<{ body: string }>(sql`SELECT body FROM character_tales WHERE character_id = ${old}`))[0]!.body).toBe('Your draughtcraft has reached 50.');
      throw undo; // leave the shared database as it was found
    })).rejects.toBe(undo);
  });
});
