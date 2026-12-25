-- Report sorting. Additive only.
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "urgency" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "urgency_why" text;
