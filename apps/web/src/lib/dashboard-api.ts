// Chamadas HTTP do painel do início. Espelha apps/api/src/routes/dashboard.route.ts.

import { apiClient } from './api-client'

/** Números do mês do usuário logado — cards abaixo de Tarefas no início. */
export interface MyMonthlyStats {
  periodStart: string
  periodEnd: string
  /** Tarefas de Reunião com prazo no mês (qualquer status). */
  meetingsScheduled: number
  /** Dessas, as concluídas. */
  meetingsCompleted: number
  /** Tarefas de Visita concluídas no mês (data da conclusão). */
  visitsCompleted: number
  /** Centavos de crédito dos leads ganhos no mês (funil padrão). */
  wonTotalCents: number
  wonCount: number
  /** Centavos; null quando não houve ganho no mês. */
  averageTicketCents: number | null
}

/** Ofensiva do Perfil — dias seguidos com atividade de trabalho no CRM. */
export interface MyStreak {
  /** Dias seguidos até hoje (ou até ontem, se hoje ainda não teve atividade). */
  current: number
  record: number
  todayDone: boolean
  /** Segunda a domingo da semana atual. 'off' = fim de semana sem
   * atividade, que não quebra a ofensiva. */
  week: { date: string; status: 'done' | 'missed' | 'off' | 'today' | 'future' }[]
}

export function getMyStreak(organizationId: string): Promise<MyStreak> {
  return apiClient.get<MyStreak>('/dashboard/me/streak', { organizationId })
}

/** Vendedor no ranking do mês. */
export interface SalesRankingEntry {
  userId: string
  name: string
  avatarUrl: string | null
  wonCount: number
  wonCents: number
  /** Meta do mês definida pelo gestor; null = sem meta. */
  goalCents: number | null
  /** Ganho no mês — a barra da meta usa este, mesmo no ranking da semana. */
  monthWonCents: number
  streakDays: number
}

export type SalesRankingPeriod = 'week' | 'month'

/** Ranking do mês — vendedores já na ordem (1º primeiro). */
export interface SalesRanking {
  period: SalesRankingPeriod
  periodStart: string
  periodEnd: string
  /** Sempre o mês — a meta da operação é mensal. */
  organization: { name: string; goalCents: number | null; achievedCents: number }
  sellers: SalesRankingEntry[]
}

/** Vendedor na "corrida" de ligações e visitas concluídas. */
export interface ActivityRankingEntry {
  userId: string
  name: string
  avatarUrl: string | null
  calls: number
  visits: number
  total: number
  streakDays: number
}

export interface ActivityRanking {
  period: SalesRankingPeriod
  periodStart: string
  periodEnd: string
  sellers: ActivityRankingEntry[]
}

export function getActivityRanking(
  organizationId: string,
  period: SalesRankingPeriod,
): Promise<ActivityRanking> {
  return apiClient.get<ActivityRanking>(`/dashboard/ranking/activities?period=${period}`, {
    organizationId,
  })
}

export function getSalesRanking(
  organizationId: string,
  period: SalesRankingPeriod,
): Promise<SalesRanking> {
  return apiClient.get<SalesRanking>(`/dashboard/ranking?period=${period}`, { organizationId })
}

export function getMyMonthlyStats(organizationId: string): Promise<MyMonthlyStats> {
  return apiClient.get<MyMonthlyStats>('/dashboard/me/monthly', { organizationId })
}

// ── Painel de gestão (início do Dono e do Supervisor) ────────────────────────

export type ManagementPeriod = 'today' | 'week' | 'month' | 'last_month' | 'custom'

/** Período escolhido nos painéis. No `custom`, `from`/`to` são datas
 * YYYY-MM-DD inclusivas (fuso de Recife, como a API). */
export interface DashboardPeriod {
  period: ManagementPeriod
  from: string | null
  to: string | null
}

export function periodSearchParams(selection: DashboardPeriod): URLSearchParams {
  const params = new URLSearchParams({ period: selection.period })
  if (selection.period === 'custom' && selection.from && selection.to) {
    params.set('from', selection.from)
    params.set('to', selection.to)
  }
  return params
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
  newLeadsPercent: number | null
  /** Pontos percentuais. */
  conversionPoints: number | null
  wonValueCentsPercent: number | null
  wonCountPercent: number | null
  avgTicketPercent: number | null
}

export interface PeriodComparison {
  start: string
  end: string
  from: string
  to: string
  /** "1–14 nov", "ontem", "novembro de 2026". */
  label: string
  previous: PeriodNumbers
  deltas: PeriodDeltas
}

/** Campos de período comuns aos painéis de gestão e do Master. */
export interface PeriodInfo {
  period: ManagementPeriod
  periodStart: string
  periodEnd: string
  /** Primeiro e último dia (inclusivo), YYYY-MM-DD. */
  periodFrom: string
  periodTo: string
  periodLabel: string
  comparison: PeriodComparison
}

export interface FunnelStageMetrics {
  id: string
  name: string
  color: string
  count: number
  valueCents: number
  avgDaysInStage: number | null
  conversionPercent: number | null
}

export interface BackofficeStageMetrics {
  id: string
  name: string
  color: string
  count: number
  avgDaysInStage: number | null
  staleCount: number
}

export interface PerformanceMetrics {
  openLeads: number
  newLeads: number
  wonCount: number
  wonValueCents: number
  lostCount: number
  /** Ganhos ÷ (ganhos + perdidos) fechados no período. */
  conversionPercent: number | null
  goalCents: number | null
  goalPercent: number | null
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

export interface ManagementFilters {
  sellerUserId: string | null
  /** Só o Dono. */
  supervisorUserId: string | null
}

/** Quanto falta pra meta e o ritmo necessário (GetManagementDashboardUseCase). */
export interface GoalGap {
  goalCents: number
  soldCents: number
  /** Meta − vendido, nunca negativo. */
  remainingCents: number
  reached: boolean
  /** O período termina hoje ou depois. */
  inProgress: boolean
  /** Dias úteis (seg–sex) que faltam, contando hoje; null em período encerrado. */
  businessDaysLeft: number | null
  /** null em período encerrado, meta batida ou sem dia útil restante. */
  perBusinessDayCents: number | null
}

export interface DashboardDiagnostics {
  firstResponse: {
    avgMinutes: number | null
    leadsCreated: number
    contacted: number
    withoutContact: number
    previousAvgMinutes: number | null
    /** Subir é pior. */
    deltaPercent: number | null
  }
  salesCycle: {
    avgDays: number | null
    wonCount: number
    previousAvgDays: number | null
    /** Subir é pior. */
    deltaPercent: number | null
  }
  activities: {
    calls: number
    meetings: number
    visits: number
    followUps: number
    proposals: number
    total: number
    previousTotal: number
    deltaPercent: number | null
  }
  /** Mais frequente primeiro. */
  lostReasons: { reason: string; count: number; valueCents: number }[]
}

export interface DayActions {
  overdueTasks: number
  dueTodayTasks: number
  leadsWithoutContact: number
  oldestWithoutContactDays: number | null
  openPipelineCents: number
  openPipelineCount: number
}

export interface ManagementDashboard extends PeriodInfo {
  scope: { kind: 'organization' | 'team' | 'supervisor' | 'seller'; label: string }
  filters: {
    supervisors: { userId: string; name: string }[]
    sellers: { userId: string; name: string }[]
  }
  /** Funil Pós-venda: cotas ativas por etapa e quantas estão atrasadas. */
  postSale: {
    id: string
    stages: { id: string; name: string; color: string; count: number }[]
    activeCount: number
    lateCount: number
  } | null
  sellers: SellerPerformance[]
  /** Comparativo de supervisores — só pro Dono, na representação inteira. */
  supervisors: SupervisorPerformance[] | null
  summary: {
    openLeads: number
    newLeads: number
    wonCount: number
    wonValueCents: number
    lostCount: number
    /** Ganhos ÷ (ganhos + perdidos) fechados no período. */
    conversionPercent: number | null
    avgTicketCents: number | null
    goalCents: number | null
    projectedCents: number | null
  }
  /** Falta pra meta do período; null sem meta. */
  goalGap: GoalGap | null
  diagnostics: DashboardDiagnostics
  /** Retrato de agora — não depende do período. */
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
}

/** Funil ADM por etapa — no início do Dono/Supervisor e do Administrativo. */
export interface BackofficeSummary {
  id: string
  /** O Dono pode renomear o ADM. Opcional enquanto a API antiga responde. */
  name?: string
  stages: BackofficeStageMetrics[]
  staleCount: number
  oldest: {
    leadId: string
    name: string
    stageName: string
    daysInStage: number
    sellerName: string | null
  }[]
}

/** Início do Administrativo: o funil ADM (null = sem ADM ou desligado). */
export function getBackofficeDashboard(
  organizationId: string,
): Promise<{ backoffice: BackofficeSummary | null }> {
  return apiClient.get<{ backoffice: BackofficeSummary | null }>('/dashboard/backoffice', {
    organizationId,
  })
}

export function getManagementDashboard(
  organizationId: string,
  period: DashboardPeriod,
  funnelId: string | null,
  filters: ManagementFilters,
): Promise<ManagementDashboard> {
  const params = periodSearchParams(period)
  if (funnelId) params.set('funnelId', funnelId)
  if (filters.sellerUserId) params.set('sellerUserId', filters.sellerUserId)
  if (filters.supervisorUserId) params.set('supervisorUserId', filters.supervisorUserId)
  return apiClient.get<ManagementDashboard>(`/dashboard/management?${params}`, { organizationId })
}

/** O mesmo painel só com os leads de quem está logado (home do Vendedor). O
 * servidor força o recorte e tira colegas, fila, ADM e Pós-venda. */
export function getMyPerformance(
  organizationId: string,
  period: DashboardPeriod,
  funnelId: string | null,
): Promise<ManagementDashboard> {
  const params = periodSearchParams(period)
  if (funnelId) params.set('funnelId', funnelId)
  return apiClient.get<ManagementDashboard>(`/dashboard/me/performance?${params}`, {
    organizationId,
  })
}

// ── Painel do Master (comparativo das Representações) ────────────────────────

export interface RepresentationPerformance {
  id: string
  name: string
  summary: ManagementDashboard['summary']
  comparison: PeriodComparison
  goalPercent: number | null
  health: ManagementDashboard['health']
  backoffice: { openCount: number; staleCount: number }
  postSale: { activeCount: number; lateCount: number }
  sellersCount: number
}

export interface NetworkSeller extends SellerPerformance {
  representationId: string
  representationName: string
}

export interface MasterDashboard extends PeriodInfo {
  totals: ManagementDashboard['summary'] & {
    goalPercent: number | null
    staleAttention: number
    backofficeStale: number
    postSaleLate: number
  }
  /** Pelo valor vendido no período, maior primeiro. */
  representations: RepresentationPerformance[]
  /** Vendedores de todas as Representações, pelo valor vendido no período. */
  sellers: NetworkSeller[]
  /** Todas as Representações da rede — as opções do filtro. Opcional enquanto
   * a API antiga (sem o campo) ainda responde. */
  network?: { id: string; name: string; masterId?: string }[]
  /** Masters da rede — na Diretoria, as opções do filtro por Master. */
  masters?: { id: string; name: string }[]
}

/** Filtros do painel da rede: uma Representação e/ou (na Diretoria) um Master. */
export interface NetworkDashboardFilter {
  representationId?: string | null
  masterId?: string | null
}

export function getMasterDashboard(
  organizationId: string,
  period: DashboardPeriod,
  filter: NetworkDashboardFilter = {},
): Promise<MasterDashboard> {
  const params = periodSearchParams(period)
  const rep = filter.representationId
    ? `&representationId=${encodeURIComponent(filter.representationId)}`
    : ''
  const master = filter.masterId ? `&masterId=${encodeURIComponent(filter.masterId)}` : ''
  return apiClient.get<MasterDashboard>(`/dashboard/master?${params}${rep}${master}`, {
    organizationId,
  })
}

// ── Engajamento operacional (Perfil) ─────────────────────────────────────────

export interface SellerEngagement {
  kind: 'seller'
  periodStart: string
  periodEnd: string
  leadsWorked: number
  leadsWorkedPrevious: number
  proposalsCreated: number
  proposalsShared: number
  proposalsOpened: number
  wonCount: number
  wonValueCents: number
}

/** Administrativo: o trabalho dele na operação (não vende). */
export interface BackofficeEngagement {
  kind: 'backoffice'
  periodStart: string
  periodEnd: string
  quotasEffective: number
  quotasEffectivePrevious: number
  checklistItems: number
  documents: number
  paymentsPaid: number
  paymentsLate: number
  tasksCompleted: number
}

export type MyEngagement = SellerEngagement | BackofficeEngagement

export function getMyEngagement(organizationId: string): Promise<MyEngagement> {
  return apiClient.get<MyEngagement>('/dashboard/me/engagement', { organizationId })
}

// ── Mural de Conquistas (Perfil) ─────────────────────────────────────────────

export interface Achievement {
  id:
    | 'first_quota'
    | 'sold_500k'
    | 'sold_1m'
    | 'sold_3m'
    | 'sold_5m'
    | 'sold_10m'
    | 'first_assembly'
    | 'first_contemplation'
    // Administrativo
    | 'first_effective'
    | 'effective_10'
    | 'effective_50'
    | 'effective_100'
    | 'checklist_100'
    | 'first_payment_check'
    | 'assembly_followed'
    | 'contemplation_followed'
  title: string
  description: string
  unlockedAt: string | null
  /** Metas com alvo: crédito vendido (centavos) ou quantidade. */
  progress: { current: number; target: number; unit: 'cents' | 'count' } | null
}

export function getMyAchievements(
  organizationId: string,
): Promise<{ achievements: Achievement[] }> {
  return apiClient.get<{ achievements: Achievement[] }>('/dashboard/me/achievements', {
    organizationId,
  })
}

// ── XP e nível (Perfil) ──────────────────────────────────────────────────────

export interface XpLevel {
  level: number
  name: string
  minXp: number
}

export interface MyXp {
  month: { items: { key: string; label: string; count: number; xp: number }[]; total: number }
  totalXp: number
  level: XpLevel
  nextLevel: XpLevel | null
  levels: XpLevel[]
}

export function getMyXp(organizationId: string): Promise<MyXp> {
  return apiClient.get<MyXp>('/dashboard/me/xp', { organizationId })
}
