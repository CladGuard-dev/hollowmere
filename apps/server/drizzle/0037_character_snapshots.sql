-- One copy a day of what each character has, for staff to put back what was lost.
CREATE TABLE "character_snapshots" (
	"character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
	"day" text NOT NULL,
	"items" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "character_snapshots_character_id_day_pk" PRIMARY KEY("character_id","day")
);
