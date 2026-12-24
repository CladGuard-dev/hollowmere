-- What a restart used to lose: things on the ground and the brokers' shelves. Additive only.
CREATE TABLE IF NOT EXISTS "saved_ground" (
  "id" serial PRIMARY KEY NOT NULL,
  "item" text NOT NULL,
  "qty" bigint NOT NULL,
  "x" integer NOT NULL,
  "y" integer NOT NULL,
  "owner" integer NOT NULL,
  "kept" integer,
  "public_in" integer,
  "gone_in" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "broker_state" (
  "item" text PRIMARY KEY NOT NULL,
  "stock" bigint NOT NULL,
  "drift" double precision NOT NULL
);
