-- Server-side story quests and the task board.
CREATE TABLE "character_quests" (
  "character_id" integer PRIMARY KEY REFERENCES "characters"("id") ON DELETE CASCADE,
  "quest" text NOT NULL,
  "step" integer DEFAULT 0 NOT NULL,
  "base" bigint DEFAULT 0 NOT NULL,
  "done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_tasks" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "slot" integer NOT NULL,
  "stat" text NOT NULL,
  "n" integer NOT NULL,
  "base" bigint DEFAULT 0 NOT NULL,
  "text" text NOT NULL,
  "coins" integer NOT NULL,
  "xp" integer NOT NULL,
  "skill" text NOT NULL,
  "renown" integer NOT NULL,
  CONSTRAINT "character_tasks_character_id_slot_pk" PRIMARY KEY ("character_id", "slot")
);
