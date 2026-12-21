// useDashboard — server state dos cards do início (ADR-04).

import { useQuery } from '@tanstack/react-query'
import {
  type DashboardPeriod,
  type ManagementFilters,
  type NetworkDashboardFilter,
  type SalesRankingPeriod,
  getActivityRanking,
  getBackofficeDashboard,
  getManagementDashboard,
  getMasterDashboard,
  getMyAchievements,
  getMyEngagement,
  getMyMonthlyStats,
  getMyPerformance,
  getMyStreak,
  getMyXp,
  getSalesRanking,
} from '../lib/dashboard-api'

/** O ranking fica aberto numa TV: atualiza sozinho a cada minuto. */
const RANKING_REFETCH_MS = 60_000

/** Ofensiva do usuário (é dele em todas as organizações; organizationId só
 * porque as rotas do painel passam pelo tenantMiddleware). */
export function useMyStreakQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'streak'],
    queryFn: () => getMyStreak(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

export function useSalesRankingQuery(organizationId: string | null, period: SalesRankingPeriod) {
  return useQuery({
    queryKey: ['dashboard', 'ranking', organizationId, period],
    queryFn: () => getSalesRanking(organizationId as string, period),
    enabled: Boolean(organizationId),
    refetchInterval: RANKING_REFETCH_MS,
    refetchIntervalInBackground: true,
  })
}

export function useActivityRankingQuery(
  organizationId: string | null,
  period: SalesRankingPeriod,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['dashboard', 'ranking', 'activities', organizationId, period],
    queryFn: () => getActivityRanking(organizationId as string, period),
    enabled: Boolean(organizationId) && enabled,
    refetchInterval: RANKING_REFETCH_MS,
    refetchIntervalInBackground: true,
  })
}

export function useMyMonthlyStatsQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'monthly', organizationId],
    queryFn: () => getMyMonthlyStats(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

/** Início do Administrativo — o funil ADM; atualiza sozinho a cada 2 minutos. */
export function useBackofficeDashboardQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'backoffice', organizationId],
    queryFn: () => getBackofficeDashboard(organizationId as string),
    enabled: Boolean(organizationId),
    refetchInterval: 2 * 60_000,
  })
}

/** Início do Dono e do Supervisor — atualiza sozinho a cada 2 minutos. */
export function useManagementDashboardQuery(
  organizationId: string | null,
  period: DashboardPeriod,
  funnelId: string | null,
  filters: ManagementFilters,
) {
  return useQuery({
    queryKey: ['dashboard', 'management', organizationId, period, funnelId, filters],
    queryFn: () => getManagementDashboard(organizationId as string, period, funnelId, filters),
    enabled: Boolean(organizationId),
    refetchInterval: 2 * 60_000,
    placeholderData: (previous) => previous,
  })
}

/** Painel do próprio Vendedor (mesmos números do gestor, só os leads dele). */
export function useMyPerformanceQuery(
  organizationId: string | null,
  period: DashboardPeriod,
  funnelId: string | null,
) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'performance', organizationId, period, funnelId],
    queryFn: () => getMyPerformance(organizationId as string, period, funnelId),
    enabled: Boolean(organizationId),
    refetchInterval: 2 * 60_000,
    placeholderData: (previous) => previous,
  })
}

/** Início do Master — comparativo das Representações ligadas a ele. */
export function useMasterDashboardQuery(
  organizationId: string | null,
  period: DashboardPeriod,
  filter: NetworkDashboardFilter = {},
) {
  return useQuery({
    queryKey: [
      'dashboard',
      'master',
      organizationId,
      period,
      filter.representationId ?? null,
      filter.masterId ?? null,
    ],
    queryFn: () => getMasterDashboard(organizationId as string, period, filter),
    enabled: Boolean(organizationId),
    // Pesado (o painel de cada Representação da rede): fresco por 2 min, pra
    // voltar à aba não recalcular tudo — a atualização vem do intervalo.
    staleTime: 2 * 60_000,
    refetchInterval: 2 * 60_000,
    placeholderData: (previous) => previous,
  })
}

/** "Engajamento operacional" do Perfil — últimos 30 dias do usuário. */
export function useMyEngagementQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'engagement', organizationId],
    queryFn: () => getMyEngagement(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

/** Mural de Conquistas do Perfil. */
export function useMyAchievementsQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'achievements', organizationId],
    queryFn: () => getMyAchievements(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

/** XP do mês e nível do Perfil. */
export function useMyXpQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'me', 'xp', organizationId],
    queryFn: () => getMyXp(organizationId as string),
    enabled: Boolean(organizationId),
  })
}
