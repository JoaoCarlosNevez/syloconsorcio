// GetMasterDashboardUseCase — o início do Master: comparativo das
// Representações ligadas a ele (vendas e meta, funil e conversão, saúde do
// pipeline, ADM e pós-venda) e o ranking unificado dos vendedores de todas.
//
// Cada Representação é calculada pelo mesmo GetManagementDashboardUseCase do
// início do Dono, com a visão do Dono (a representação inteira) — os números
// do Master batem com os que o Dono vê lá dentro.
//
// GetMasterRepresentationDashboardUseCase — o painel completo de uma das
// Representações (o mesmo do Dono), aberto a partir do comparativo. Só
// Representações ligadas ao Master; qualquer outra → AuthorizationError.
//
// Totais da rede:
// - Somas simples: leads em aberto, novos, vendas, valor, metas (null se
//   nenhuma Representação tiver meta), projeção (só as que têm).
// - Conversão = ganhos ÷ (ganhos + perdidos) da rede, a mesma conta do painel
//   do Dono.
// - Tíquete = valor ÷ vendas.
// - Comparativo: as mesmas somas no período anterior (o de cada painel, que
//   é o mesmo pra todas — resolvePeriod) e a variação, como no painel do Dono.

import { AuthorizationError, Role } from '@sylocrm/domain'
import { findNetworkRepresentationIds, findOrganizationNetwork } from '../organizations/network'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { UseCase } from '../ports/use-case'
import { mapWithConcurrency } from '../shared/map-with-concurrency'
import { type PeriodSelection, resolvePeriod } from '../shared/period'
import {
  type GetManagementDashboardUseCase,
  type ManagementDashboard,
  type ManagementPeriod,
  type PeriodComparison,
  type PeriodNumbers,
  type SellerPerformance,
  periodDeltas,
  periodNumbers,
} from './get-management-dashboard.use-case'

export interface GetMasterDashboardInput {
  masterOrganizationId: string
  userId: string
  /** Só esta Representação da rede (filtro do painel); sem ele, a rede toda. */
  representationId?: string
  /** Diretoria: só as Representações deste Master. */
  masterId?: string
  period?: PeriodSelection
  now?: Date
}

export interface RepresentationPerformance {
  id: string
  name: string
  summary: ManagementDashboard['summary']
  /** Período anterior desta Representação e a variação. */
  comparison: PeriodComparison
  /** % da meta atingida; null sem meta. */
  goalPercent: number | null
  health: ManagementDashboard['health']
  /** Cards no funil ADM agora e quantos parados há mais de ADM_STALE_DAYS. */
  backoffice: { openCount: number; staleCount: number }
  /** Cotas ativas no pós-venda e quantas atrasadas. */
  postSale: { activeCount: number; lateCount: number }
  sellersCount: number
}

export interface NetworkSeller extends SellerPerformance {
  representationId: string
  representationName: string
}

export interface MasterDashboard {
  period: ManagementPeriod
  periodStart: Date
  periodEnd: Date
  periodFrom: string
  periodTo: string
  periodLabel: string
  /** Período anterior da rede inteira e a variação. */
  comparison: PeriodComparison
  totals: ManagementDashboard['summary'] & {
    goalPercent: number | null
    staleAttention: number
    backofficeStale: number
    postSaleLate: number
  }
  /** Ordenadas pelo valor vendido no período (maior primeiro). */
  representations: RepresentationPerformance[]
  /** Vendedores de todas as Representações, pelo valor vendido no período. */
  sellers: NetworkSeller[]
  /** Todas as Representações da rede, por nome — as opções do filtro. */
  network: { id: string; name: string; masterId: string }[]
  /** Masters da rede, por nome — na Diretoria, as opções do filtro por Master. */
  masters: { id: string; name: string }[]
}

/**
 * Quantas Representações o painel do Master calcula ao mesmo tempo. Cada
 * painel faz ~20 consultas em paralelo; com todas juntas uma rede de 5
 * Representações pedia ~100 de uma vez a um pool de 10 conexões, e as telas
 * dos outros usuários ficavam na fila atrás. Com 2, o Master usa no máximo
 * ~40 por vez e o pool segue atendendo o resto.
 */
export const MASTER_REPRESENTATION_CONCURRENCY = 2

function goalPercentOf(wonValueCents: number, goalCents: number | null): number | null {
  return goalCents ? Math.round((wonValueCents / goalCents) * 1000) / 10 : null
}

function sumOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null)
  return present.length > 0 ? present.reduce((sum, v) => sum + v, 0) : null
}

function toRepresentationPerformance(
  id: string,
  dashboard: ManagementDashboard,
): RepresentationPerformance {
  return {
    id,
    name: dashboard.scope.label,
    summary: dashboard.summary,
    comparison: dashboard.comparison,
    goalPercent: goalPercentOf(dashboard.summary.wonValueCents, dashboard.summary.goalCents),
    health: dashboard.health,
    backoffice: {
      openCount: dashboard.backoffice?.stages.reduce((sum, s) => sum + s.count, 0) ?? 0,
      staleCount: dashboard.backoffice?.staleCount ?? 0,
    },
    postSale: {
      activeCount: dashboard.postSale?.activeCount ?? 0,
      lateCount: dashboard.postSale?.lateCount ?? 0,
    },
    sellersCount: dashboard.sellers.length,
  }
}

function networkTotals(rows: RepresentationPerformance[]): MasterDashboard['totals'] {
  const sum = (pick: (row: RepresentationPerformance) => number) =>
    rows.reduce((total, row) => total + pick(row), 0)
  const newLeads = sum((r) => r.summary.newLeads)
  const wonCount = sum((r) => r.summary.wonCount)
  const wonValueCents = sum((r) => r.summary.wonValueCents)
  const lostCount = sum((r) => r.summary.lostCount)
  const goalCents = sumOrNull(rows.map((r) => r.summary.goalCents))
  return {
    openLeads: sum((r) => r.summary.openLeads),
    newLeads,
    wonCount,
    wonValueCents,
    lostCount,
    conversionPercent:
      wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 1000) / 10 : null,
    avgTicketCents: wonCount > 0 ? Math.round(wonValueCents / wonCount) : null,
    goalCents,
    projectedCents: sumOrNull(rows.map((r) => r.summary.projectedCents)),
    goalPercent: goalPercentOf(wonValueCents, goalCents),
    staleAttention: sum((r) => r.health.staleAttention),
    backofficeStale: sum((r) => r.backoffice.staleCount),
    postSaleLate: sum((r) => r.postSale.lateCount),
  }
}

function sumPrevious(rows: RepresentationPerformance[]): PeriodNumbers {
  const sum = (pick: (previous: PeriodNumbers) => number) =>
    rows.reduce((total, row) => total + pick(row.comparison.previous), 0)
  return periodNumbers({
    newLeads: sum((p) => p.newLeads),
    wonCount: sum((p) => p.wonCount),
    wonValueCents: sum((p) => p.wonValueCents),
    lostCount: sum((p) => p.lostCount),
  })
}

export class GetMasterDashboardUseCase
  implements UseCase<GetMasterDashboardInput, MasterDashboard>
{
  constructor(
    private readonly managementDashboard: GetManagementDashboardUseCase,
    private readonly organizationRepository: IOrganizationRepository,
  ) {}

  async execute(input: GetMasterDashboardInput): Promise<MasterDashboard> {
    const now = input.now ?? new Date()
    const period = input.period ?? 'month'
    const resolved = resolvePeriod(period, now)
    const { masters, representations: networkRepresentations } = await findOrganizationNetwork(
      this.organizationRepository,
      input.masterOrganizationId,
    )
    if (input.masterId && !masters.some((master) => master.id === input.masterId)) {
      throw new AuthorizationError('Este Master não está ligado à sua Diretoria.')
    }
    if (
      input.representationId &&
      !networkRepresentations.some((representation) => representation.id === input.representationId)
    ) {
      throw new AuthorizationError('Esta Representação não está na sua rede.')
    }
    const representationIds = input.representationId
      ? [input.representationId]
      : networkRepresentations
          .filter((representation) => !input.masterId || representation.masterId === input.masterId)
          .map((representation) => representation.id)
    const network = networkRepresentations.map(({ id, name, masterId }) => ({
      id,
      name,
      masterId,
    }))
    const dashboards = await mapWithConcurrency(
      representationIds,
      MASTER_REPRESENTATION_CONCURRENCY,
      async (id) => ({
        id,
        dashboard: await this.managementDashboard.execute({
          organizationId: id,
          period,
          viewer: { userId: input.userId, role: Role.ADMIN },
          now,
        }),
      }),
    )

    const representations = dashboards
      .map(({ id, dashboard }) => toRepresentationPerformance(id, dashboard))
      .sort((a, b) => b.summary.wonValueCents - a.summary.wonValueCents)
    const sellers = dashboards
      .flatMap(({ id, dashboard }) =>
        dashboard.sellers.map((seller) => ({
          ...seller,
          representationId: id,
          representationName: dashboard.scope.label,
        })),
      )
      .sort((a, b) => b.wonValueCents - a.wonValueCents || b.wonCount - a.wonCount)

    const totals = networkTotals(representations)
    const previous = sumPrevious(representations)
    return {
      period: resolved.preset,
      periodStart: resolved.start,
      periodEnd: resolved.end,
      periodFrom: resolved.from,
      periodTo: resolved.to,
      periodLabel: resolved.label,
      comparison: {
        start: resolved.previousStart,
        end: resolved.previousEnd,
        from: resolved.previousFrom,
        to: resolved.previousTo,
        label: resolved.previousLabel,
        previous,
        deltas: periodDeltas(periodNumbers(totals), previous),
      },
      totals,
      representations,
      sellers,
      network,
      masters,
    }
  }
}

export interface GetMasterRepresentationDashboardInput {
  masterOrganizationId: string
  representationId: string
  userId: string
  period?: PeriodSelection
  funnelId?: string
  sellerUserId?: string
  supervisorUserId?: string
}

export class GetMasterRepresentationDashboardUseCase
  implements UseCase<GetMasterRepresentationDashboardInput, ManagementDashboard>
{
  constructor(
    private readonly managementDashboard: GetManagementDashboardUseCase,
    private readonly organizationRepository: IOrganizationRepository,
  ) {}

  async execute(input: GetMasterRepresentationDashboardInput): Promise<ManagementDashboard> {
    const representationIds = await findNetworkRepresentationIds(
      this.organizationRepository,
      input.masterOrganizationId,
    )
    if (!representationIds.includes(input.representationId)) {
      throw new AuthorizationError('Esta Representação não está na sua rede.')
    }
    return this.managementDashboard.execute({
      organizationId: input.representationId,
      period: input.period,
      funnelId: input.funnelId,
      sellerUserId: input.sellerUserId,
      supervisorUserId: input.supervisorUserId,
      viewer: { userId: input.userId, role: Role.ADMIN },
    })
  }
}
