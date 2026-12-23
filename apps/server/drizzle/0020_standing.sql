-- The new-account limits arrive. Everyone who has already played is past them for good, including those who joined
-- since 0018. Additive only: nothing existing is changed or removed.
INSERT INTO "renown_gate_passes" ("account_id") SELECT DISTINCT "account_id" FROM "characters" ON CONFLICT DO NOTHING;
