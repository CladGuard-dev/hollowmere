-- The Revel Hall: the chest everyone gives to, the balloons it is shared into, and the lever's clock.
-- Additive only. Number 0015 belongs to work going on alongside this.
CREATE TABLE IF NOT EXISTS "revel_chest" (
  "item_key" text PRIMARY KEY,
  "qty" bigint NOT NULL,
  CONSTRAINT "revel_chest_qty_ck" CHECK ("qty" > 0)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "revel_balloons" (
  "id" serial PRIMARY KEY,
  "contents" jsonb NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "revel_state" (
  "id" integer PRIMARY KEY,
  "last_party_at" timestamp with time zone
);
