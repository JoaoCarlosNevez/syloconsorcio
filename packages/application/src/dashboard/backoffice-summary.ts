// Resumo do funil ADM — quantos cards em cada etapa, há quanto tempo estão
// nela, quantos estão parados (há mais de ADM_STALE_DAYS dias na mesma etapa)
// e os mais antigos. Aparece no início do Dono e do Supervisor (dentro do
// GetManagementDashboardUseCase) e no início do Administrativo
// (GetBackofficeDashboardUseCase, GET /dashboard/backoffice).

import { Role } from '@sylocrm/domain'
import type { FunnelRecord, IFunnelRepository } from '../ports/funnel.repository'
import type {
  IManagementDashboardRepository,
  OpenLeadSnapshot,
} from '../ports/management-dashboard.repository'
import type { IMembershipRepository } from '../ports/membership.repository'

/** Card há mais que isto na mesma etapa do ADM = parado. */
export const ADM_STALE_DAYS = 2
const OLDEST_ADM_LIMIT = 6
const DAY_MS = 24 * 60 * 60 * 1000

export interface BackofficeStageMetrics {
  id: string
  name: string
  color: string
  count: number
  avgDaysInStage: number | null
  /** Há mais de ADM_STALE_DAYS dias na etapa. */
  staleCount: number
}

export interface BackofficeCard {
  leadId: string
  name: string
  stageName: string
  daysInStage: number
  sellerName: string | null
}

export interface BackofficeSummary {
  id: string
  /** Nome do funil (o Dono pode renomear o ADM). */
  name: string
  stages: BackofficeStageMetrics[]
  staleCount: number
  oldest: BackofficeCard[]
}

function daysSince(date: Date, now: Date): number {
  return Math.max(0, (now.getTime() - date.getTime()) / DAY_MS)
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10
}

/** `leads`: os cards abertos que entram na conta (já filtrados pelo recorte). */
export function buildBackofficeSummary(
  funnel: FunnelRecord,
  leads: readonly OpenLeadSnapshot[],
  sellerName: (userId: string) => string | null,
  now: Date,
): BackofficeSummary {
  const inAdm = leads.filter((lead) => lead.funnelId === funnel.id)
  const stageName = new Map(funnel.stages.map((s) => [s.id, s.name] as const))
  const isStale = (lead: OpenLeadSnapshot) => daysSince(lead.stageChangedAt, now) > ADM_STALE_DAYS
  return {
    id: funnel.id,
    name: funnel.name,
    stages: funnel.stages.map((stage) => {
      const inStage = inAdm.filter((lead) => lead.stageId === stage.id)
      return {
        id: stage.id,
        name: stage.name,
        color: stage.color,
        count: inStage.length,
        avgDaysInStage: average(inStage.map((lead) => daysSince(lead.stageChangedAt, now))),
        staleCount: inStage.filter(isStale).length,
      }
    }),
    staleCount: inAdm.filter(isStale).length,
    oldest: [...inAdm]
      .sort((a, b) => a.stageChangedAt.getTime() - b.stageChangedAt.getTime())
      .slice(0, OLDEST_ADM_LIMIT)
      .map((lead) => ({
        leadId: lead.id,
        name: lead.name,
        stageName: stageName.get(lead.stageId) ?? '',
        daysInStage: Math.floor(daysSince(lead.stageChangedAt, now)),
        sellerName: lead.assignedUserId ? sellerName(lead.assignedUserId) : null,
      })),
  }
}

export interface GetBackofficeDashboardInput {
  organizationId: string
  role: Role
  now?: Date
}

/** Início do Administrativo: o resumo do ADM da organização inteira. Null =
 * a organização não tem ADM ou ele está desligado. */
export class GetBackofficeDashboardUseCase {
  constructor(
    private readonly dashboardRepository: Pick<IManagementDashboardRepository, 'listOpenLeads'>,
    private readonly funnelRepository: Pick<IFunnelRepository, 'listByOrganization'>,
    private readonly membershipRepository: Pick<
      IMembershipRepository,
      'findActiveByOrganizationId'
    >,
  ) {}

  async execute(
    input: GetBackofficeDashboardInput,
  ): Promise<{ backoffice: BackofficeSummary | null }> {
    // O vendedor só acompanha os próprios clientes no ADM — não vê o todo.
    if (input.role === Role.SELLER) return { backoffice: null }
    const funnels = await this.funnelRepository.listByOrganization(input.organizationId)
    const funnel = funnels.find((f) => f.kind === 'BACKOFFICE')
    if (!funnel || funnel.isActive === false) return { backoffice: null }
    const [openLeads, members] = await Promise.all([
      this.dashboardRepository.listOpenLeads(input.organizationId),
      this.membershipRepository.findActiveByOrganizationId(input.organizationId),
    ])
    const names = new Map(members.map((m) => [m.userId, m.name?.trim() || m.email] as const))
    return {
      backoffice: buildBackofficeSummary(
        funnel,
        openLeads,
        (userId) => names.get(userId) ?? null,
        input.now ?? new Date(),
      ),
    }
  }
}
