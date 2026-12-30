-- The Ashen Crucible: the Phantom Vault (who is over the water, and where to bring them back to) and the arena's settings.
CREATE TABLE IF NOT EXISTS "phantom_vault" (
	"character_id" integer PRIMARY KEY NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crucible_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" integer NOT NULL
);
