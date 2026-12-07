-- Anexos livres da ficha: vários por lead, cada um com nome. Sai o índice
-- único (lead, tipo) do checklist antigo. A API antiga, que apaga pelo tipo e
-- insere, segue funcionando sem ele.
DROP INDEX IF EXISTS "lead_adhesion_documents_lead_kind_idx";--> statement-breakpoint
ALTER TABLE "lead_adhesion_documents" ADD COLUMN IF NOT EXISTS "name" text;
