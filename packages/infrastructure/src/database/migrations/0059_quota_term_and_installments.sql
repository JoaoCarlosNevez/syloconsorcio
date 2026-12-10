-- Prazo (meses) e parcelas em faixas de cada cota da ficha de adesão.
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "term_months" integer;
--> statement-breakpoint
ALTER TABLE "lead_adhesion_quotas" ADD COLUMN IF NOT EXISTS "installments" jsonb DEFAULT '[]'::jsonb NOT NULL;
