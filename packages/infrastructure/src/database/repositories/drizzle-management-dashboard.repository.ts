// DrizzleManagementDashboardRepository — leituras do painel de gestão (ver
// IManagementDashboardRepository). Só seleciona e agrupa; as contas ficam no
// GetManagementDashboardUseCase.

import type {
  AssigneePeriodStats,
  IManagementDashboardRepository,
  OpenLeadSnapshot,
  PendingTasksRow,
  PeriodDiagnosticsRows,
} from '@sylocrm/application'
import { and, count, eq, gte, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm'
import type { Database } from '../client'
import { funnels, leadOffers, leadProposals, leads, tasks } from '../schema'

/** Dono da venda: o responsável no momento do Ganho (coalesce só cobre ganhos
 * antigos sem a coluna preenchida). */
const wonBy = sql<string | null>`coalesce(${leads.wonByUserId}, ${leads.assignedUserId})`
/** Valor da venda no momento do Ganho (mesmo fallback). */
const wonValue = sql<number>`coalesce(${leads.wonValueCents}, ${leads.valueCents})`

/** Instante como parâmetro: dentro de sql`` cru o driver não converte Date. */
const at = (date: Date) => sql`${date.toISOString()}::timestamptz`

/** Lead que entrou num funil de vendas no período — sem as cópias (ADM,
 * Pós-venda, cotas extras, cópias manuais: client_id preenchido). */
const enteredSales = (from: Date, to: Date) =>
  sql`${funnels.kind} in ('COMMERCIAL', 'SALES') and ${leads.clientId} is null and ${leads.createdAt} >= ${at(from)} and ${leads.createdAt} < ${at(to)}`

/** Motivo de perda agrupado: "Outro: <texto>" vira "Outro"; vazio vira null. */
const lostReasonGroup = sql<
  string | null
>`case when ${leads.lostReason} like 'Outro:%' then 'Outro' else nullif(trim(${leads.lostReason}), '') end`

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
        createdAt: leads.createdAt,
        firstContactAt: leads.firstContactAt,
        clientId: leads.clientId,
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
    const fromAt = at(from)
    const toAt = at(to)
    const createdInPeriod = enteredSales(from, to)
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

  async periodDiagnostics(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<PeriodDiagnosticsRows> {
    const fromAt = at(from)
    const toAt = at(to)
    // Primeira resposta: nunca negativa (contato registrado antes da entrada,
    // ex: lead importado com data antiga, conta como imediato).
    const responseSeconds = sql`greatest(0, extract(epoch from (${leads.firstContactAt} - ${leads.createdAt})))`
    const cycleSeconds = sql`greatest(0, extract(epoch from (${leads.wonAt} - ${leads.createdAt})))`
    const [firstResponse, salesCycle, lostReasons, activities, proposals] = await Promise.all([
      this.db
        .select({
          assignedUserId: leads.assignedUserId,
          created: count(),
          contacted: count(leads.firstContactAt),
          totalResponseSeconds: sql<number>`coalesce(sum(${responseSeconds}), 0)`.mapWith(Number),
        })
        .from(leads)
        .innerJoin(funnels, eq(funnels.id, leads.funnelId))
        .where(and(eq(leads.organizationId, organizationId), enteredSales(from, to)))
        .groupBy(leads.assignedUserId),
      // Mesmo recorte das vendas (statsByAssignee): Ganho no funil padrão,
      // creditado a quem ganhou.
      this.db
        .select({
          assignedUserId: wonBy,
          wonCount: count(),
          totalCycleSeconds: sql<number>`coalesce(sum(${cycleSeconds}), 0)`.mapWith(Number),
        })
        .from(leads)
        .innerJoin(funnels, eq(funnels.id, leads.funnelId))
        .where(
          and(
            eq(leads.organizationId, organizationId),
            sql`${funnels.isDefault} and ${leads.wonAt} >= ${fromAt} and ${leads.wonAt} < ${toAt}`,
          ),
        )
        .groupBy(wonBy),
      // Mesmo recorte das perdas (statsByAssignee): funil padrão, responsável atual.
      this.db
        .select({
          assignedUserId: leads.assignedUserId,
          reason: lostReasonGroup,
          count: count(),
          valueCents: sql<number>`coalesce(sum(${leads.valueCents}), 0)`.mapWith(Number),
        })
        .from(leads)
        .innerJoin(funnels, eq(funnels.id, leads.funnelId))
        .where(
          and(
            eq(leads.organizationId, organizationId),
            sql`${funnels.isDefault} and ${leads.lostAt} >= ${fromAt} and ${leads.lostAt} < ${toAt}`,
          ),
        )
        .groupBy(leads.assignedUserId, lostReasonGroup),
      this.db
        .select({ assignedUserId: tasks.assignedUserId, type: tasks.type, count: count() })
        .from(tasks)
        .where(
          and(
            eq(tasks.organizationId, organizationId),
            eq(tasks.status, 'concluida'),
            gte(tasks.completedAt, from),
            lt(tasks.completedAt, to),
          ),
        )
        .groupBy(tasks.assignedUserId, tasks.type),
      // lead_proposals não tem organization_id: a organização vem do lead.
      this.db
        .select({ assignedUserId: leadProposals.createdByUserId, count: count() })
        .from(leadProposals)
        .innerJoin(leads, eq(leads.id, leadProposals.leadId))
        .where(
          and(
            eq(leads.organizationId, organizationId),
            gte(leadProposals.createdAt, from),
            lt(leadProposals.createdAt, to),
          ),
        )
        .groupBy(leadProposals.createdByUserId),
    ])
    return { firstResponse, salesCycle, lostReasons, activities, proposals }
  }

  async pendingTasksByAssignee(
    organizationId: string,
    todayStart: Date,
    tomorrowStart: Date,
  ): Promise<PendingTasksRow[]> {
    const rows = await this.db
      .select({
        assignedUserId: tasks.assignedUserId,
        overdue: sql<number>`count(*) filter (where ${tasks.dueAt} < ${at(todayStart)})`.mapWith(
          Number,
        ),
        dueToday: sql<number>`count(*) filter (where ${tasks.dueAt} >= ${at(todayStart)})`.mapWith(
          Number,
        ),
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.organizationId, organizationId),
          ne(tasks.status, 'concluida'),
          isNotNull(tasks.assignedUserId),
          lt(tasks.dueAt, tomorrowStart),
        ),
      )
      .groupBy(tasks.assignedUserId)
    return rows.flatMap((row) =>
      row.assignedUserId === null
        ? []
        : [{ assignedUserId: row.assignedUserId, overdue: row.overdue, dueToday: row.dueToday }],
    )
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
