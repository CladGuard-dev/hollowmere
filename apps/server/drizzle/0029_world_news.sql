-- The town crier's news. Additive only.
CREATE TABLE IF NOT EXISTS "world_news" (
  "id" serial PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "key" text NOT NULL CONSTRAINT "world_news_key_unique" UNIQUE,
  "subject" text NOT NULL,
  "character_id" integer REFERENCES "characters"("id") ON DELETE set null,
  "at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "world_news_at_idx" ON "world_news" ("at");
