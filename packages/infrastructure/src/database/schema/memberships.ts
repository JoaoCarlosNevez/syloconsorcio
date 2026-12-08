// Schema: organization_memberships
//
// Entidade central de autorização (ADR-05).
// Role está no membership — não no usuário global.
// O mesmo usuário pode ter roles diferentes em organizações diferentes.
//
// Constraint UNIQUE (user_id, organization_id): um usuário não pode ter
// dois memberships na mesma organização.

import { bigint, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { organizations } from './organizations'
import { users } from './users'

export const membershipStatusEnum = pgEnum('membership_status', ['ACTIVE', 'INVITED', 'SUSPENDED'])

export const roleEnum = pgEnum('role', ['ADMIN', 'MANAGER', 'BACKOFFICE', 'SELLER'])

// Patente do membro (ver MemberTier em @sylocrm/domain), da mais baixa pra
// mais alta.
export const memberTierEnum = pgEnum('member_tier', [
  'bronze',
  'prata',
  'ouro',
  'platina',
  'diamante',
])

export const organizationMemberships = pgTable(
  'organization_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    role: roleEnum('role').notNull(),
    status: membershipStatusEnum('status').notNull().default('ACTIVE'),
    // Meta de vendas do membro nesta organização, em valor de crédito
    // (centavos). null = sem meta definida. bigint porque metas somadas de
    // crédito de consórcio passam fácil do teto de integer (~R$ 21 mi).
    salesGoalCents: bigint('sales_goal_cents', { mode: 'number' }),
    // Meta pessoal do mês, definida pelo próprio membro no Perfil — objetivo
    // dele, independente (e muitas vezes maior) da meta acima, que é definida
    // pelo gestor e compõe a Meta da Representação. Centavos; null = sem meta.
    personalGoalCents: bigint('personal_goal_cents', { mode: 'number' }),
    // Patente do membro nesta organização, definida pelo gestor em
    // Configurações → Equipe. Todo mundo começa em Bronze.
    // null = "Sem nível" (sem anel colorido nem selo). Quem entra começa em Bronze.
    tier: memberTierEnum('tier').default('bronze'),
    // Supervisor do Vendedor nesta organização (Configurações → Equipe, só o
    // Dono define). O time de um Supervisor = os Vendedores que apontam pra
    // ele; o Supervisor com time só enxerga os leads e tarefas do time (ver
    // lead-scope.ts). null = sem supervisor. Limpo quando um dos dois muda de
    // papel ou sai da organização (ver clearSupervisorLinks).
    supervisorUserId: uuid('supervisor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    // Setores do membro nesta organização (MemberSector em @sylocrm/domain:
    // 'vendas', 'adm', 'pos_venda'), definidos em Configurações → Equipe.
    // Recebem as tarefas mandadas pro setor e acompanham a conversa dos
    // clientes que estão no ADM/Pós-venda. Nasce pelo papel
    // (defaultSectorsForRole).
    sectors: text('sectors').array().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [unique().on(table.userId, table.organizationId)],
)

export type DbMembership = typeof organizationMemberships.$inferSelect
export type NewDbMembership = typeof organizationMemberships.$inferInsert
