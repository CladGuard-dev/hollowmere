-- Wardenry: a character's contract, marks, streak, refused creatures and what they have bought. Additive only.
CREATE TABLE IF NOT EXISTS "character_wardenry" (
  "character_id" integer PRIMARY KEY NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
  "contract" jsonb,
  "marks" integer NOT NULL DEFAULT 0,
  "streak" integer NOT NULL DEFAULT 0,
  "done" integer NOT NULL DEFAULT 0,
  "blocked" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "perks" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "satchel" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT "character_wardenry_marks_ck" CHECK ("marks" >= 0)
);
