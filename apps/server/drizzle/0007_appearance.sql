-- Character creation: the character's chosen appearance, or null for the default look.
ALTER TABLE "characters" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
