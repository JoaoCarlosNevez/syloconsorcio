-- LGPD: CPF do cliente criptografado (AES-256-GCM) + HMAC pra busca/duplicado.
-- A coluna "cpf" em texto puro fica até o backfill (encrypt-lead-cpfs.ts)
-- criptografar tudo; sai numa migration depois.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "cpf_encrypted" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "cpf_hash" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_org_cpf_hash_idx" ON "leads" USING btree ("organization_id","cpf_hash");
