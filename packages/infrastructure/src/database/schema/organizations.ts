// Schema: organizations
//
// Hierarquia: INCORPORADORA → MASTER → REPRESENTACAO
// REPRESENTACAO com parent_organization_id = null é independente.

import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { bigint, boolean, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const organizationTypeEnum = pgEnum('organization_type', [
  'INCORPORADORA',
  'MASTER',
  'REPRESENTACAO',
])

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  type: organizationTypeEnum('type').notNull(),
  parentOrganizationId: uuid('parent_organization_id').references(
    // Self-referential FK — AnyPgColumn is the correct return type for Drizzle
    (): AnyPgColumn => organizations.id,
  ),
  // Identidade visual (AGENTS.md §11): por padrão toda Representação usa a
  // marca Sylo. Só organizações White Label podem definir um ícone próprio —
  // ver branding.iconUrl, só respeitado pelo frontend quando isWhiteLabel=true.
  isWhiteLabel: boolean('is_white_label').notNull().default(false),
  // Plano base: marcado pelo Super Admin, a organização só usa o ADM (o
  // Kanban do administrativo, com clientes criados direto nele) + Início,
  // Configurações e Ajuda — Comercial, Pós-venda, Tarefas, Chat, Comissões e
  // Ranking somem do app.
  isBasePlan: boolean('is_base_plan').notNull().default(false),
  branding: jsonb('branding'),
  // Dados cadastrais — editáveis pelo ADMIN da própria Representação em
  // Configurações > Organização (ver apps/api/src/routes/organization-settings.route.ts).
  cnpj: text('cnpj'),
  phone: text('phone'),
  website: text('website'),
  // Tipos de crédito/segmento que esta organização trabalha (ex: "Imobiliário",
  // "Auto", "Pesado") — configurados em Configurações > Organização e usados
  // pra popular o campo Segmento na criação de lead (não é mais texto livre).
  // Toda organização nova já nasce com estes 3 — decisão de produto, editável
  // depois pelo ADMIN.
  leadSegments: text('lead_segments').array().notNull().default(['Imobiliário', 'Auto', 'Pesado']),
  // Origens de lead — mesmo mecanismo do leadSegments, populando o campo
  // Origem na criação de lead. Toda organização nova já nasce com estas 3.
  leadSources: text('lead_sources')
    .array()
    .notNull()
    .default(['Facebook', 'Prospecção Ativa', 'Indicação']),
  // Tags livres pra classificar leads (ex: "Quente", "Frio") — diferente de
  // segment/source (um valor só por lead), um lead pode ter várias tags ao
  // mesmo tempo. Ver leads.tags. Usado pra popular o filtro "Todas as tags"
  // e o editor de tags no Kanban.
  leadTags: text('lead_tags').array().notNull().default(['Quente', 'Frio']),
  // Motivos de perda — lista fixa definida pelo Dono em Configurações e
  // oferecida no modal de Perdido. "Outro" (com texto livre) é sempre
  // oferecido à parte e nunca fica na lista (ver lost-reasons.ts).
  lostReasons: text('lost_reasons')
    .array()
    .notNull()
    .default(['Preço', 'Sem crédito aprovado', 'Escolheu concorrente', 'Desistiu', 'Sem retorno']),
  // Meta de vendas mensal da organização, em centavos de crédito — definida
  // pelo ADMIN em Configurações > Organização e exibida no card "Meta da
  // Representação" do início. null = sem meta (o card cai na soma das metas
  // dos membros definidas em Configurações > Equipe).
  salesGoalCents: bigint('sales_goal_cents', { mode: 'number' }),
  // E-mails da equipe que vão em cópia em toda ficha de adesão enviada pra
  // administradora (ex: cadastro@ da própria Representação) — definidos pelo
  // ADMIN em Configurações > Organização. Vazio = só quem enviou recebe cópia.
  adhesionCcEmails: text('adhesion_cc_emails').array().notNull().default([]),
  // Arquivada pelo Super Admin: ninguém entra mais (some da troca de empresa,
  // webhook recusa, rotinas automáticas ignoram), mas nada é apagado —
  // restaurar é só voltar pra null.
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export type DbOrganization = typeof organizations.$inferSelect
export type NewDbOrganization = typeof organizations.$inferInsert
