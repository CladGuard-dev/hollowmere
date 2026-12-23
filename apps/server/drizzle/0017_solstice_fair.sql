-- The Solstice Fair: quest progress and Hearth Tokens. Additive only.
CREATE TABLE IF NOT EXISTS "fair_players" (
  "character_id" integer PRIMARY KEY REFERENCES "characters"("id") ON DELETE cascade,
  "year" integer NOT NULL,
  "step" smallint DEFAULT 0 NOT NULL,
  "flags" integer DEFAULT 0 NOT NULL,
  "hits" smallint DEFAULT 0 NOT NULL,
  "tokens" integer DEFAULT 0 NOT NULL,
  "lamp_due" boolean DEFAULT false NOT NULL,
  "done_year" integer,
  "candy" boolean DEFAULT false NOT NULL,
  CONSTRAINT "fair_players_tokens_ck" CHECK ("tokens" >= 0)
);
