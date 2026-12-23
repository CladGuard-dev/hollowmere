-- Deeds (the quests that give Renown). Additive only: nothing existing is changed or removed.
-- The points once called Renown are now Favour and stay where they are, in character_counters under 'renown'.
CREATE TABLE IF NOT EXISTS "character_deeds" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
  "deed" text NOT NULL,
  "step" integer DEFAULT 0 NOT NULL,
  "base" bigint DEFAULT 0 NOT NULL,
  "done" boolean DEFAULT false NOT NULL,
  "completed_at" timestamp with time zone,
  CONSTRAINT "character_deeds_character_id_deed_pk" PRIMARY KEY ("character_id", "deed")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "renown_gate_passes" (
  "account_id" integer PRIMARY KEY REFERENCES "accounts"("id") ON DELETE cascade,
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Everyone who has already played passes the coming 10-Renown gate. No Renown is given.
INSERT INTO "renown_gate_passes" ("account_id") SELECT DISTINCT "account_id" FROM "characters" ON CONFLICT DO NOTHING;
