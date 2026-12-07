// Schema: upline_commissions
//
// Comissões "de cima" da venda, por cota: a do Supervisor do vendedor e a da
// Representação (do Dono). Nascem junto com a do vendedor (tabela
// commissions) no Ganho do Comercial; reabrir o lead apaga as não pagas.
//
// Ficam numa tabela separada de commissions de propósito: o índice único de
// commissions (lead + cota) continua valendo pra API antiga, que divide o
// banco com a nova durante o deploy.
//
// O % NÃO mora na ficha: o Supervisor informa o dele e o Dono o da
// Representação, em Minhas comissões. Valor = % × crédito (na aplicação).
// Status igual à do vendedor: ESTIMATED | CONFIRMED | PAID ("recebida", na
// da Representação).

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

export const uplineCommissions = pgTable(
  'upline_commissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    /** 0-based — posição da cota na ficha (lead_adhesion_quotas.position - 1). */
    quotaPosition: integer('quota_position').notNull(),
    // SUPERVISOR | REPRESENTATION
    kind: text('kind').notNull(),
    /** Quem recebe: o Supervisor do vendedor; null na da Representação. */
    beneficiaryUserId: uuid('beneficiary_user_id').references(() => users.id, {
      onDelete: 'cascade',
    }),
    /** Vendedor da venda (pra mostrar e filtrar). */
    sellerUserId: uuid('seller_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    creditCents: bigint('credit_cents', { mode: 'number' }).notNull(),
    /** % da comissão (1.5 = 1,5%); null = ainda não informado. */
    percent: numeric('percent', { precision: 5, scale: 2 }),
    expectedPayDate: date('expected_pay_date', { mode: 'string' }).notNull(),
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
    uniqueIndex('upline_commissions_lead_quota_kind_idx').on(
      table.leadId,
      table.quotaPosition,
      table.kind,
    ),
    index('upline_commissions_org_pay_date_idx').on(table.organizationId, table.expectedPayDate),
    index('upline_commissions_beneficiary_idx').on(table.beneficiaryUserId),
  ],
)

export type DbUplineCommission = typeof uplineCommissions.$inferSelect
