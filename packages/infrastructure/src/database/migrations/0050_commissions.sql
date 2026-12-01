CREATE TABLE IF NOT EXISTS "commissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	"lead_id" uuid NOT NULL REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action,
	"quota_position" integer NOT NULL,
	"seller_user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
	"credit_cents" bigint NOT NULL,
	"percent" numeric(5, 2),
	"expected_pay_date" date NOT NULL,
	"status" text DEFAULT 'ESTIMATED' NOT NULL,
	"won_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"confirmed_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	"paid_at" timestamp with time zone,
	"paid_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "commission_percent" numeric(5, 2);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commissions_lead_quota_idx" ON "commissions" USING btree ("lead_id","quota_position");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commissions_org_pay_date_idx" ON "commissions" USING btree ("organization_id","expected_pay_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commissions_seller_idx" ON "commissions" USING btree ("seller_user_id");
--> statement-breakpoint
-- Acesso só pela API (service role) — mesma regra das outras tabelas.
ALTER TABLE "commissions" ENABLE ROW LEVEL SECURITY;
