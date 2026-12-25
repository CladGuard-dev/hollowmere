-- Daily errands. Additive only.
CREATE TABLE IF NOT EXISTS "daily_errands" (
  "day" text NOT NULL,
  "slot" integer NOT NULL,
  "item" text NOT NULL,
  "home" text NOT NULL,
  "story" text NOT NULL,
  "ai" boolean DEFAULT false NOT NULL,
  CONSTRAINT "daily_errands_day_slot_pk" PRIMARY KEY("day","slot")
);
