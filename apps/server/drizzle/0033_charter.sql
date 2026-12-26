-- The Wyrdmere Charter (engine/charter.ts). Additive only.
CREATE TABLE "account_charter" (
	"account_id" integer PRIMARY KEY NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
	"until" timestamp with time zone,
	"kept" jsonb
);
--> statement-breakpoint
CREATE TABLE "charter_grants" (
	"ref" text PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
	"days" integer NOT NULL,
	"source" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "charter_grants_account_idx" ON "charter_grants" ("account_id");
--> statement-breakpoint
CREATE TABLE "charter_launch" (
	"id" integer PRIMARY KEY NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Charter members have 1,200 bank places (packages/shared/src/charter.ts).
ALTER TABLE "item_slots" DROP CONSTRAINT "item_slots_slot_ck";
--> statement-breakpoint
ALTER TABLE "item_slots" ADD CONSTRAINT "item_slots_slot_ck" CHECK ("slot" >= 0 AND "slot" < 1200);
