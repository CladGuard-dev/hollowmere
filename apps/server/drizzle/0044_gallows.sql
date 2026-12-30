-- Gallows Run: each rider's best time in each week, with the reins that rode it.
CREATE TABLE IF NOT EXISTS "gallows_runs" (
	"week" text NOT NULL,
	"version" integer NOT NULL,
	"character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"ms" integer NOT NULL,
	"mount" text NOT NULL,
	"trail" text NOT NULL,
	"reins" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallows_runs_pk" PRIMARY KEY("week","version","character_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gallows_runs_board" ON "gallows_runs" ("week","version","ms");
