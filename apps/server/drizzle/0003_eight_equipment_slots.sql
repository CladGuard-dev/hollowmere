-- Equipment grew from 4 slots (weapon, head, body, shield) to 8 (weapon, head, body, legs, hands, feet, offhand, back).
-- The old shield slot (3) becomes the offhand slot (6).
UPDATE "item_slots" SET "slot" = 6 WHERE "container" = 'equipment' AND "slot" = 3;
