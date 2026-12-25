-- Taming, Riding and Companion. Additive only: a new table, and a new place for items (the saddle and saddlebags).
ALTER TYPE "public"."item_container" ADD VALUE IF NOT EXISTS 'mount';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "character_beasts" (
  "character_id" integer PRIMARY KEY NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
  "data" jsonb NOT NULL
);
