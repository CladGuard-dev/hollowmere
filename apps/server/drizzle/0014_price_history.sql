-- Website: the brokers' price history (one row per item per hour) and an index for the highscore ranks.
CREATE TABLE IF NOT EXISTS "exchange_price_history" (
  "item" text NOT NULL,
  "hour" timestamp with time zone NOT NULL,
  "ask" integer NOT NULL,
  "bid" integer NOT NULL,
  "ask_high" integer NOT NULL,
  "ask_low" integer NOT NULL,
  "stock" integer NOT NULL,
  PRIMARY KEY ("item", "hour")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "exchange_price_history_hour_idx" ON "exchange_price_history" ("hour");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "character_skills_rank_idx" ON "character_skills" ("skill", "xp" DESC, "character_id");
