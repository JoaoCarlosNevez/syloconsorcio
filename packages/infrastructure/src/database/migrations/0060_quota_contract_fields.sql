-- Dados do contrato de cada cota (saem no e-mail da ficha pra administradora).
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "contract_number" text;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "contract_date" date;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "payment_date" date;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "paid_amount_cents" bigint;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "bid_cents" bigint;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "embedded_percent" numeric(5, 2);
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "own_resources_cents" bigint;
