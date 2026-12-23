-- Toolbelt, quick bar, loot filter and bank loadouts. Two new tables only: nothing existing is altered,
-- so it is safe to run while the previous server is still up. No rows are needed for existing characters:
-- a missing row (or a NULL belt) means the full starter belt.
CREATE TABLE IF NOT EXISTS "character_prefs" (
  "character_id" integer PRIMARY KEY REFERENCES "characters"("id") ON DELETE CASCADE,
  "belt" jsonb,
  "quickbar" boolean,
  "filter" jsonb,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "character_prefs_size" CHECK (coalesce(pg_column_size("belt"), 0) <= 1024 AND coalesce(pg_column_size("filter"), 0) <= 4096)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "character_presets" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "slot" smallint NOT NULL CHECK ("slot" BETWEEN 0 AND 4),
  "name" text NOT NULL CHECK (char_length("name") BETWEEN 1 AND 24),
  "worn" jsonb NOT NULL,
  "pack" jsonb NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("character_id", "slot"),
  CONSTRAINT "character_presets_size" CHECK (pg_column_size("worn") <= 2048 AND pg_column_size("pack") <= 8192)
);
