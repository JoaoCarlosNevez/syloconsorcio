// Schema: leads
//
// funnelId/stageId apontam pro funil/estágio (dinâmicos, customizáveis por
// organização — ver schema/funnels.ts e funnel-stages.ts) em que o lead está.
// valueCents guarda o valor da cota em centavos — nunca ponto flutuante para dinheiro.
// stageChangedAt é atualizado sempre que `stageId` muda, e alimenta métricas de
// tempo-na-etapa; o histórico de responsável fica em lead_assignment_history.
// lostAt marca "Perdido" e wonAt marca "Ganho" — ambos independentes do
// estágio: null enquanto o lead está ativo/aberto. Nenhum dos dois muda
// `stageId` (reabrir um lead ganho/perdido não move ele de estágio).

import { bigint, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { funnelStages } from './funnel-stages'
import { funnels } from './funnels'
import { organizations } from './organizations'
import { users } from './users'

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    segment: text('segment').notNull(),
    valueCents: integer('value_cents').notNull(),
    quotaCount: integer('quota_count').notNull().default(1),
    source: text('source').notNull(),
    // Funil e estágio — dinâmicos, definidos por organização em Configurações
    // (ver packages/application/src/ports/funnel.repository.ts). Todo lead
    // pertence a exatamente um funil, num estágio desse funil.
    funnelId: uuid('funnel_id')
      .notNull()
      .references(() => funnels.id),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => funnelStages.id),
    assignedUserId: uuid('assigned_user_id').references(() => users.id),
    // Cliente: o lead original de uma venda. As cópias que o Ganho cria no ADM e
    // no Pós-venda (e cada cota de uma venda com várias) apontam pro lead de
    // origem, então tudo que é "do cliente" (ex: a conversa do chat interno)
    // segue o cliente entre os funis. null = o próprio lead é a origem; a chave
    // do cliente é coalesce(client_id, id). Sem FK de propósito: apagar o lead
    // original não pode apagar nem bloquear as cópias.
    clientId: uuid('client_id'),
    stageChangedAt: timestamp('stage_changed_at', { withTimezone: true }).defaultNow().notNull(),
    lostAt: timestamp('lost_at', { withTimezone: true }),
    // Por que o lead foi perdido — texto livre, obrigatório ao marcar Perdido
    // (UpdateLeadUseCase); limpo ao reabrir. Null nos perdidos antigos.
    lostReason: text('lost_reason'),
    // Marca "Ganho" — simétrico a lostAt, desacoplado do estágio (ver plano de
    // funis). Null enquanto o lead não foi ganho.
    wonAt: timestamp('won_at', { withTimezone: true }),
    // A venda é de quem era o responsável NO MOMENTO do Ganho, pelo valor
    // daquele momento — reatribuir ou editar o lead depois não move a venda
    // (painel, metas e ranking contam por estes dois). Gravados só na
    // transição pra Ganho e limpos ao reabrir (DrizzleLeadRepository.update).
    wonByUserId: uuid('won_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    wonValueCents: bigint('won_value_cents', { mode: 'number' }),
    // Primeiro contato: o primeiro de (tarefa do lead concluída, comentário no
    // lead, saída da primeira etapa do funil) — gravado pela camada de
    // aplicação só se ainda for null. null = nunca contatado.
    firstContactAt: timestamp('first_contact_at', { withTimezone: true }),
    // Tags livres (ex: "Quente", "Frio") — um lead pode ter várias ao mesmo
    // tempo, diferente de segment/source. Vêm de organizations.leadTags, mas
    // não são validadas contra essa lista no banco (só sugeridas na UI).
    tags: text('tags').array().notNull().default([]),
    notes: text('notes'),
    // Dados de qualificação do cliente (não do negócio) — compartilhados por
    // todas as propostas/simulações desse lead, por isso ficam aqui e não em
    // lead_proposals. Todos opcionais/nulos até o vendedor preencher a ficha.
    profession: text('profession'),
    incomeCents: integer('income_cents'),
    maritalStatus: text('marital_status'),
    // LEGADO: CPF em texto puro. Só lido como fallback até o backfill
    // (scripts/encrypt-lead-cpfs.ts) criptografar tudo; depois sai do banco.
    cpf: text('cpf'),
    // CPF criptografado (AES-256-GCM, ver crypto/cpf-cipher.ts) — pra mostrar.
    cpfEncrypted: text('cpf_encrypted'),
    // HMAC-SHA256 dos dígitos (chave secreta) — pra achar o mesmo CPF sem abrir.
    cpfHash: text('cpf_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('leads_client_id_idx').on(table.clientId),
    index('leads_org_won_at_idx').on(table.organizationId, table.wonAt),
    index('leads_org_lost_at_idx').on(table.organizationId, table.lostAt),
    index('leads_org_created_at_idx').on(table.organizationId, table.createdAt),
    index('leads_org_cpf_hash_idx').on(table.organizationId, table.cpfHash),
  ],
)

export type DbLead = typeof leads.$inferSelect
export type NewDbLead = typeof leads.$inferInsert
