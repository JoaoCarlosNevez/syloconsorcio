// GetManagementDashboardUseCase — o início do Dono e do Supervisor: resumo do
// período, saúde do pipeline, funil de vendas, funil ADM (pós-venda) e o
// desempenho por vendedor (e por supervisor, pro Dono).
//
// Recorte (quem entra nos números):
// - Dono (e Supervisor sem time): a representação inteira.
// - Supervisor com time: o time, ele mesmo e os leads sem responsável (a
//   distribuir) — a mesma visão do Kanban (ver lead-scope.ts).
// - Filtro por vendedor: só os leads dele (precisa estar no recorte acima).
// - Filtro por supervisor (só o Dono): o time dele e ele mesmo.
//
// Contas:
// - Período (hoje, semana, mês, mês anterior ou personalizado — fuso de
//   Recife, ver shared/period.ts) vale pro resumo e pro desempenho: leads
//   novos, vendas, conversão, tíquete. Vendas = cards que entraram no ADM
//   (cópia do Ganho no Comercial ou card criado direto no ADM), o mesmo
//   recorte das metas e do ranking — ver adm-entries.ts na infraestrutura.
// - Conversão do período = vendas ÷ (vendas + perdidos), pela data da entrada
//   no ADM e da Perda no funil das vendas.
// - Saúde, funis e ADM são retrato de agora (leads em aberto).
// - Parado = há X dias sem mudar de etapa (stageChangedAt).
// - Conversão da etapa = quantos dos que chegaram nela seguiram adiante:
//   alcançou(i) = em aberto nas etapas ≥ i + ganhos do funil;
//   conversão(i) = alcançou(i + 1) ÷ alcançou(i). A última etapa converte em
//   Ganho. Lead perdido sai da conta (não dá pra saber até onde chegou).
// - ADM: pendente = há mais de ADM_STALE_DAYS dias na mesma etapa.
// - Meta: da representação no recorte inteiro (sem meta própria, a soma das
//   metas dos membros — resolveOrganizationGoal, a mesma regra das metas do
//   início e do ranking); nos filtros, a soma das metas dos vendedores do
//   recorte. As metas são mensais: na semana viram proporcionais aos dias
//   (goalForPeriod). No mês anterior vale a meta atual (não há histórico).
// - Comparativo: os números do resumo no período anterior (resolvePeriod) e a
//   variação — % pros números, pontos percentuais pra conversão. Sem base
//   (anterior zerado ou sem fechamentos) a variação é null, nunca Infinity.
// - Projeção: só no mês corrente.
// - Falta pra meta (goalGap) = meta do período − vendido, nunca negativo; o
//   valor por dia útil = falta ÷ dias úteis restantes contando hoje (seg–sex,
//   sem feriados, fuso de Recife). Período encerrado: só a falta final.
// - Diagnóstico (período, comparado com o anterior): primeira resposta dos
//   leads que entraram (média de primeiro contato − entrada, e quantos seguem
//   sem contato), ciclo de venda das vendas (entrada → Ganho, creditado a quem
//   ganhou), atividades concluídas por tipo (pelo responsável da tarefa) +
//   propostas criadas (por quem criou) e motivos de perda (responsável atual).
//   Mensagens de WhatsApp não são registradas — não entram.
// - Ação do dia (retrato de agora, ignora o período): tarefas em aberto
//   atrasadas e de hoje (fila de setor sem ninguém fica fora), leads em
//   aberto nos funis de vendas sem contato (sem cópias) e o pipeline aberto
//   em R$.

import { AuthorizationError, Role } from '@sylocrm/domain'
import { POST_SALE_LATE_STAGE } from '../funnels/system-funnels'
import {
  type FunnelRecord,
  type IFunnelRepository,
  isSalesFunnelKind,
} from '../ports/funnel.repository'
import type {
  AssigneePeriodStats,
  IManagementDashboardRepository,
  OpenLeadSnapshot,
  PeriodDiagnosticsRows,
} from '../ports/management-dashboard.repository'
import type { IMembershipRepository, TeamMember } from '../ports/membership.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { UseCase } from '../ports/use-case'
import {
  type PeriodPreset,
  type PeriodSelection,
  type ResolvedPeriod,
  remainingBusinessDays,
  resolvePeriod,
} from '../shared/period'
import { goalForPeriod, resolveOrganizationGoal } from '../shared/sales-goal'
import { type BackofficeSummary, buildBackofficeSummary } from './backoffice-summary'

export type ManagementPeriod = PeriodPreset

export const STALE_DAYS = { attention: 7, risk: 14 } as const
const DAY_MS = 24 * 60 * 60 * 1000

export interface GetManagementDashboardInput {
  organizationId: string
  /** Preset ou intervalo personalizado; padrão = o mês corrente. */
  period?: PeriodSelection
  /** Funil de vendas do gráfico; padrão = o funil padrão. */
  funnelId?: string
  /** Quem está vendo — define o recorte. */
  viewer: {
    userId: string
    role: Role
    /** Time do Supervisor (MembershipContext.teamUserIds). */
    teamUserIds?: readonly string[]
  }
  sellerUserId?: string
  /** Só o Dono. */
  supervisorUserId?: string
  now?: Date
}

export type DashboardScopeKind = 'organization' | 'team' | 'supervisor' | 'seller'

export interface FunnelStageMetrics {
  id: string
  name: string
  color: string
  count: number
  valueCents: number
  /** Média de dias na etapa dos leads que estão nela agora; null se vazia. */
  avgDaysInStage: number | null
  /** % que seguiu pra próxima etapa (ou Ganho, na última); null sem base. */
  conversionPercent: number | null
}

/** Números de um vendedor (ou da soma de um time) no período. */
export interface PerformanceMetrics {
  openLeads: number
  newLeads: number
  wonCount: number
  wonValueCents: number
  lostCount: number
  conversionPercent: number | null
  goalCents: number | null
  /** % da meta atingida; null sem meta. */
  goalPercent: number | null
  /** Leads em aberto parados há mais de STALE_DAYS.attention dias. */
  staleLeads: number
}

export interface SellerPerformance extends PerformanceMetrics {
  userId: string
  name: string
  avatarUrl: string | null
  supervisorName: string | null
}

export interface SupervisorPerformance extends PerformanceMetrics {
  /** null = a linha dos vendedores sem supervisor. */
  userId: string | null
  name: string
  teamSize: number
}

/** Números do resumo que mudam com o período — os que têm comparativo. */
export interface PeriodNumbers {
  newLeads: number
  wonCount: number
  wonValueCents: number
  lostCount: number
  conversionPercent: number | null
  avgTicketCents: number | null
}

/** Variação contra o período anterior; null quando não dá pra comparar. */
export interface PeriodDeltas {
  /** % sobre os leads novos do anterior. */
  newLeadsPercent: number | null
  /** Diferença em pontos percentuais. */
  conversionPoints: number | null
  wonValueCentsPercent: number | null
  wonCountPercent: number | null
  avgTicketPercent: number | null
}

export interface PeriodComparison {
  start: Date
  end: Date
  /** Primeiro e último dia (inclusivo), YYYY-MM-DD no fuso de Recife. */
  from: string
  to: string
  /** "1–14 nov", "ontem", "novembro de 2026". */
  label: string
  previous: PeriodNumbers
  deltas: PeriodDeltas
}

/** Quanto falta pra meta do período e o ritmo necessário. */
export interface GoalGap {
  /** Meta do período (a mesma de summary.goalCents). */
  goalCents: number
  soldCents: number
  /** Meta − vendido, nunca negativo. */
  remainingCents: number
  /** Vendido ≥ meta. */
  reached: boolean
  /** O período termina hoje ou depois. */
  inProgress: boolean
  /** Dias úteis (seg–sex, sem feriados) que faltam, contando hoje; null em
   * período encerrado. */
  businessDaysLeft: number | null
  /** Falta ÷ dias úteis restantes; null em período encerrado, meta batida ou
   * sem dia útil restante. */
  perBusinessDayCents: number | null
}

/** Diagnóstico do período — com comparativo onde faz sentido. */
export interface DashboardDiagnostics {
  /** Leads que entraram no período (sem cópias): tempo até o primeiro contato. */
  firstResponse: {
    /** Média em minutos dos já contatados; null sem nenhum contatado. */
    avgMinutes: number | null
    leadsCreated: number
    contacted: number
    /** Entraram no período e ainda não tiveram contato. */
    withoutContact: number
    previousAvgMinutes: number | null
    /** % sobre a média anterior (subir é pior). */
    deltaPercent: number | null
  }
  /** Vendas do período: dias da entrada do lead até o Ganho. */
  salesCycle: {
    avgDays: number | null
    wonCount: number
    previousAvgDays: number | null
    /** % sobre o anterior (subir é pior). */
    deltaPercent: number | null
  }
  /** Tarefas concluídas no período, por tipo, e propostas criadas. */
  activities: {
    calls: number
    meetings: number
    visits: number
    followUps: number
    proposals: number
    /** Soma dos cinco acima. */
    total: number
    previousTotal: number
    deltaPercent: number | null
  }
  /** Perdas do período por motivo, mais frequente primeiro. */
  lostReasons: { reason: string; count: number; valueCents: number }[]
}

/** Ação do dia — retrato de agora, não depende do período. */
export interface DayActions {
  /** Tarefas em aberto com prazo antes de hoje. */
  overdueTasks: number
  /** Tarefas em aberto com prazo hoje. */
  dueTodayTasks: number
  /** Leads em aberto nos funis de vendas sem nenhum contato (sem cópias). */
  leadsWithoutContact: number
  /** Há quantos dias entrou o mais antigo deles; null sem nenhum. */
  oldestWithoutContactDays: number | null
  /** Valor dos leads em aberto nos funis de vendas. */
  openPipelineCents: number
  openPipelineCount: number
}

export interface ManagementDashboard {
  period: ManagementPeriod
  periodStart: Date
  periodEnd: Date
  /** Primeiro e último dia (inclusivo), YYYY-MM-DD no fuso de Recife. */
  periodFrom: string
  periodTo: string
  periodLabel: string
  comparison: PeriodComparison
  scope: { kind: DashboardScopeKind; label: string }
  /** Opções dos filtros pra quem está vendo. */
  filters: {
    supervisors: { userId: string; name: string }[]
    sellers: { userId: string; name: string }[]
  }
  summary: {
    openLeads: number
    newLeads: number
    wonCount: number
    wonValueCents: number
    /** Perdidos no período (data da perda). */
    lostCount: number
    /** Ganhos ÷ (ganhos + perdidos) fechados no período; null sem fechamentos. */
    conversionPercent: number | null
    avgTicketCents: number | null
    goalCents: number | null
    /** Projeção do valor ganho até o fim do mês no ritmo atual — só no mês corrente. */
    projectedCents: number | null
  }
  /** Falta pra meta; null sem meta. */
  goalGap: GoalGap | null
  diagnostics: DashboardDiagnostics
  dayActions: DayActions
  health: {
    unassigned: number
    staleAttention: number
    staleRisk: number
    pendingQueue: number
  }
  salesFunnels: { id: string; name: string }[]
  salesFunnel: {
    id: string
    name: string
    stages: FunnelStageMetrics[]
    wonCount: number
  } | null
  backoffice: BackofficeSummary | null
  /** Funil Pós-venda: cotas ativas por etapa e quantas estão atrasadas. */
  postSale: {
    id: string
    stages: { id: string; name: string; color: string; count: number }[]
    activeCount: number
    lateCount: number
  } | null
  /** Vendedores do recorte. */
  sellers: SellerPerformance[]
  /** Comparativo de supervisores — só pro Dono, na representação inteira. */
  supervisors: SupervisorPerformance[] | null
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/** Variação % de `previous` pra `current`; null sem base (0 ou null). */
export function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null
  return round1(((current - previous) / previous) * 100)
}

export function periodDeltas(current: PeriodNumbers, previous: PeriodNumbers): PeriodDeltas {
  return {
    newLeadsPercent: percentChange(current.newLeads, previous.newLeads),
    conversionPoints:
      current.conversionPercent === null || previous.conversionPercent === null
        ? null
        : round1(current.conversionPercent - previous.conversionPercent),
    wonValueCentsPercent: percentChange(current.wonValueCents, previous.wonValueCents),
    wonCountPercent: percentChange(current.wonCount, previous.wonCount),
    avgTicketPercent: percentChange(current.avgTicketCents, previous.avgTicketCents),
  }
}

export function periodNumbers(metrics: {
  newLeads: number
  wonCount: number
  wonValueCents: number
  lostCount: number
}): PeriodNumbers {
  const { newLeads, wonCount, wonValueCents, lostCount } = metrics
  return {
    newLeads,
    wonCount,
    wonValueCents,
    lostCount,
    conversionPercent: percent(wonCount, wonCount + lostCount),
    avgTicketCents: wonCount > 0 ? Math.round(wonValueCents / wonCount) : null,
  }
}

function daysSince(date: Date, now: Date): number {
  return Math.max(0, (now.getTime() - date.getTime()) / DAY_MS)
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10
}

function percent(part: number, whole: number): number | null {
  if (whole === 0) return null
  return Math.round((part / whole) * 1000) / 10
}

function memberName(member: TeamMember): string {
  return member.name?.trim() || member.email
}

/** Quem entra nos números: um conjunto de responsáveis (null = todos) e se
 * os leads sem responsável contam. */
interface Selection {
  userIds: ReadonlySet<string> | null
  includeUnassigned: boolean
}

function matches(selection: Selection, assignedUserId: string | null): boolean {
  if (assignedUserId === null) return selection.includeUnassigned
  return selection.userIds === null || selection.userIds.has(assignedUserId)
}

export function salesFunnelMetrics(
  funnel: FunnelRecord,
  openLeads: OpenLeadSnapshot[],
  wonCount: number,
  now: Date,
): FunnelStageMetrics[] {
  const inFunnel = openLeads.filter((lead) => lead.funnelId === funnel.id)
  const byStage = funnel.stages.map((stage) => inFunnel.filter((l) => l.stageId === stage.id))
  // alcançou(i) = em aberto nas etapas ≥ i + ganhos.
  const reached = byStage.map(
    (_, i) => byStage.slice(i).reduce((sum, leads) => sum + leads.length, 0) + wonCount,
  )
  return funnel.stages.map((stage, i) => {
    const leads = byStage[i] ?? []
    const next = i + 1 < reached.length ? (reached[i + 1] ?? 0) : wonCount
    return {
      id: stage.id,
      name: stage.name,
      color: stage.color,
      count: leads.length,
      valueCents: leads.reduce((sum, lead) => sum + lead.valueCents, 0),
      avgDaysInStage: average(leads.map((lead) => daysSince(lead.stageChangedAt, now))),
      conversionPercent: percent(next, reached[i] ?? 0),
    }
  })
}

/** Soma os números de um conjunto de responsáveis. */
function performanceOf(
  selection: Selection,
  openSales: OpenLeadSnapshot[],
  stats: AssigneePeriodStats[],
  /** Meta do período (já proporcional — ver goalForPeriod). */
  goalCents: number | null,
  now: Date,
): PerformanceMetrics {
  const leads = openSales.filter((lead) => matches(selection, lead.assignedUserId))
  const rows = stats.filter((row) => matches(selection, row.assignedUserId))
  const sum = (key: 'created' | 'wonCount' | 'wonValueCents' | 'lostCount') =>
    rows.reduce((total, row) => total + row[key], 0)
  const wonValueCents = sum('wonValueCents')
  return {
    openLeads: leads.length,
    newLeads: sum('created'),
    wonCount: sum('wonCount'),
    wonValueCents,
    lostCount: sum('lostCount'),
    conversionPercent: percent(sum('wonCount'), sum('wonCount') + sum('lostCount')),
    goalCents,
    goalPercent: goalCents ? Math.round((wonValueCents / goalCents) * 1000) / 10 : null,
    staleLeads: leads.filter((lead) => daysSince(lead.stageChangedAt, now) > STALE_DAYS.attention)
      .length,
  }
}

/** Falta pra meta e quanto vender por dia útil restante (ver GoalGap). */
export function goalGapOf(
  goalCents: number | null,
  soldCents: number,
  period: Pick<ResolvedPeriod, 'from' | 'to'>,
  now: Date,
): GoalGap | null {
  if (goalCents === null) return null
  const remainingCents = Math.max(0, goalCents - soldCents)
  const businessDaysLeft = remainingBusinessDays(period, now)
  return {
    goalCents,
    soldCents,
    remainingCents,
    reached: remainingCents === 0,
    inProgress: businessDaysLeft !== null,
    businessDaysLeft,
    perBusinessDayCents:
      businessDaysLeft && remainingCents > 0 ? Math.ceil(remainingCents / businessDaysLeft) : null,
  }
}

/** Tipo da tarefa → campo das atividades. */
const ACTIVITY_TYPES = {
  Ligação: 'calls',
  Reunião: 'meetings',
  Visita: 'visits',
  'Follow-up': 'followUps',
} as const

const NO_REASON = 'Sem motivo'

interface PeriodDiagnosticsTotals {
  firstResponse: { created: number; contacted: number; avgMinutes: number | null }
  salesCycle: { wonCount: number; avgDays: number | null }
  activities: Omit<DashboardDiagnostics['activities'], 'previousTotal' | 'deltaPercent'>
  lostReasons: DashboardDiagnostics['lostReasons']
}

/** Soma as linhas do diagnóstico de quem está no recorte. */
function diagnosticsTotals(
  selection: Selection,
  rows: PeriodDiagnosticsRows,
): PeriodDiagnosticsTotals {
  const mine = <T extends { assignedUserId: string | null }>(list: T[]) =>
    list.filter((row) => matches(selection, row.assignedUserId))

  const response = mine(rows.firstResponse)
  const created = response.reduce((sum, row) => sum + row.created, 0)
  const contacted = response.reduce((sum, row) => sum + row.contacted, 0)
  const responseSeconds = response.reduce((sum, row) => sum + row.totalResponseSeconds, 0)

  const cycle = mine(rows.salesCycle)
  const wonCount = cycle.reduce((sum, row) => sum + row.wonCount, 0)
  const cycleSeconds = cycle.reduce((sum, row) => sum + row.totalCycleSeconds, 0)

  const activities = { calls: 0, meetings: 0, visits: 0, followUps: 0 }
  for (const row of mine(rows.activities)) {
    const key = ACTIVITY_TYPES[row.type as keyof typeof ACTIVITY_TYPES]
    if (key) activities[key] += row.count
  }
  const proposals = mine(rows.proposals).reduce((sum, row) => sum + row.count, 0)

  const reasons = new Map<string, { reason: string; count: number; valueCents: number }>()
  for (const row of mine(rows.lostReasons)) {
    const reason = row.reason ?? NO_REASON
    const entry = reasons.get(reason) ?? { reason, count: 0, valueCents: 0 }
    entry.count += row.count
    entry.valueCents += row.valueCents
    reasons.set(reason, entry)
  }

  return {
    firstResponse: {
      created,
      contacted,
      avgMinutes: contacted > 0 ? Math.round(responseSeconds / contacted / 60) : null,
    },
    salesCycle: {
      wonCount,
      avgDays: wonCount > 0 ? round1(cycleSeconds / wonCount / (DAY_MS / 1000)) : null,
    },
    activities: {
      ...activities,
      proposals,
      total:
        activities.calls +
        activities.meetings +
        activities.visits +
        activities.followUps +
        proposals,
    },
    lostReasons: [...reasons.values()].sort(
      (a, b) =>
        b.count - a.count || b.valueCents - a.valueCents || a.reason.localeCompare(b.reason),
    ),
  }
}

function buildDiagnostics(
  current: PeriodDiagnosticsTotals,
  previous: PeriodDiagnosticsTotals,
): DashboardDiagnostics {
  return {
    firstResponse: {
      avgMinutes: current.firstResponse.avgMinutes,
      leadsCreated: current.firstResponse.created,
      contacted: current.firstResponse.contacted,
      withoutContact: current.firstResponse.created - current.firstResponse.contacted,
      previousAvgMinutes: previous.firstResponse.avgMinutes,
      deltaPercent: percentChange(
        current.firstResponse.avgMinutes,
        previous.firstResponse.avgMinutes,
      ),
    },
    salesCycle: {
      avgDays: current.salesCycle.avgDays,
      wonCount: current.salesCycle.wonCount,
      previousAvgDays: previous.salesCycle.avgDays,
      deltaPercent: percentChange(current.salesCycle.avgDays, previous.salesCycle.avgDays),
    },
    activities: {
      ...current.activities,
      previousTotal: previous.activities.total,
      deltaPercent: percentChange(current.activities.total, previous.activities.total),
    },
    lostReasons: current.lostReasons,
  }
}

/** Soma das metas (null se ninguém tiver meta). */
function sumGoals(members: TeamMember[]): number | null {
  const goals = members.map((m) => m.salesGoalCents).filter((g): g is number => g !== null)
  return goals.length > 0 ? goals.reduce((sum, g) => sum + g, 0) : null
}

export class GetManagementDashboardUseCase
  implements UseCase<GetManagementDashboardInput, ManagementDashboard>
{
  constructor(
    private readonly dashboardRepository: IManagementDashboardRepository,
    private readonly funnelRepository: IFunnelRepository,
    private readonly organizationRepository: IOrganizationRepository,
    private readonly membershipRepository: IMembershipRepository,
  ) {}

  async execute(input: GetManagementDashboardInput): Promise<ManagementDashboard> {
    const now = input.now ?? new Date()
    const resolved = resolvePeriod(input.period ?? 'month', now)
    const { start, end } = resolved
    const orgId = input.organizationId

    const today = resolvePeriod('today', now)
    const [
      funnels,
      openLeads,
      stats,
      previousStats,
      pendingQueue,
      organization,
      allMembers,
      diagnosticsRows,
      previousDiagnosticsRows,
      pendingTasks,
    ] = await Promise.all([
      this.funnelRepository.listByOrganization(orgId),
      this.dashboardRepository.listOpenLeads(orgId),
      this.dashboardRepository.statsByAssignee(orgId, start, end),
      this.dashboardRepository.statsByAssignee(orgId, resolved.previousStart, resolved.previousEnd),
      this.dashboardRepository.countPendingQueueOffers(orgId),
      this.organizationRepository.findById(orgId),
      this.membershipRepository.findActiveByOrganizationId(orgId),
      this.dashboardRepository.periodDiagnostics(orgId, start, end),
      this.dashboardRepository.periodDiagnostics(
        orgId,
        resolved.previousStart,
        resolved.previousEnd,
      ),
      this.dashboardRepository.pendingTasksByAssignee(orgId, today.start, today.end),
    ])
    const members = allMembers.filter((m) => m.status === 'ACTIVE')
    const byId = new Map(members.map((m) => [m.userId, m] as const))
    const sellers = members.filter((m) => m.role === Role.SELLER)
    const supervisors = members.filter((m) => m.role === Role.MANAGER)
    const teamOf = (supervisorId: string) =>
      sellers.filter((m) => m.supervisorUserId === supervisorId)

    // ── Recorte ──
    const viewerTeam = input.viewer.teamUserIds ?? []
    const isOwner = input.viewer.role === Role.ADMIN
    let base: Selection = { userIds: null, includeUnassigned: true }
    let scope: ManagementDashboard['scope'] = {
      kind: 'organization',
      label: organization?.name ?? 'Representação',
    }
    if (viewerTeam.length > 0) {
      base = { userIds: new Set([...viewerTeam, input.viewer.userId]), includeUnassigned: true }
      scope = { kind: 'team', label: 'Meu time' }
    }
    const visibleSellers = sellers.filter((m) => matches(base, m.userId))

    let selection = base
    // Meta mensal do recorte; nos números do período vira goalForPeriod.
    let goalCents: number | null =
      scope.kind === 'organization'
        ? resolveOrganizationGoal(organization?.salesGoalCents, members)
        : sumGoals(visibleSellers)
    let tableSellers = visibleSellers

    if (input.supervisorUserId) {
      const supervisor = byId.get(input.supervisorUserId)
      if (!isOwner || !supervisor || supervisor.role !== Role.MANAGER) {
        throw new AuthorizationError('Só o Dono filtra por supervisor.')
      }
      const team = teamOf(supervisor.userId)
      selection = {
        userIds: new Set([...team.map((m) => m.userId), supervisor.userId]),
        includeUnassigned: false,
      }
      scope = { kind: 'supervisor', label: `Time de ${memberName(supervisor)}` }
      goalCents = sumGoals(team)
      tableSellers = team
    }
    if (input.sellerUserId) {
      const seller = byId.get(input.sellerUserId)
      if (!seller || !matches(base, seller.userId)) {
        throw new AuthorizationError('Este vendedor não está na sua visão.')
      }
      selection = { userIds: new Set([seller.userId]), includeUnassigned: false }
      scope = { kind: 'seller', label: memberName(seller) }
      goalCents = seller.salesGoalCents
      tableSellers = sellers.filter((m) => m.userId === seller.userId)
    }

    const inSelection = (lead: { assignedUserId: string | null }) =>
      matches(selection, lead.assignedUserId)
    const salesFunnels = funnels.filter((f) => isSalesFunnelKind(f.kind))
    const backofficeFunnel = funnels.find((f) => f.kind === 'BACKOFFICE') ?? null
    const salesFunnelIds = new Set(salesFunnels.map((f) => f.id))
    const openSalesAll = openLeads.filter((lead) => salesFunnelIds.has(lead.funnelId))
    const openSales = openSalesAll.filter(inSelection)

    // ── Resumo ──
    const periodGoal = (monthly: number | null) => goalForPeriod(monthly, start, end)
    const totals = performanceOf(selection, openSalesAll, stats, periodGoal(goalCents), now)
    const currentNumbers = periodNumbers(totals)
    const previousNumbers = periodNumbers(
      performanceOf(selection, openSalesAll, previousStats, null, now),
    )
    let projectedCents: number | null = null
    if (resolved.preset === 'month') {
      const elapsed = now.getTime() - start.getTime()
      const total = end.getTime() - start.getTime()
      projectedCents = elapsed > 0 ? Math.round((totals.wonValueCents * total) / elapsed) : null
    }

    // ── Saúde (funis de vendas) ──
    const staleDays = openSales.map((lead) => daysSince(lead.stageChangedAt, now))

    // ── Diagnóstico do período ──
    const diagnostics = buildDiagnostics(
      diagnosticsTotals(selection, diagnosticsRows),
      diagnosticsTotals(selection, previousDiagnosticsRows),
    )

    // ── Ação do dia (retrato de agora) ──
    const myTasks = pendingTasks.filter((row) => matches(selection, row.assignedUserId))
    const withoutContact = openSales.filter(
      (lead) => lead.firstContactAt === null && lead.clientId === null,
    )
    const oldestWithoutContact = withoutContact.reduce<Date | null>(
      (oldest, lead) => (oldest === null || lead.createdAt < oldest ? lead.createdAt : oldest),
      null,
    )
    const dayActions: DayActions = {
      overdueTasks: myTasks.reduce((sum, row) => sum + row.overdue, 0),
      dueTodayTasks: myTasks.reduce((sum, row) => sum + row.dueToday, 0),
      leadsWithoutContact: withoutContact.length,
      oldestWithoutContactDays:
        oldestWithoutContact === null ? null : Math.floor(daysSince(oldestWithoutContact, now)),
      openPipelineCents: openSales.reduce((sum, lead) => sum + lead.valueCents, 0),
      openPipelineCount: openSales.length,
    }

    // ── Funil de vendas ──
    const chosen =
      salesFunnels.find((f) => f.id === input.funnelId) ??
      salesFunnels.find((f) => f.isDefault) ??
      salesFunnels[0] ??
      null
    const chosenWon = chosen
      ? (await this.dashboardRepository.wonInFunnelByAssignee(orgId, chosen.id))
          .filter(inSelection)
          .reduce((sum, row) => sum + row.count, 0)
      : 0

    // ── Funil ADM ──
    const backoffice: ManagementDashboard['backoffice'] =
      backofficeFunnel && backofficeFunnel.isActive !== false
        ? buildBackofficeSummary(
            backofficeFunnel,
            openLeads.filter(inSelection),
            (userId) => {
              const seller = byId.get(userId)
              return seller ? memberName(seller) : null
            },
            now,
          )
        : null

    // ── Pós-venda (inadimplência) ──
    const postSaleFunnel = funnels.find((f) => f.kind === 'POST_SALE') ?? null
    let postSale: ManagementDashboard['postSale'] = null
    if (postSaleFunnel) {
      const inPostSale = openLeads.filter(
        (lead) => lead.funnelId === postSaleFunnel.id && inSelection(lead),
      )
      const stages = postSaleFunnel.stages.map((stage) => ({
        id: stage.id,
        name: stage.name,
        color: stage.color,
        count: inPostSale.filter((lead) => lead.stageId === stage.id).length,
      }))
      postSale = {
        id: postSaleFunnel.id,
        stages,
        activeCount: inPostSale.length,
        lateCount: stages.find((stage) => stage.name === POST_SALE_LATE_STAGE)?.count ?? 0,
      }
    }

    // ── Desempenho ──
    const sellerRows: SellerPerformance[] = tableSellers
      .map((seller) => {
        const supervisor = seller.supervisorUserId ? byId.get(seller.supervisorUserId) : undefined
        return {
          userId: seller.userId,
          name: memberName(seller),
          avatarUrl: seller.avatarUrl,
          supervisorName: supervisor ? memberName(supervisor) : null,
          ...performanceOf(
            { userIds: new Set([seller.userId]), includeUnassigned: false },
            openSalesAll,
            stats,
            periodGoal(seller.salesGoalCents),
            now,
          ),
        }
      })
      .sort((a, b) => b.wonValueCents - a.wonValueCents || b.wonCount - a.wonCount)

    let supervisorRows: SupervisorPerformance[] | null = null
    if (isOwner && scope.kind === 'organization') {
      supervisorRows = supervisors.map((supervisor) => {
        const team = teamOf(supervisor.userId)
        return {
          userId: supervisor.userId,
          name: memberName(supervisor),
          teamSize: team.length,
          ...performanceOf(
            {
              userIds: new Set([...team.map((m) => m.userId), supervisor.userId]),
              includeUnassigned: false,
            },
            openSalesAll,
            stats,
            periodGoal(sumGoals(team)),
            now,
          ),
        }
      })
      const unlinked = sellers.filter((m) => !m.supervisorUserId || !byId.has(m.supervisorUserId))
      if (unlinked.length > 0 && supervisors.length > 0) {
        supervisorRows.push({
          userId: null,
          name: 'Sem supervisor',
          teamSize: unlinked.length,
          ...performanceOf(
            { userIds: new Set(unlinked.map((m) => m.userId)), includeUnassigned: false },
            openSalesAll,
            stats,
            periodGoal(sumGoals(unlinked)),
            now,
          ),
        })
      }
      supervisorRows.sort(
        (a, b) =>
          Number(a.userId === null) - Number(b.userId === null) ||
          b.wonValueCents - a.wonValueCents,
      )
    }

    return {
      period: resolved.preset,
      periodStart: start,
      periodEnd: end,
      periodFrom: resolved.from,
      periodTo: resolved.to,
      periodLabel: resolved.label,
      comparison: {
        start: resolved.previousStart,
        end: resolved.previousEnd,
        from: resolved.previousFrom,
        to: resolved.previousTo,
        label: resolved.previousLabel,
        previous: previousNumbers,
        deltas: periodDeltas(currentNumbers, previousNumbers),
      },
      scope,
      filters: {
        supervisors: isOwner
          ? supervisors.map((m) => ({ userId: m.userId, name: memberName(m) }))
          : [],
        sellers: visibleSellers.map((m) => ({ userId: m.userId, name: memberName(m) })),
      },
      summary: {
        openLeads: totals.openLeads,
        newLeads: totals.newLeads,
        wonCount: totals.wonCount,
        wonValueCents: totals.wonValueCents,
        lostCount: totals.lostCount,
        conversionPercent: currentNumbers.conversionPercent,
        avgTicketCents: currentNumbers.avgTicketCents,
        goalCents: periodGoal(goalCents),
        projectedCents,
      },
      goalGap: goalGapOf(periodGoal(goalCents), totals.wonValueCents, resolved, now),
      diagnostics,
      dayActions,
      health: {
        unassigned: openSales.filter((lead) => !lead.assignedUserId).length,
        staleAttention: staleDays.filter((d) => d > STALE_DAYS.attention).length,
        staleRisk: staleDays.filter((d) => d > STALE_DAYS.risk).length,
        pendingQueue,
      },
      salesFunnels: salesFunnels.map((f) => ({ id: f.id, name: f.name })),
      salesFunnel: chosen
        ? {
            id: chosen.id,
            name: chosen.name,
            stages: salesFunnelMetrics(chosen, openSales, chosenWon, now),
            wonCount: chosenWon,
          }
        : null,
      backoffice,
      postSale,
      sellers: sellerRows,
      supervisors: supervisorRows,
    }
  }
}
