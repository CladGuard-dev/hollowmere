-- The map was rebuilt: saved positions and farm patches from map 1 are moved when the character next logs in.
ALTER TABLE "characters" ADD COLUMN "world_version" integer NOT NULL DEFAULT 1;
