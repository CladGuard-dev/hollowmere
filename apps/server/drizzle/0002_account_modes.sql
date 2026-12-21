CREATE TYPE "public"."character_mode" AS ENUM('wayfarer', 'lone_hearth', 'emberbound');--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "mode" character_mode DEFAULT 'wayfarer' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "ember_out_at" timestamp with time zone;