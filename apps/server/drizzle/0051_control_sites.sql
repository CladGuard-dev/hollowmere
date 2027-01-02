-- Who holds each Deepwild site and what is in its vault (control/control.ts), so that a restart loses neither.
CREATE TABLE IF NOT EXISTS "control_sites" (
	"site" text PRIMARY KEY NOT NULL,
	"holder_id" integer REFERENCES "accounts"("id") ON DELETE set null,
	"holder_name" text,
	"vault" integer DEFAULT 0 NOT NULL
);
