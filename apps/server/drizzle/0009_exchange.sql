-- Grand Trade Exchange player listings: escrowed items for sale, and sellers' uncollected coins.
CREATE TABLE IF NOT EXISTS "exchange_listings" (
  "id" serial PRIMARY KEY,
  "seller_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "seller_name" text NOT NULL,
  "item" text NOT NULL,
  "qty" integer NOT NULL CHECK ("qty" > 0),
  "price" integer NOT NULL CHECK ("price" > 0),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "exchange_accounts" (
  "character_id" integer PRIMARY KEY REFERENCES "characters"("id") ON DELETE CASCADE,
  "pending" integer NOT NULL DEFAULT 0 CHECK ("pending" >= 0)
);
CREATE INDEX IF NOT EXISTS "exchange_listings_seller_idx" ON "exchange_listings" ("seller_id");
