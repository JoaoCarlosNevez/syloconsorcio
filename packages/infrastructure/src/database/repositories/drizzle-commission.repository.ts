// DrizzleCommissionRepository — implementação concreta de ICommissionRepository.
//
// ADR-02: Drizzle é o único ORM. Seleção explícita de colunas (AGENTS.md §10).
// A administradora/grupo da cota vêm da ficha atual (LEFT JOIN em
// lead_adhesion_quotas pela posição — lá é 1-based, aqui 0-based).

import type {
  CommissionChanges,
  CommissionFilter,
  CommissionRecord,
  CommissionSeller,
  CommissionStatus,
  ICommissionRepository,
  NewCommission,
} from '@sylocrm/application'
import { type SQL, and, desc, eq, gte, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm'
import type { Database } from '../client'
import { commissions, leadAdhesionQuotas, leads, organizations, users } from '../schema'
import { percentFromDb, percentToDb } from './drizzle-lead-adhesion.repository'

const COLUMNS = {
  id: commissions.id,
  organizationId: commissions.organizationId,
  organizationName: organizations.name,
  leadId: commissions.leadId,
  leadName: leads.name,
  quotaPosition: commissions.quotaPosition,
  quotaAdministrator: leadAdhesionQuotas.administrator,
  quotaGroupCode: leadAdhesionQuotas.groupCode,
  sellerUserId: commissions.sellerUserId,
  sellerName: users.name,
  sellerEmail: users.email,
  creditCents: commissions.creditCents,
  percent: commissions.percent,
  expectedPayDate: commissions.expectedPayDate,
  status: commissions.status,
  wonAt: commissions.wonAt,
  confirmedAt: commissions.confirmedAt,
  paidAt: commissions.paidAt,
} as const

interface Row {
  id: string
  organizationId: string
  organizationName: string
  leadId: string
  leadName: string
  quotaPosition: number
  quotaAdministrator: string | null
  quotaGroupCode: string | null
  sellerUserId: string
  sellerName: string | null
  sellerEmail: string
  creditCents: number
  percent: string | null
  expectedPayDate: string
  status: string
  wonAt: Date
  confirmedAt: Date | null
  paidAt: Date | null
}

function toRecord(row: Row): CommissionRecord {
  const { sellerEmail, ...rest } = row
  return {
    ...rest,
    sellerName: row.sellerName ?? sellerEmail,
    percent: percentFromDb(row.percent),
    status: row.status as CommissionStatus,
  }
}

export class DrizzleCommissionRepository implements ICommissionRepository {
  constructor(private readonly db: Database) {}

  private async select(where: SQL | undefined): Promise<CommissionRecord[]> {
    const rows = await this.db
      .select(COLUMNS)
      .from(commissions)
      .innerJoin(leads, eq(leads.id, commissions.leadId))
      .innerJoin(organizations, eq(organizations.id, commissions.organizationId))
      .innerJoin(users, eq(users.id, commissions.sellerUserId))
      .leftJoin(
        leadAdhesionQuotas,
        and(
          eq(leadAdhesionQuotas.leadId, commissions.leadId),
          eq(leadAdhesionQuotas.position, sql`${commissions.quotaPosition} + 1`),
        ),
      )
      .where(where)
      .orderBy(
        desc(commissions.expectedPayDate),
        desc(commissions.wonAt),
        commissions.quotaPosition,
      )
    return rows.map(toRecord)
  }

  listByLead(leadId: string): Promise<CommissionRecord[]> {
    return this.select(eq(commissions.leadId, leadId)).then((rows) =>
      rows.sort((a, b) => a.quotaPosition - b.quotaPosition),
    )
  }

  async createMany(items: readonly NewCommission[]): Promise<void> {
    if (items.length === 0) return
    await this.db
      .insert(commissions)
      .values(items.map((item) => ({ ...item, percent: percentToDb(item.percent) })))
      .onConflictDoNothing({ target: [commissions.leadId, commissions.quotaPosition] })
  }

  async findById(id: string, organizationIds: readonly string[]): Promise<CommissionRecord | null> {
    if (organizationIds.length === 0) return null
    const rows = await this.select(
      and(eq(commissions.id, id), inArray(commissions.organizationId, [...organizationIds])),
    )
    return rows[0] ?? null
  }

  async update(
    id: string,
    organizationId: string,
    changes: CommissionChanges,
  ): Promise<CommissionRecord | null> {
    const { percent, ...rest } = changes
    const updated = await this.db
      .update(commissions)
      .set({
        ...rest,
        ...(percent !== undefined ? { percent: percentToDb(percent) } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(commissions.id, id), eq(commissions.organizationId, organizationId)))
      .returning({ id: commissions.id })
    if (updated.length === 0) return null
    return this.findById(id, [organizationId])
  }

  async deleteUnpaid(leadId: string, positions?: readonly number[]): Promise<number> {
    const where = positions
      ? and(
          eq(commissions.leadId, leadId),
          inArray(commissions.quotaPosition, [...positions]),
          eq(commissions.status, 'ESTIMATED'),
        )
      : and(eq(commissions.leadId, leadId), ne(commissions.status, 'PAID'))
    const removed = await this.db.delete(commissions).where(where).returning({ id: commissions.id })
    return removed.length
  }

  list(filter: CommissionFilter): Promise<CommissionRecord[]> {
    if (filter.organizationIds.length === 0) return Promise.resolve([])
    const conditions: (SQL | undefined)[] = [
      inArray(commissions.organizationId, [...filter.organizationIds]),
    ]
    if (filter.sellerUserIds) {
      if (filter.sellerUserIds.length === 0) return Promise.resolve([])
      conditions.push(inArray(commissions.sellerUserId, [...filter.sellerUserIds]))
    }
    if (filter.status) conditions.push(eq(commissions.status, filter.status))
    if (filter.payDateFrom) conditions.push(gte(commissions.expectedPayDate, filter.payDateFrom))
    if (filter.payDateTo) conditions.push(lte(commissions.expectedPayDate, filter.payDateTo))
    if (filter.unpaidOrPaidSince) {
      conditions.push(
        or(
          ne(commissions.status, 'PAID'),
          and(isNotNull(commissions.paidAt), gte(commissions.paidAt, filter.unpaidOrPaidSince)),
        ),
      )
    }
    return this.select(and(...conditions))
  }

  listUnpaidDueBy(payDate: string): Promise<CommissionRecord[]> {
    return this.select(
      and(ne(commissions.status, 'PAID'), lte(commissions.expectedPayDate, payDate)),
    )
  }

  async listSellers(organizationIds: readonly string[]): Promise<CommissionSeller[]> {
    if (organizationIds.length === 0) return []
    const rows = await this.db
      .selectDistinct({ id: users.id, name: users.name, email: users.email })
      .from(commissions)
      .innerJoin(users, eq(users.id, commissions.sellerUserId))
      .where(inArray(commissions.organizationId, [...organizationIds]))
    return rows.map((row) => ({ id: row.id, name: row.name ?? row.email }))
  }

  async setQuotaPercent(
    leadId: string,
    quotaPosition: number,
    percent: number | null,
  ): Promise<void> {
    await this.db
      .update(leadAdhesionQuotas)
      .set({ commissionPercent: percentToDb(percent) })
      .where(
        and(
          eq(leadAdhesionQuotas.leadId, leadId),
          eq(leadAdhesionQuotas.position, quotaPosition + 1),
        ),
      )
  }
}
