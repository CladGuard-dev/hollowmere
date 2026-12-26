-- Charter payments (site/charter-routes.ts, engine/payments.ts). Additive only.
CREATE TABLE "charter_purchases" (
	"ref" text PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"product" text NOT NULL,
	"days" integer NOT NULL,
	"payment_intent" text,
	"status" text DEFAULT 'paid' NOT NULL,
	"short" boolean DEFAULT false NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "charter_purchases_account_idx" ON "charter_purchases" ("account_id");
--> statement-breakpoint
CREATE INDEX "charter_purchases_intent_idx" ON "charter_purchases" ("payment_intent");
--> statement-breakpoint
CREATE TABLE "charter_subscriptions" (
	"subscription" text PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"customer" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX "charter_subscriptions_account_idx" ON "charter_subscriptions" ("account_id");
