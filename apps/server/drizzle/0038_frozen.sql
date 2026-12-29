-- Stops a character trading or dropping while staff look into the account.
ALTER TABLE "characters" ADD COLUMN "frozen" boolean DEFAULT false NOT NULL;
