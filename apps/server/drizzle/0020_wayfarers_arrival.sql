-- Characters that already exist are not sent through the starter courtyard: its deed (E00) is
-- marked finished for them, so its 1 Renown is not left out of their reach.
INSERT INTO "character_deeds" ("character_id", "deed", "step", "base", "done", "completed_at")
SELECT "id", 'E00', 13, 0, true, now() FROM "characters"
ON CONFLICT DO NOTHING;
