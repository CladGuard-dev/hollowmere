-- Where each character's things came from and went to, for staff to look into.
CREATE TABLE "item_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"character_id" integer NOT NULL REFERENCES "characters"("id") ON DELETE cascade,
	"item_key" text NOT NULL,
	"delta" bigint NOT NULL,
	"gain" boolean NOT NULL,
	"reason" text NOT NULL,
	"other_account_id" integer DEFAULT 0 NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "item_history_line_uq" ON "item_history" USING btree ("character_id","hour","item_key","reason","other_account_id","gain");--> statement-breakpoint
CREATE INDEX "item_history_character_idx" ON "item_history" USING btree ("character_id","at");--> statement-breakpoint
CREATE INDEX "item_history_other_idx" ON "item_history" USING btree ("other_account_id","at");--> statement-breakpoint
CREATE INDEX "item_history_at_idx" ON "item_history" USING btree ("at");
