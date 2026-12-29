-- The brewing skill is now Draughtcraft. Its old key, 'herblore', is named here only so that characters,
-- tasks and tales saved under it carry over with every point of experience. Nothing is deleted or reset.
INSERT INTO "character_skills" ("character_id", "skill", "xp")
  SELECT "character_id", 'draughtcraft', "xp" FROM "character_skills" WHERE "skill" = 'herblore'
  ON CONFLICT ("character_id", "skill") DO UPDATE SET "xp" = greatest("character_skills"."xp", excluded."xp");
--> statement-breakpoint
DELETE FROM "character_skills" WHERE "skill" = 'herblore';
--> statement-breakpoint
UPDATE "character_tasks" SET "skill" = 'draughtcraft', "text" = replace("text", 'Herblore', 'Draughtcraft') WHERE "skill" = 'herblore';
--> statement-breakpoint
UPDATE "character_tale_facts" SET "subject" = replace("subject", 'herblore', 'draughtcraft') WHERE "kind" = 'level' AND "subject" LIKE 'herblore %';
--> statement-breakpoint
UPDATE "character_tales" SET "body" = replace(replace("body", 'Herblore', 'Draughtcraft'), 'herblore', 'draughtcraft') WHERE "body" ILIKE '%herblore%';
