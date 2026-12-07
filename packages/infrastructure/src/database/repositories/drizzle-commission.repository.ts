// DrizzleCommissionRepository — implementação concreta de ICommissionRepository.
//
// ADR-02: Drizzle é o único ORM. Seleção explícita de colunas (AGENTS.md §10).
// Dois níveis de armazenamento:
//   - commissions: a do vendedor (SELLER) — o % espelha a ficha;
//   - upline_commissions: a do Supervisor (SUPERVISOR) e a da Representação
//     (REPRESENTATION). Tabela separada pra não mexer no índice único de
//     commissions, que a API antiga ainda usa no mesmo banco.
// A administradora/grupo da cota vêm da ficha atual (LEFT JOIN em
// lead_adhesion_quotas pela posição — lá é 1-based, aqui 0-based).

import type {
  CommissionChanges,
  CommissionFilter,
  CommissionKind,
  CommissionRecord,
  CommissionSeller,
  CommissionStatus,
  ICommissionRepository,
  NewCommission,
} from '@sylocrm/application'
import { type SQL, and, eq, gte, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Database } from '../client'
import {
  commissions,
  leadAdhesionQuotas,
  leads,
  organizationMemberships,
  organizations,
  uplineCommissions,
  users,
} from '../schema'
import { percentFromDb, percentToDb } from './drizzle-lead-adhesion.repository'

const UPLINE_KINDS: readonly CommissionKind[] = ['SUPERVISOR', 'REPRESENTATION']
const KIND_ORDER: Record<CommissionKind, number> = { SELLER: 0, SUPERVISOR: 1, REPRESENTATION: 2 }

const sellers = alias(users, 'seller')
const beneficiaries = alias(users, 'beneficiary')

const SELLER_COLUMNS = {
  id: commissions.id,
  organizationId: commissions.organizationId,
  organizationName: organizations.name,
  leadId: commissions.leadId,
  leadName: leads.name,
  quotaPosition: commissions.quotaPosition,
  quotaAdministrator: leadAdhesionQuotas.administrator,
  quotaGroupCode: leadAdhesionQuotas.groupCode,
  sellerUserId: commissions.sellerUserId,
  sellerName: sellers.name,
  sellerEmail: sellers.email,
  creditCents: commissions.creditCents,
  percent: commissions.percent,
  expectedPayDate: commissions.expectedPayDate,
  status: commissions.status,
  wonAt: commissions.wonAt,
  confirmedAt: commissions.confirmedAt,
  paidAt: commissions.paidAt,
} as const

const UPLINE_COLUMNS = {
  id: uplineCommissions.id,
  organizationId: uplineCommissions.organizationId,
  organizationName: organizations.name,
  leadId: uplineCommissions.leadId,
  leadName: leads.name,
  quotaPosition: uplineCommissions.quotaPosition,
  quotaAdministrator: leadAdhesionQuotas.administrator,
  quotaGroupCode: leadAdhesionQuotas.groupCode,
  kind: uplineCommissions.kind,
  beneficiaryUserId: uplineCommissions.beneficiaryUserId,
  beneficiaryName: beneficiaries.name,
  beneficiaryEmail: beneficiaries.email,
  sellerUserId: uplineCommissions.sellerUserId,
  sellerName: sellers.name,
  sellerEmail: sellers.email,
  creditCents: uplineCommissions.creditCents,
  percent: uplineCommissions.percent,
  expectedPayDate: uplineCommissions.expectedPayDate,
  status: uplineCommissions.status,
  wonAt: uplineCommissions.wonAt,
  confirmedAt: uplineCommissions.confirmedAt,
  paidAt: uplineCommissions.paidAt,
} as const

interface BaseRow {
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

interface UplineRow extends BaseRow {
  kind: string
  beneficiaryUserId: string | null
  beneficiaryName: string | null
  beneficiaryEmail: string | null
}

function sellerRecord(row: BaseRow): CommissionRecord {
  const { sellerEmail, ...rest } = row
  const sellerName = row.sellerName ?? sellerEmail
  return {
    ...rest,
    kind: 'SELLER',
    beneficiaryUserId: row.sellerUserId,
    beneficiaryName: sellerName,
    sellerName,
    percent: percentFromDb(row.percent),
    status: row.status as CommissionStatus,
  }
}

function uplineRecord(row: UplineRow): CommissionRecord {
  const { sellerEmail, beneficiaryEmail, ...rest } = row
  return {
    ...rest,
    kind: row.kind as CommissionKind,
    beneficiaryName: row.beneficiaryUserId ? (row.beneficiaryName ?? beneficiaryEmail) : null,
    sellerName: row.sellerName ?? sellerEmail,
    percent: percentFromDb(row.percent),
    status: row.status as CommissionStatus,
  }
}

/** Mais recentes (previsão, depois Ganho) primeiro; cota e nível em ordem. */
function byNewest(a: CommissionRecord, b: CommissionRecord): number {
  if (a.expectedPayDate !== b.expectedPayDate) return a.expectedPayDate < b.expectedPayDate ? 1 : -1
  if (a.wonAt.getTime() !== b.wonAt.getTime()) return b.wonAt.getTime() - a.wonAt.getTime()
  if (a.leadId !== b.leadId) return a.leadId < b.leadId ? -1 : 1
  if (a.quotaPosition !== b.quotaPosition) return a.quotaPosition - b.quotaPosition
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
}

export class DrizzleCommissionRepository implements ICommissionRepository {
  constructor(private readonly db: Database) {}

  private async selectSeller(where: SQL | undefined): Promise<CommissionRecord[]> {
    const rows = await this.db
      .select(SELLER_COLUMNS)
      .from(commissions)
      .innerJoin(leads, eq(leads.id, commissions.leadId))
      .innerJoin(organizations, eq(organizations.id, commissions.organizationId))
      .innerJoin(sellers, eq(sellers.id, commissions.sellerUserId))
      .leftJoin(
        leadAdhesionQuotas,
        and(
          eq(leadAdhesionQuotas.leadId, commissions.leadId),
          eq(leadAdhesionQuotas.position, sql`${commissions.quotaPosition} + 1`),
        ),
      )
      .where(where)
    return rows.map(sellerRecord)
  }

  private async selectUpline(where: SQL | undefined): Promise<CommissionRecord[]> {
    const rows = await this.db
      .select(UPLINE_COLUMNS)
      .from(uplineCommissions)
      .innerJoin(leads, eq(leads.id, uplineCommissions.leadId))
      .innerJoin(organizations, eq(organizations.id, uplineCommissions.organizationId))
      .innerJoin(sellers, eq(sellers.id, uplineCommissions.sellerUserId))
      .leftJoin(beneficiaries, eq(beneficiaries.id, uplineCommissions.beneficiaryUserId))
      .leftJoin(
        leadAdhesionQuotas,
        and(
          eq(leadAdhesionQuotas.leadId, uplineCommissions.leadId),
          eq(leadAdhesionQuotas.position, sql`${uplineCommissions.quotaPosition} + 1`),
        ),
      )
      .where(where)
    return rows.map(uplineRecord)
  }

  async listByLead(leadId: string): Promise<CommissionRecord[]> {
    const [own, upline] = await Promise.all([
      this.selectSeller(eq(commissions.leadId, leadId)),
      this.selectUpline(eq(uplineCommissions.leadId, leadId)),
    ])
    return [...own, ...upline].sort(
      (a, b) => a.quotaPosition - b.quotaPosition || KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
    )
  }

  async createMany(items: readonly NewCommission[]): Promise<void> {
    const own = items.filter((item) => item.kind === 'SELLER')
    const upline = items.filter((item) => item.kind !== 'SELLER')
    if (own.length > 0) {
      await this.db
        .insert(commissions)
        .values(
          own.map(({ kind: _kind, beneficiaryUserId: _beneficiary, ...item }) => ({
            ...item,
            percent: percentToDb(item.percent),
          })),
        )
        .onConflictDoNothing({ target: [commissions.leadId, commissions.quotaPosition] })
    }
    if (upline.length > 0) {
      await this.db
        .insert(uplineCommissions)
        .values(
          upline.map((item) => ({
            ...item,
            beneficiaryUserId: item.kind === 'REPRESENTATION' ? null : item.beneficiaryUserId,
            percent: percentToDb(item.percent),
          })),
        )
        .onConflictDoNothing({
          target: [
            uplineCommissions.leadId,
            uplineCommissions.quotaPosition,
            uplineCommissions.kind,
          ],
        })
    }
  }

  async findById(id: string, organizationIds: readonly string[]): Promise<CommissionRecord | null> {
    if (organizationIds.length === 0) return null
    const own = await this.selectSeller(
      and(eq(commissions.id, id), inArray(commissions.organizationId, [...organizationIds])),
    )
    if (own[0]) return own[0]
    const upline = await this.selectUpline(
      and(
        eq(uplineCommissions.id, id),
        inArray(uplineCommissions.organizationId, [...organizationIds]),
      ),
    )
    return upline[0] ?? null
  }

  async update(
    id: string,
    organizationId: string,
    changes: CommissionChanges,
  ): Promise<CommissionRecord | null> {
    const { percent, ...rest } = changes
    const set = {
      ...rest,
      ...(percent !== undefined ? { percent: percentToDb(percent) } : {}),
      updatedAt: new Date(),
    }
    const own = await this.db
      .update(commissions)
      .set(set)
      .where(and(eq(commissions.id, id), eq(commissions.organizationId, organizationId)))
      .returning({ id: commissions.id })
    if (own.length === 0) {
      const upline = await this.db
        .update(uplineCommissions)
        .set(set)
        .where(
          and(eq(uplineCommissions.id, id), eq(uplineCommissions.organizationId, organizationId)),
        )
        .returning({ id: uplineCommissions.id })
      if (upline.length === 0) return null
    }
    return this.findById(id, [organizationId])
  }

  async deleteUnpaid(leadId: string, positions?: readonly number[]): Promise<number> {
    const ownWhere = positions
      ? and(
          eq(commissions.leadId, leadId),
          inArray(commissions.quotaPosition, [...positions]),
          eq(commissions.status, 'ESTIMATED'),
        )
      : and(eq(commissions.leadId, leadId), ne(commissions.status, 'PAID'))
    const uplineWhere = positions
      ? and(
          eq(uplineCommissions.leadId, leadId),
          inArray(uplineCommissions.quotaPosition, [...positions]),
          eq(uplineCommissions.status, 'ESTIMATED'),
        )
      : and(eq(uplineCommissions.leadId, leadId), ne(uplineCommissions.status, 'PAID'))
    const [own, upline] = await Promise.all([
      this.db.delete(commissions).where(ownWhere).returning({ id: commissions.id }),
      this.db.delete(uplineCommissions).where(uplineWhere).returning({ id: uplineCommissions.id }),
    ])
    return own.length + upline.length
  }

  async list(filter: CommissionFilter): Promise<CommissionRecord[]> {
    if (filter.organizationIds.length === 0) return []
    if (filter.sellerUserIds?.length === 0 || filter.beneficiaryUserIds?.length === 0) return []
    const wantsSeller = !filter.kinds || filter.kinds.includes('SELLER')
    const uplineKinds = (filter.kinds ?? UPLINE_KINDS).filter((kind) => kind !== 'SELLER')

    const queries: Promise<CommissionRecord[]>[] = []
    if (wantsSeller) {
      const conditions: (SQL | undefined)[] = [
        inArray(commissions.organizationId, [...filter.organizationIds]),
      ]
      if (filter.sellerUserIds) {
        conditions.push(inArray(commissions.sellerUserId, [...filter.sellerUserIds]))
      }
      // Na do vendedor, quem recebe é o próprio vendedor.
      if (filter.beneficiaryUserIds) {
        conditions.push(inArray(commissions.sellerUserId, [...filter.beneficiaryUserIds]))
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
      queries.push(this.selectSeller(and(...conditions)))
    }
    if (uplineKinds.length > 0) {
      const conditions: (SQL | undefined)[] = [
        inArray(uplineCommissions.organizationId, [...filter.organizationIds]),
        inArray(uplineCommissions.kind, [...uplineKinds]),
      ]
      if (filter.sellerUserIds) {
        conditions.push(inArray(uplineCommissions.sellerUserId, [...filter.sellerUserIds]))
      }
      if (filter.beneficiaryUserIds) {
        conditions.push(
          inArray(uplineCommissions.beneficiaryUserId, [...filter.beneficiaryUserIds]),
        )
      }
      if (filter.status) conditions.push(eq(uplineCommissions.status, filter.status))
      if (filter.payDateFrom) {
        conditions.push(gte(uplineCommissions.expectedPayDate, filter.payDateFrom))
      }
      if (filter.payDateTo)
        conditions.push(lte(uplineCommissions.expectedPayDate, filter.payDateTo))
      if (filter.unpaidOrPaidSince) {
        conditions.push(
          or(
            ne(uplineCommissions.status, 'PAID'),
            and(
              isNotNull(uplineCommissions.paidAt),
              gte(uplineCommissions.paidAt, filter.unpaidOrPaidSince),
            ),
          ),
        )
      }
      queries.push(this.selectUpline(and(...conditions)))
    }
    return (await Promise.all(queries)).flat().sort(byNewest)
  }

  async listUnpaidDueBy(payDate: string): Promise<CommissionRecord[]> {
    const [own, upline] = await Promise.all([
      this.selectSeller(
        and(ne(commissions.status, 'PAID'), lte(commissions.expectedPayDate, payDate)),
      ),
      this.selectUpline(
        and(ne(uplineCommissions.status, 'PAID'), lte(uplineCommissions.expectedPayDate, payDate)),
      ),
    ])
    return [...own, ...upline].sort(byNewest)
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

  async findSupervisorUserId(sellerUserId: string, organizationId: string): Promise<string | null> {
    const rows = await this.db
      .select({ supervisorUserId: organizationMemberships.supervisorUserId })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.userId, sellerUserId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
      .limit(1)
    return rows[0]?.supervisorUserId ?? null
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
