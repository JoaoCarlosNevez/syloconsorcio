-- Atribuição da venda, primeiro contato e motivos de perda (painel comercial).
--
-- won_by_user_id / won_value_cents: quem era o responsável e qual era o valor
-- NO MOMENTO do Ganho — a venda é de quem ganhou; reatribuir o lead depois não
-- move a venda. Backfill: leads já ganhos assumem o responsável e o valor atuais
-- (é o melhor que dá pra saber hoje).
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "won_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "won_value_cents" bigint;
--> statement-breakpoint
UPDATE "leads"
SET "won_by_user_id" = "assigned_user_id", "won_value_cents" = "value_cents"
WHERE "won_at" IS NOT NULL AND "won_by_user_id" IS NULL AND "won_value_cents" IS NULL;
--> statement-breakpoint
-- first_contact_at: o primeiro de (tarefa concluída do lead, comentário no lead,
-- saída da primeira etapa do funil). null = nunca contatado.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "first_contact_at" timestamp with time zone;
--> statement-breakpoint
-- Backfill. A saída da primeira etapa vem do log de atividades
-- (lead.stage_changed). Aproximação pros leads cuja mudança de etapa é anterior
-- ao log: se o lead hoje NÃO está na primeira etapa do funil, conta o
-- stage_changed_at (a última mudança de etapa — pode ser posterior à primeira
-- saída, e é a data de criação se o lead já nasceu fora da primeira etapa).
UPDATE "leads" AS l
SET "first_contact_at" = LEAST(
  (SELECT min(t."completed_at") FROM "tasks" t
    WHERE t."lead_id" = l."id" AND t."completed_at" IS NOT NULL),
  (SELECT min(c."created_at") FROM "lead_comments" c WHERE c."lead_id" = l."id"),
  (SELECT min(a."created_at") FROM "activity_log" a
    WHERE a."entity_type" = 'lead' AND a."entity_id" = l."id"
      AND a."action" = 'lead.stage_changed'),
  CASE
    WHEN l."stage_id" <> (
      SELECT s."id" FROM "funnel_stages" s
      WHERE s."funnel_id" = l."funnel_id"
      ORDER BY s."position" ASC
      LIMIT 1
    ) THEN l."stage_changed_at"
  END
)
WHERE l."first_contact_at" IS NULL;
--> statement-breakpoint
-- Motivos de perda: lista fixa definida pelo Dono em Configurações. "Outro"
-- (texto livre no modal de perda) é sempre oferecido e não fica na lista.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "lost_reasons" text[] DEFAULT '{"Preço","Sem crédito aprovado","Escolheu concorrente","Desistiu","Sem retorno"}' NOT NULL;
--> statement-breakpoint
-- Índices das consultas do painel (vendas, perdas e entradas por período;
-- tarefas concluídas por período).
CREATE INDEX IF NOT EXISTS "leads_org_won_at_idx" ON "leads" USING btree ("organization_id","won_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_org_lost_at_idx" ON "leads" USING btree ("organization_id","lost_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "leads_org_created_at_idx" ON "leads" USING btree ("organization_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tasks_org_completed_at_idx" ON "tasks" USING btree ("organization_id","completed_at");
