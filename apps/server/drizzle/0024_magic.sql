CREATE TABLE "character_magic" (
	"character_id" integer PRIMARY KEY NOT NULL,
	"spell" smallint DEFAULT 0 NOT NULL,
	"focus" smallint,
	"sigils" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"wick" text,
	"wick_ticks" integer DEFAULT 0 NOT NULL,
	"vial" text,
	"vial_ticks" integer DEFAULT 0 NOT NULL,
	"home_ready_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "character_magic" ADD CONSTRAINT "character_magic_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;
