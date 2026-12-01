// Schema: commissions
//
// Comissão do vendedor por cota vendida. Nasce quando o lead do Comercial (ou
// de um funil de vendas extra) é marcado como Ganho — uma por cota da ficha
// de adesão (sem ficha, uma só com o valor do lead). Reabrir o lead apaga as
// não pagas. Ver application/src/commissions/.
//
// O % mora na cota da ficha (lead_adhesion_quotas.commission_percent) e é
// espelhado aqui: o vendedor preenche, Dono/Supervisor confirma e marca paga.
// O valor (amount) é sempre % × crédito, calculado na aplicação.
//
// expected_pay_date é a PREVISÃO de pagamento (primeira sexta depois do Ganho,
// em Brasília) — o gestor pode remarcar.

import {
  bigint,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { leads } from './leads'
import { organizations } from './organizations'
import { users } from './users'

export const commissions = pgTable(
  'commissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    /** Lead do Comercial que foi ganho. */
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    /** 0-based — posição da cota na ficha (lead_adhesion_quotas.position - 1). */
    quotaPosition: integer('quota_position').notNull(),
    sellerUserId: uuid('seller_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    creditCents: bigint('credit_cents', { mode: 'number' }).notNull(),
    /** % da comissão (1.5 = 1,5%); null = vendedor ainda não informou. */
    percent: numeric('percent', { precision: 5, scale: 2 }),
    expectedPayDate: date('expected_pay_date', { mode: 'string' }).notNull(),
    // ESTIMATED | CONFIRMED | PAID
    status: text('status').notNull().default('ESTIMATED'),
    wonAt: timestamp('won_at', { withTimezone: true }).notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    confirmedByUserId: uuid('confirmed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    paidByUserId: uuid('paid_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('commissions_lead_quota_idx').on(table.leadId, table.quotaPosition),
    index('commissions_org_pay_date_idx').on(table.organizationId, table.expectedPayDate),
    index('commissions_seller_idx').on(table.sellerUserId),
  ],
)

export type DbCommission = typeof commissions.$inferSelect
