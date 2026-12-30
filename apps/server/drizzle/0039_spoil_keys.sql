CREATE TABLE "loot_keys" (
	"id" integer PRIMARY KEY NOT NULL,
	"owner_character_id" integer NOT NULL,
	"victim_character_id" integer NOT NULL,
	"items" jsonb NOT NULL,
	"value" bigint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
