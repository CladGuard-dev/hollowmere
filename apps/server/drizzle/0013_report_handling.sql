ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "category" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "note" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "evidence" jsonb;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "handled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "handled_by" integer REFERENCES "accounts"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "handled_by_name" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reports_open_idx" ON "reports" ("id") WHERE "handled_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reports_reporter_target_idx" ON "reports" ("reporter_id","target_id");
