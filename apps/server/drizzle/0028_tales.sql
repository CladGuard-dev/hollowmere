-- Your Tale: pages written about a character, and the things not yet written up. Additive only.
CREATE TABLE IF NOT EXISTS "character_tales" (
  "id" serial PRIMARY KEY NOT NULL,
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
  "body" text NOT NULL,
  "ai" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "character_tales_character_idx" ON "character_tales" ("character_id", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "character_tale_facts" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
  "kind" text NOT NULL,
  "subject" text NOT NULL,
  "at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "character_tale_facts_pk" PRIMARY KEY ("character_id", "kind", "subject")
);
