-- Server-side progress: lifetime counters (kills, logs, fires, renown, settlements seen)
-- and the achievements the server has unlocked for each character.
CREATE TABLE "character_counters" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "key" text NOT NULL,
  "value" bigint DEFAULT 0 NOT NULL,
  CONSTRAINT "character_counters_character_id_key_pk" PRIMARY KEY ("character_id", "key"),
  CONSTRAINT "character_counters_value_ck" CHECK ("value" >= 0 AND "value" <= 2000000000)
);
--> statement-breakpoint
CREATE TABLE "character_achievements" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "key" text NOT NULL,
  "unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "character_achievements_character_id_key_pk" PRIMARY KEY ("character_id", "key")
);
