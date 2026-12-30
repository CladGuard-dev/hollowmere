-- Every level now asks 2.5 times the experience (shared/xp.ts). What was earned is multiplied by the same, so no level moves.
UPDATE "character_skills" SET "xp" = LEAST("xp" * 5 / 2, 50000000);
