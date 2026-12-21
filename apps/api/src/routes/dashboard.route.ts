// Rotas do painel do início.
//
// GET /dashboard/me/monthly — números do mês do próprio usuário na organização
//                             ativa: agendamentos (Reuniões com prazo no mês),
//                             visitas realizadas (dessas, as concluídas), valor
//                             ganho e tíquete médio. Qualquer papel — só olha
//                             os dados de quem está logado.
// GET /dashboard/me/xp      — XP do mês (por tipo de ação) e nível pelo XP
//                             acumulado (GetMyXpUseCase). Do usuário logado.
// GET /dashboard/me/achievements — Mural de Conquistas do Perfil (primeira
//                             cota, marcos de crédito vendido, primeira
//                             assembleia e contemplação) — GetMyAchievementsUseCase.
// GET /dashboard/me/engagement — "Engajamento operacional" do Perfil: leads
//                             atendidos, simulações, propostas e cotas fechadas
//                             do usuário nos últimos 30 dias (GetMyEngagementUseCase).
//                             Qualquer papel — só os dados de quem está logado.
//                             O Administrativo (BACKOFFICE) tem engajamento, XP
//                             e Mural próprios (cotas efetivadas, checklist,
//                             parcelas conferidas, tarefas).
// GET /dashboard/me/streak  — ofensiva do Perfil: dias seguidos com atividade
//                             de trabalho, recorde e a semana atual (ver
//                             GetMyStreakUseCase). Do usuário, em todas as
//                             organizações.
// GET /dashboard/backoffice — início do Administrativo: o funil ADM por etapa
//                             (GetBackofficeDashboardUseCase; lead.read)
// GET /dashboard/ranking    — ranking (?period=week|month, padrão mês) dos Vendedores da organização
//                             ativa (valor e clientes ganhos, meta, ofensiva) +
//                             meta da operação. Qualquer papel — é o painel
//                             aberto a partir do início (GetSalesRankingUseCase).
// GET /dashboard/ranking/activities — "corrida" de ligações e visitas
//                             concluídas (?period=week|month, padrão semana)
//                             (GetActivityRankingUseCase). Qualquer papel.
// GET /dashboard/management — início do Dono e do Supervisor (reports.read):
//                             resumo do período (ver "Período" abaixo), com o
//                             comparativo do período anterior, saúde do
//                             pipeline, funil de vendas
//                             (?funnelId, padrão o funil padrão), funil ADM e
//                             desempenho por vendedor/supervisor. Recorte pelo
//                             papel (Supervisor com time vê o time) e pelos
//                             filtros ?sellerUserId e ?supervisorUserId (só o
//                             Dono) (GetManagementDashboardUseCase).
// GET /dashboard/me/performance — o mesmo painel, pro próprio usuário (a home
//                             do Vendedor): números do período, saúde e funil
//                             só dos leads dele (?period, ?funnelId). O
//                             recorte é forçado no servidor e a resposta sai
//                             sem colegas, fila, ADM nem Pós-venda.
// GET /dashboard/master     — início do Master (network.read): comparativo
//                             das Representações ligadas a ele e ranking
//                             unificado dos vendedores (?period, como acima)
//                             (GetMasterDashboardUseCase).
// GET /dashboard/master/representations/:id — o painel do Dono de uma das
//                             Representações do Master, só leitura (mesmos
//                             filtros do /dashboard/management)
//                             (GetMasterRepresentationDashboardUseCase).
// GET /dashboard/master/backoffice/representations — Representações ligadas
//                             ao Master, pro kanban ADM da rede
//                             (network.backoffice): [{ id, name }] por nome.
//                             Os cards o web busca em cada uma, com o
//                             X-Organization-Id dela (o Administrativo do
//                             Master entra nelas como Administrativo).
//
// Período (management, me/performance, master e master/representations):
//   ?period=today|week|month|last_month|custom (padrão month) e, no custom,
//   ?from=AAAA-MM-DD&to=AAAA-MM-DD (inclusivas, from ≤ to, até
//   MAX_CUSTOM_PERIOD_DAYS dias). Fuso America/Recife (shared/period.ts).
//   Inválido → 400. A resposta traz periodFrom/periodTo/periodLabel e
//   comparison (período anterior, números e variações).
//
// Roda authMiddleware → tenantMiddleware (→ requirePermission onde indicado).

import type {
  IAchievementsRepository,
  IAuthProvider,
  IEngagementRepository,
  IFunnelRepository,
  ILeadRepository,
  IManagementDashboardRepository,
  IMembershipRepository,
  IOrganizationRepository,
  IStreakRepository,
  ITaskRepository,
  IUserRepository,
} from '@sylocrm/application'
import {
  MAX_CUSTOM_PERIOD_DAYS,
  PERIOD_PRESETS,
  type PeriodSelection,
  resolvePeriod,
} from '@sylocrm/application'
import {
  GetActivityRankingUseCase,
  GetBackofficeDashboardUseCase,
  GetManagementDashboardUseCase,
  GetMasterDashboardUseCase,
  GetMasterRepresentationDashboardUseCase,
  GetMyAchievementsUseCase,
  GetMyEngagementUseCase,
  GetMyMonthlyStatsUseCase,
  GetMyStreakUseCase,
  GetMyXpUseCase,
  GetSalesRankingUseCase,
  findOrganizationNetwork,
} from '@sylocrm/application'
import { AuthorizationError, Permission, Role, ValidationError } from '@sylocrm/domain'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { denyRole, requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface DashboardRouteOptions {
  authProvider: IAuthProvider
  userRepository: IUserRepository
  membershipRepository: IMembershipRepository
  organizationRepository: IOrganizationRepository
  taskRepository: ITaskRepository
  leadRepository: ILeadRepository
  streakRepository: IStreakRepository
  funnelRepository: IFunnelRepository
  managementDashboardRepository: IManagementDashboardRepository
  engagementRepository: IEngagementRepository
  achievementsRepository: IAchievementsRepository
}

const rankingQuerySchema = z.object({ period: z.enum(['week', 'month']).optional() })
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const periodQuerySchema = z.object({
  period: z.enum(PERIOD_PRESETS).optional(),
  from: localDate.optional(),
  to: localDate.optional(),
})
// Painel do Master: a rede toda ou só uma Representação dela.
const masterQuerySchema = periodQuerySchema.extend({
  representationId: z.string().uuid().optional(),
  /** Diretoria: só as Representações deste Master. */
  masterId: z.string().uuid().optional(),
})
const managementQuerySchema = periodQuerySchema.extend({
  funnelId: z.string().uuid().optional(),
  sellerUserId: z.string().uuid().optional(),
  supervisorUserId: z.string().uuid().optional(),
})

type PeriodQuery = z.infer<typeof periodQuerySchema>

/** ?period/?from/?to → o período do painel, ou a mensagem do 400. from/to
 * sem period valem como custom; com outro preset, são ignorados. */
function periodSelectionOf(
  query: PeriodQuery,
): { ok: true; period: PeriodSelection | undefined } | { ok: false; message: string } {
  const isCustom = query.period === 'custom' || (!query.period && (query.from || query.to))
  if (!isCustom) {
    return { ok: true, period: query.period === 'custom' ? undefined : query.period }
  }
  if (!query.from || !query.to) {
    return { ok: false, message: 'Informe a data inicial e a final do período.' }
  }
  const period = { from: query.from, to: query.to }
  try {
    resolvePeriod(period, new Date())
  } catch (error) {
    if (error instanceof ValidationError) {
      return {
        ok: false,
        message: `Período inválido: datas reais, início antes do fim e até ${MAX_CUSTOM_PERIOD_DAYS} dias.`,
      }
    }
    throw error
  }
  return { ok: true, period }
}

/** Datas do painel em ISO (o resto do JSON já serializa Date assim). */
function serializePeriod<
  T extends { periodStart: Date; periodEnd: Date; comparison: { start: Date; end: Date } },
>(dashboard: T) {
  return {
    ...dashboard,
    periodStart: dashboard.periodStart.toISOString(),
    periodEnd: dashboard.periodEnd.toISOString(),
    comparison: {
      ...dashboard.comparison,
      start: dashboard.comparison.start.toISOString(),
      end: dashboard.comparison.end.toISOString(),
    },
  }
}

function invalidPeriod(message: string) {
  return { error: message, code: 'VALIDATION_ERROR', status: 400 }
}

export const dashboardRoute: FastifyPluginAsync<DashboardRouteOptions> = async (
  fastify,
  options,
) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )
  const getMyMonthlyStats = new GetMyMonthlyStatsUseCase(
    options.taskRepository,
    options.leadRepository,
  )
  const getMyStreak = new GetMyStreakUseCase(options.streakRepository)
  const getSalesRanking = new GetSalesRankingUseCase(
    options.membershipRepository,
    options.leadRepository,
    options.organizationRepository,
    options.streakRepository,
  )

  const getActivityRanking = new GetActivityRankingUseCase(
    options.membershipRepository,
    options.taskRepository,
    options.streakRepository,
  )

  const getManagementDashboard = new GetManagementDashboardUseCase(
    options.managementDashboardRepository,
    options.funnelRepository,
    options.organizationRepository,
    options.membershipRepository,
  )

  const getMasterDashboard = new GetMasterDashboardUseCase(
    getManagementDashboard,
    options.organizationRepository,
  )
  const getMasterRepresentationDashboard = new GetMasterRepresentationDashboardUseCase(
    getManagementDashboard,
    options.organizationRepository,
  )

  // ── GET /dashboard/master/backoffice/representations ──────────────────────
  fastify.get(
    '/dashboard/master/backoffice/representations',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.NETWORK_BACKOFFICE),
      ],
    },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const network = await findOrganizationNetwork(
        options.organizationRepository,
        context.currentMembership.organizationId,
      )
      const representations = network.representations.map(({ id, name, masterId, masterName }) => ({
        id,
        name,
        masterId,
        masterName,
      }))
      return { representations, masters: network.masters }
    },
  )

  // ── GET /dashboard/master ─────────────────────────────────────────────────
  fastify.get(
    '/dashboard/master',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.NETWORK_READ)],
    },
    async (request, reply) => {
      const query = masterQuerySchema.safeParse(request.query)
      if (!query.success) return reply.status(400).send(invalidPeriod('Período inválido.'))
      const period = periodSelectionOf(query.data)
      if (!period.ok) return reply.status(400).send(invalidPeriod(period.message))
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const dashboard = await getMasterDashboard.execute({
          masterOrganizationId: context.currentMembership.organizationId,
          userId: context.userId,
          representationId: query.data.representationId,
          masterId: query.data.masterId,
          period: period.period,
        })
        return serializePeriod(dashboard)
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /dashboard/master/representations/:id ─────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/dashboard/master/representations/:id',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.NETWORK_READ)],
    },
    async (request, reply) => {
      const query = managementQuerySchema.safeParse(request.query)
      if (!query.success) {
        return reply
          .status(400)
          .send({ error: 'Filtro inválido.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const period = periodSelectionOf(query.data)
      if (!period.ok) return reply.status(400).send(invalidPeriod(period.message))
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const dashboard = await getMasterRepresentationDashboard.execute({
          masterOrganizationId: context.currentMembership.organizationId,
          representationId: request.params.id,
          userId: context.userId,
          period: period.period,
          funnelId: query.data.funnelId,
          sellerUserId: query.data.sellerUserId,
          supervisorUserId: query.data.supervisorUserId,
        })
        return serializePeriod(dashboard)
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /dashboard/management ─────────────────────────────────────────────
  fastify.get(
    '/dashboard/management',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.REPORTS_READ)],
    },
    async (request, reply) => {
      const query = managementQuerySchema.safeParse(request.query)
      if (!query.success) {
        return reply
          .status(400)
          .send({ error: 'Filtro inválido.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const period = periodSelectionOf(query.data)
      if (!period.ok) return reply.status(400).send(invalidPeriod(period.message))
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const dashboard = await getManagementDashboard.execute({
          organizationId: context.currentMembership.organizationId,
          period: period.period,
          funnelId: query.data.funnelId,
          sellerUserId: query.data.sellerUserId,
          supervisorUserId: query.data.supervisorUserId,
          viewer: {
            userId: context.userId,
            role: context.currentMembership.role,
            teamUserIds: context.currentMembership.teamUserIds,
          },
        })
        return serializePeriod(dashboard)
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  const getBackofficeDashboard = new GetBackofficeDashboardUseCase(
    options.managementDashboardRepository,
    options.funnelRepository,
    options.membershipRepository,
  )

  // ── GET /dashboard/backoffice ─────────────────────────────────────────────
  // Início do Administrativo: o funil ADM por etapa (cards, tempo, parados e
  // os mais antigos). Precisa operar leads; o Vendedor recebe null.
  fastify.get(
    '/dashboard/backoffice',
    { preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      return getBackofficeDashboard.execute({
        organizationId: context.currentMembership.organizationId,
        role: context.currentMembership.role,
      })
    },
  )

  // O Administrativo não participa nem vê o ranking.
  const denyBackoffice = denyRole(Role.BACKOFFICE, 'O Administrativo não tem acesso ao ranking.')

  // ── GET /dashboard/ranking/activities ─────────────────────────────────────
  fastify.get(
    '/dashboard/ranking/activities',
    { preHandler: [authMiddleware, tenantMiddleware, denyBackoffice] },
    async (request, reply) => {
      const query = rankingQuerySchema.safeParse(request.query)
      if (!query.success) {
        return reply
          .status(400)
          .send({ error: 'Período inválido.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      const ranking = await getActivityRanking.execute({
        organizationId: context.currentMembership.organizationId,
        period: query.data.period,
      })
      return {
        ...ranking,
        periodStart: ranking.periodStart.toISOString(),
        periodEnd: ranking.periodEnd.toISOString(),
      }
    },
  )

  // ── GET /dashboard/ranking ────────────────────────────────────────────────
  fastify.get(
    '/dashboard/ranking',
    { preHandler: [authMiddleware, tenantMiddleware, denyBackoffice] },
    async (request, reply) => {
      const query = rankingQuerySchema.safeParse(request.query)
      if (!query.success) {
        return reply
          .status(400)
          .send({ error: 'Período inválido.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      const ranking = await getSalesRanking.execute({
        organizationId: context.currentMembership.organizationId,
        period: query.data.period,
      })
      return {
        ...ranking,
        periodStart: ranking.periodStart.toISOString(),
        periodEnd: ranking.periodEnd.toISOString(),
      }
    },
  )

  const getMyEngagement = new GetMyEngagementUseCase(
    options.engagementRepository,
    options.leadRepository,
  )

  const getMyAchievements = new GetMyAchievementsUseCase(options.achievementsRepository)

  const getMyXp = new GetMyXpUseCase(
    options.engagementRepository,
    options.leadRepository,
    options.streakRepository,
    getMyAchievements,
  )

  // ── GET /dashboard/me/xp ──────────────────────────────────────────────────
  fastify.get(
    '/dashboard/me/xp',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      return getMyXp.execute({
        organizationId: context.currentMembership.organizationId,
        userId: context.userId,
        role: context.currentMembership.role,
      })
    },
  )

  // ── GET /dashboard/me/achievements ────────────────────────────────────────
  fastify.get(
    '/dashboard/me/achievements',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const achievements = await getMyAchievements.execute({
        organizationId: context.currentMembership.organizationId,
        userId: context.userId,
        role: context.currentMembership.role,
      })
      return {
        achievements: achievements.map((a) => ({
          ...a,
          unlockedAt: a.unlockedAt?.toISOString() ?? null,
        })),
      }
    },
  )

  // ── GET /dashboard/me/engagement ──────────────────────────────────────────
  fastify.get(
    '/dashboard/me/engagement',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const engagement = await getMyEngagement.execute({
        organizationId: context.currentMembership.organizationId,
        userId: context.userId,
        role: context.currentMembership.role,
      })
      return {
        ...engagement,
        periodStart: engagement.periodStart.toISOString(),
        periodEnd: engagement.periodEnd.toISOString(),
      }
    },
  )

  // ── GET /dashboard/me/streak ──────────────────────────────────────────────
  fastify.get(
    '/dashboard/me/streak',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      return getMyStreak.execute({ userId: context.userId })
    },
  )

  // ── GET /dashboard/me/performance ─────────────────────────────────────────
  fastify.get(
    '/dashboard/me/performance',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request, reply) => {
      const query = managementQuerySchema
        .pick({ period: true, from: true, to: true, funnelId: true })
        .safeParse(request.query)
      if (!query.success) {
        return reply
          .status(400)
          .send({ error: 'Filtro inválido.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const period = periodSelectionOf(query.data)
      if (!period.ok) return reply.status(400).send(invalidPeriod(period.message))
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        // Sempre os leads de quem está vendo — nunca vem do cliente.
        const dashboard = await getManagementDashboard.execute({
          organizationId: context.currentMembership.organizationId,
          period: period.period,
          funnelId: query.data.funnelId,
          sellerUserId: context.userId,
          viewer: { userId: context.userId, role: context.currentMembership.role },
        })
        return {
          ...serializePeriod(dashboard),
          // Nada da equipe nem da representação.
          filters: { supervisors: [], sellers: [] },
          health: { ...dashboard.health, unassigned: 0, pendingQueue: 0 },
          backoffice: null,
          postSale: null,
          sellers: dashboard.sellers.filter((row) => row.userId === context.userId),
          supervisors: null,
        }
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /dashboard/me/monthly ─────────────────────────────────────────────
  fastify.get(
    '/dashboard/me/monthly',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const stats = await getMyMonthlyStats.execute({
        organizationId: context.currentMembership.organizationId,
        userId: context.userId,
      })
      return {
        ...stats,
        periodStart: stats.periodStart.toISOString(),
        periodEnd: stats.periodEnd.toISOString(),
      }
    },
  )
}
