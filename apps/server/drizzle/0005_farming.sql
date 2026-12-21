-- Farming: what each character has growing in each patch (per-player patches).
CREATE TABLE "character_patches" (
  "character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE CASCADE,
  "patch" integer NOT NULL,
  "crop" text NOT NULL,
  "planted_at" timestamp with time zone NOT NULL,
  "ready_at" timestamp with time zone NOT NULL,
  CONSTRAINT "character_patches_character_id_patch_pk" PRIMARY KEY ("character_id", "patch")
);
