-- The last price each item traded at on the Exchange. Additive only.
CREATE TABLE IF NOT EXISTS "exchange_last_trade" (
  "item" text PRIMARY KEY NOT NULL,
  "price" integer NOT NULL,
  "via" text NOT NULL,
  "at" timestamp with time zone NOT NULL
);
