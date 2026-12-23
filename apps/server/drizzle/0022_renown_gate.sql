-- Records the day the 10-Renown gate first opens (engine/standing.ts). Additive only.
CREATE TABLE "renown_gate" (
	"id" integer PRIMARY KEY NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
