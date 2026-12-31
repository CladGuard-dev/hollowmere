-- Kinship Ledger and Ward List (engine/social.ts). Missives themselves are never stored.
CREATE TABLE IF NOT EXISTS "social_settings" (
	"account_id" integer PRIMARY KEY NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
	"privacy" text DEFAULT 'ON' NOT NULL,
	"split_chat" boolean DEFAULT true NOT NULL,
	"share_location" boolean DEFAULT false NOT NULL,
	"last_seen_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "social_links" (
	"account_id" integer NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
	"target_id" integer NOT NULL REFERENCES "accounts"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_links_account_id_target_id_pk" PRIMARY KEY("account_id","target_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "social_links_target_idx" ON "social_links" ("target_id");
