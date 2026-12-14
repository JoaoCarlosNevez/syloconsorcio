// DrizzleManagementDashboardRepository — leituras do painel de gestão (ver
// IManagementDashboardRepository). Só seleciona e agrupa; as contas ficam no
// GetManagementDashboardUseCase.

import type {
  AssigneePeriodStats,
  IManagementDashboardRepository,
  OpenLeadSnapshot,
} from '@sylocrm/application'
import { and, count, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import type { Database } from '../client'
import { funnels, leadOffers, leads } from '../schema'

/** Dono da venda: o responsável no momento do Ganho (coalesce só cobre ganhos
 * antigos sem a coluna preenchida). */
const wonBy = sql<string | null>`coalesce(${leads.wonByUserId}, ${leads.assignedUserId})`
/** Valor da venda no momento do Ganho (mesmo fallback). */
const wonValue = sql<number>`coalesce(${leads.wonValueCents}, ${leads.valueCents})`

export class DrizzleManagementDashboardRepository implements IManagementDashboardRepository {
  constructor(private readonly db: Database) {}

  async listOpenLeads(organizationId: string): Promise<OpenLeadSnapshot[]> {
    return this.db
      .select({
        id: leads.id,
        name: leads.name,
        funnelId: leads.funnelId,
        stageId: leads.stageId,
        assignedUserId: leads.assignedUserId,
        valueCents: leads.valueCents,
        stageChangedAt: leads.stageChangedAt,
      })
      .from(leads)
      .where(
        and(eq(leads.organizationId, organizationId), isNull(leads.wonAt), isNull(leads.lostAt)),
      )
  }

  async statsByAssignee(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<AssigneePeriodStats[]> {
    // Datas como texto ISO + cast: dentro de sql`` cru o driver não converte Date.
    const fromAt = sql`${from.toISOString()}::timestamptz`
    const toAt = sql`${to.toISOString()}::timestamptz`
    const createdInPeriod = sql`${funnels.kind} in ('COMMERCIAL', 'SALES') and ${leads.createdAt} >= ${fromAt} and ${leads.createdAt} < ${toAt}`
    const wonInPeriod = sql`${funnels.isDefault} and ${leads.wonAt} >= ${fromAt} and ${leads.wonAt} < ${toAt}`
    const lostInPeriod = sql`${funnels.isDefault} and ${leads.lostAt} >= ${fromAt} and ${leads.lostAt} < ${toAt}`
    // Entradas e perdas contam pro responsável atual; a venda conta pra quem
    // ganhou, pelo valor do momento do Ganho (reatribuir depois não move a
    // venda) — por isso são duas consultas com agrupamentos diferentes.
    const [activityRows, wonRows] = await Promise.all([
      this.db
        .select({
          assignedUserId: leads.assignedUserId,
          created: sql<number>`count(*) filter (where ${createdInPeriod})`.mapWith(Number),
          lostCount: sql<number>`count(*) filter (where ${lostInPeriod})`.mapWith(Number),
        })
        .from(leads)
        .innerJoin(funnels, eq(funnels.id, leads.funnelId))
        .where(eq(leads.organizationId, organizationId))
        .groupBy(leads.assignedUserId),
      this.db
        .select({
          wonByUserId: wonBy,
          wonCount: count(),
          wonValueCents: sql<number>`coalesce(sum(${wonValue}), 0)`.mapWith(Number),
        })
        .from(leads)
        .innerJoin(funnels, eq(funnels.id, leads.funnelId))
        .where(and(eq(leads.organizationId, organizationId), wonInPeriod))
        .groupBy(wonBy),
    ])

    const byUser = new Map<string | null, AssigneePeriodStats>()
    const entry = (userId: string | null): AssigneePeriodStats => {
      let stats = byUser.get(userId)
      if (!stats) {
        stats = { assignedUserId: userId, created: 0, wonCount: 0, wonValueCents: 0, lostCount: 0 }
        byUser.set(userId, stats)
      }
      return stats
    }
    for (const row of activityRows) {
      const stats = entry(row.assignedUserId)
      stats.created = row.created
      stats.lostCount = row.lostCount
    }
    for (const row of wonRows) {
      const stats = entry(row.wonByUserId)
      stats.wonCount = row.wonCount
      stats.wonValueCents = row.wonValueCents
    }
    return [...byUser.values()]
  }

  async countPendingQueueOffers(organizationId: string): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(leadOffers)
      .where(and(eq(leadOffers.organizationId, organizationId), eq(leadOffers.status, 'pending')))
    return row?.value ?? 0
  }

  async wonInFunnelByAssignee(
    organizationId: string,
    funnelId: string,
  ): Promise<{ assignedUserId: string | null; count: number }[]> {
    return this.db
      .select({ assignedUserId: wonBy, count: count() })
      .from(leads)
      .where(
        and(
          eq(leads.organizationId, organizationId),
          eq(leads.funnelId, funnelId),
          isNotNull(leads.wonAt),
        ),
      )
      .groupBy(wonBy)
  }
}
