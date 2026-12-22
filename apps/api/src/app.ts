// Fastify application factory.
//
// buildApp() creates and configures the Fastify instance without starting it.
// This pattern makes the app testable (inject requests without binding a port)
// and allows multiple instances in tests if needed.
//
// deps: dependency injection for auth adapters. Optional — defaults to no-op
// adapters when Supabase env vars are not configured (development without credentials).

import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import type {
  IAchievementsRepository,
  IActivityLogRepository,
  IAdministratorRepository,
  IApiKeyRepository,
  IAuthProvider,
  IChatRepository,
  ICommissionRepository,
  IEngagementRepository,
  IFunnelRepository,
  ILeadAdhesionRepository,
  ILeadChecklistRepository,
  ILeadProposalRepository,
  ILeadQueueRepository,
  ILeadRepository,
  IMailSender,
  IManagementDashboardRepository,
  IMembershipRepository,
  INotificationRepository,
  IOrganizationDeletionRepository,
  IOrganizationRepository,
  IPostSalePaymentRepository,
  IPushActionTokens,
  IPushSubscriptionRepository,
  IStorageProvider,
  IStreakRepository,
  ITaskRepository,
  IUserRepository,
} from '@sylocrm/application'
import {
  AdministratorUseCases,
  ChatUseCases,
  CreateTaskUseCase,
  DEFAULT_LEAD_QUEUE_TIMEOUT_MINUTES,
  NO_OP_ACTIVITY_LOG,
  NO_OP_NOTIFICATIONS,
  SendAdhesionEmailUseCase,
} from '@sylocrm/application'
import Fastify from 'fastify'
import { env } from './config/env'
import { registerUuidParamGuard } from './lib/uuid-params'
import { activityRoute } from './routes/activity.route'
import { adhesionEmailRoute } from './routes/adhesion-email.route'
import { administratorsRoute } from './routes/administrators.route'
import { apiKeysRoute } from './routes/api-keys.route'
import { authRoute } from './routes/auth.route'
import { chatRoute } from './routes/chat.route'
import { commissionsRoute } from './routes/commissions.route'
import { dashboardRoute } from './routes/dashboard.route'
import { funnelsRoute } from './routes/funnels.route'
import { healthRoute } from './routes/health.route'
import { leadQueueRoute } from './routes/lead-queue.route'
import { leadsRoute } from './routes/leads.route'
import { notificationsRoute } from './routes/notifications.route'
import { organizationSettingsRoute } from './routes/organization-settings.route'
import { organizationsRoute } from './routes/organizations.route'
import { publicProposalsRoute } from './routes/public-proposals.route'
import { pushRoute } from './routes/push.route'
import { pwaRoute } from './routes/pwa.route'
import { tasksRoute } from './routes/tasks.route'
import { teamRoute } from './routes/team.route'
import { webhooksRoute } from './routes/webhooks.route'

export interface BuildAppDeps {
  authProvider: IAuthProvider
  membershipRepository: IMembershipRepository
  leadRepository: ILeadRepository
  organizationRepository: IOrganizationRepository
  organizationDeletionRepository: IOrganizationDeletionRepository
  userRepository: IUserRepository
  storageProvider: IStorageProvider
  funnelRepository: IFunnelRepository
  leadProposalRepository: ILeadProposalRepository
  taskRepository: ITaskRepository
  activityLogRepository: IActivityLogRepository
  notificationRepository: INotificationRepository
  apiKeyRepository: IApiKeyRepository
  leadQueueRepository: ILeadQueueRepository
  streakRepository: IStreakRepository
  leadAdhesionRepository: ILeadAdhesionRepository
  leadChecklistRepository: ILeadChecklistRepository
  postSalePaymentRepository: IPostSalePaymentRepository
  commissionRepository: ICommissionRepository
  managementDashboardRepository: IManagementDashboardRepository
  engagementRepository: IEngagementRepository
  achievementsRepository: IAchievementsRepository
  pushSubscriptionRepository: IPushSubscriptionRepository
  /** Chave VAPID pública; null = Web Push desligado. */
  vapidPublicKey: string | null
  /** Token dos botões Aceitar/Recusar do push; null = push desligado. */
  pushActionTokens: IPushActionTokens | null
  /** Rejeita quando o banco não responde; usado pelo /health. */
  checkDatabase?: () => Promise<void>
  /** Chat interno; sem banco, nenhuma conversa existe. */
  chatRepository: IChatRepository
  /** Administradoras de consórcio da organização. */
  administratorRepository: IAdministratorRepository
  /** Envio de e-mail pelo CRM (ficha de adesão); null = não configurado. */
  mailSender: IMailSender | null
}

/** Sem banco: nenhuma conversa existe e nada é gravado. */
const NO_OP_CHAT_REPOSITORY: IChatRepository = {
  findOrCreateClientConversation: async () => {
    throw new Error('Database not configured — cannot open conversations.')
  },
  findOrCreateDirectConversation: async () => {
    throw new Error('Database not configured — cannot open conversations.')
  },
  findById: async () => null,
  listClientLeads: async () => [],
  listForUser: async () => [],
  summarize: async () => null,
  listMessages: async () => [],
  addMessage: async () => {
    throw new Error('Database not configured — cannot send messages.')
  },
  isParticipant: async () => false,
  listParticipantIds: async () => [],
  addParticipants: async () => {},
  markRead: async () => {},
  setArchived: async () => {},
  countUnreadConversations: async () => 0,
}

/** No-op auth provider used when Supabase env vars are not configured. */
function createNoOpAuthProvider(): IAuthProvider {
  return {
    verifyToken: async () => null,
    signOut: async () => {},
    createUser: async () => {
      throw new Error('Auth provider not configured — cannot create users.')
    },
    deleteUser: async () => {
      throw new Error('Auth provider not configured — cannot delete users.')
    },
  }
}

/** No-op membership repository used when database is not configured. */
function createNoOpMembershipRepository(): IMembershipRepository {
  return {
    findActiveByUserId: async () => [],
    findActiveByUserAndOrganization: async () => null,
    findByUserAndOrganization: async () => null,
    findActiveByOrganizationId: async () => [],
    findByOrganizationId: async () => [],
    findAllActive: async () => [],
    findAll: async () => [],
    create: async () => {
      throw new Error('Database not configured — cannot create memberships.')
    },
    deactivate: async () => {
      throw new Error('Database not configured — cannot deactivate memberships.')
    },
    reactivate: async () => {
      throw new Error('Database not configured — cannot reactivate memberships.')
    },
    updateSalesGoal: async () => {
      throw new Error('Database not configured — cannot update sales goals.')
    },
    updateTier: async () => {
      throw new Error('Database not configured — cannot update member tiers.')
    },
    updateRole: async () => {
      throw new Error('Database not configured — cannot update member roles.')
    },
    findPersonalGoal: async () => null,
    updatePersonalGoal: async () => {
      throw new Error('Database not configured — cannot update personal goals.')
    },
    removeAllForUser: async () => {
      throw new Error('Database not configured — cannot remove memberships.')
    },
    updateSupervisor: async () => {
      throw new Error('Database not configured — cannot update memberships.')
    },
    findTeamUserIds: async () => [],
    clearSupervisorLinks: async () => {},
    updateSectors: async () => {},
    findActiveUserIdsBySector: async () => [],
  }
}

/** No-op lead repository used when database is not configured. */
function createNoOpLeadRepository(): ILeadRepository {
  return {
    list: async (_filter, page, pageSize) => ({ items: [], total: 0, page, pageSize }),
    findById: async () => null,
    create: async () => {
      throw new Error('Database not configured — cannot create leads.')
    },
    update: async () => null,
    delete: async () => false,
    recordAssignmentChange: async () => {},
    listAssignmentHistory: async () => [],
    listComments: async () => [],
    createComment: async () => {
      throw new Error('Database not configured — cannot create comments.')
    },
    markFirstContact: async () => {},
    findByPhone: async () => null,
    sumWonValueCentsInDefaultFunnel: async () => 0,
    countWonInDefaultFunnel: async () => 0,
    wonTotalsByAssigneeInDefaultFunnel: async () => new Map(),
  }
}

/** No-op organization repository used when database is not configured. */
function createNoOpOrganizationRepository(): IOrganizationRepository {
  return {
    findChildOrganizationIds: async () => [],
    create: async () => {
      throw new Error('Database not configured — cannot create organizations.')
    },
    list: async () => [],
    findById: async () => null,
    update: async () => null,
  }
}

/** No-op user repository used when database is not configured. */
function createNoOpUserRepository(): IUserRepository {
  return {
    findById: async () => null,
    upsert: async () => {
      throw new Error('Database not configured — cannot upsert users.')
    },
    updateProfile: async () => {
      throw new Error('Database not configured — cannot update user profile.')
    },
    listPlatformAdmins: async () => [],
  }
}

/** No-op storage provider used when Supabase env vars are not configured. */
function createNoOpStorageProvider(): IStorageProvider {
  return {
    deleteFolderFiles: async () => {},
    uploadPublicFile: async () => {
      throw new Error('Storage provider not configured — cannot upload files.')
    },
    uploadPrivateFile: async () => {
      throw new Error('Storage provider not configured — cannot upload files.')
    },
    downloadPrivateFile: async () => {
      throw new Error('Storage provider not configured — cannot read files.')
    },
    createSignedUrl: async () => {
      throw new Error('Storage provider not configured — cannot read files.')
    },
    copyFile: async () => {
      throw new Error('Storage provider not configured — cannot copy files.')
    },
    deleteFiles: async () => {},
  }
}

/** No-op funnel repository used when database is not configured. */
function createNoOpFunnelRepository(): IFunnelRepository {
  return {
    listByOrganization: async () => [],
    findById: async () => null,
    create: async () => {
      throw new Error('Database not configured — cannot create funnels.')
    },
    update: async () => null,
    delete: async () => false,
    countLeadsByStage: async () => 0,
    countLeadsByFunnel: async () => 0,
  }
}

/** No-op lead proposal repository used when database is not configured. */
function createNoOpLeadProposalRepository(): ILeadProposalRepository {
  return {
    listByLead: async () => [],
    create: async () => {
      throw new Error('Database not configured — cannot create lead proposals.')
    },
    findById: async () => null,
    enableSharing: async () => {
      throw new Error('Database not configured — cannot share lead proposals.')
    },
    findByShareToken: async () => null,
    recordView: async () => {},
  }
}

/** No-op task repository used when database is not configured. */
function createNoOpTaskRepository(): ITaskRepository {
  return {
    list: async (_filter, page, pageSize) => ({ items: [], total: 0, page, pageSize }),
    findById: async () => null,
    create: async () => {
      throw new Error('Database not configured — cannot create tasks.')
    },
    update: async () => null,
    delete: async () => false,
    claim: async () => null,
    count: async () => 0,
    countByAssigneeAndType: async () => new Map(),
  }
}

/** No-op API key repository used when database is not configured. */
function createNoOpApiKeyRepository(): IApiKeyRepository {
  return {
    create: async () => {
      throw new Error('Database not configured — cannot create API keys.')
    },
    listActiveByOrganization: async () => [],
    revoke: async () => false,
    findActiveByHash: async () => null,
    markUsed: async () => {},
  }
}

/** No-op lead queue repository used when database is not configured — a fila
 * fica sempre desligada. */
function createNoOpLeadQueueRepository(): ILeadQueueRepository {
  return {
    getSettings: async (organizationId) => ({
      organizationId,
      enabled: false,
      timeoutMinutes: DEFAULT_LEAD_QUEUE_TIMEOUT_MINUTES,
      memberUserIds: [],
    }),
    saveSettings: async () => {
      throw new Error('Database not configured — cannot save the lead queue.')
    },
    listQueue: async () => [],
    markOffered: async () => {},
    listOfferedUserIds: async () => [],
    createOffer: async () => {
      throw new Error('Database not configured — cannot create lead offers.')
    },
    findOffer: async () => null,
    resolveOffer: async () => null,
    claimExpiredOffers: async () => [],
    listPendingOffers: async () => [],
  }
}

/** Front do Vite (porta 5173) aberto por um IP de rede local/privada. */
function isLocalNetworkDevOrigin(origin: string): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}):5173$/.test(
    origin,
  )
}

export function buildApp(deps?: Partial<BuildAppDeps>) {
  // Use provided deps or fall back to no-op adapters.
  // Real adapters are created in main.ts (composition root) from env vars.
  const resolvedDeps: BuildAppDeps = {
    authProvider: deps?.authProvider ?? createNoOpAuthProvider(),
    membershipRepository: deps?.membershipRepository ?? createNoOpMembershipRepository(),
    leadRepository: deps?.leadRepository ?? createNoOpLeadRepository(),
    organizationRepository: deps?.organizationRepository ?? createNoOpOrganizationRepository(),
    organizationDeletionRepository: deps?.organizationDeletionRepository ?? {
      deleteWithData: async () => null,
    },
    userRepository: deps?.userRepository ?? createNoOpUserRepository(),
    storageProvider: deps?.storageProvider ?? createNoOpStorageProvider(),
    funnelRepository: deps?.funnelRepository ?? createNoOpFunnelRepository(),
    leadProposalRepository: deps?.leadProposalRepository ?? createNoOpLeadProposalRepository(),
    taskRepository: deps?.taskRepository ?? createNoOpTaskRepository(),
    activityLogRepository: deps?.activityLogRepository ?? NO_OP_ACTIVITY_LOG,
    notificationRepository: deps?.notificationRepository ?? NO_OP_NOTIFICATIONS,
    apiKeyRepository: deps?.apiKeyRepository ?? createNoOpApiKeyRepository(),
    leadQueueRepository: deps?.leadQueueRepository ?? createNoOpLeadQueueRepository(),
    // Sem banco, ninguém tem ofensiva.
    streakRepository: deps?.streakRepository ?? {
      listActiveDays: async () => [],
      listActiveDaysByUser: async () => new Map(),
    },
    // Sem banco, nenhum aparelho fica inscrito.
    pushSubscriptionRepository: deps?.pushSubscriptionRepository ?? {
      save: async () => {
        throw new Error('Database not configured — cannot save push subscriptions.')
      },
      remove: async () => {},
      removeByEndpoint: async () => {},
      listByUserIds: async () => [],
    },
    vapidPublicKey: deps?.vapidPublicKey ?? null,
    pushActionTokens: deps?.pushActionTokens ?? null,
    chatRepository: deps?.chatRepository ?? NO_OP_CHAT_REPOSITORY,
    mailSender: deps?.mailSender ?? null,
    administratorRepository: deps?.administratorRepository ?? {
      list: async () => [],
      create: async () => {
        throw new Error('Database not configured — cannot save administrators.')
      },
      update: async () => null,
      delete: async () => false,
    },
    achievementsRepository: deps?.achievementsRepository ?? {
      listWonSales: async () => [],
      firstPostSaleStageAt: async () => null,
      firstChecklistItemAt: async () => null,
      listEffectiveQuotaDates: async () => [],
      listChecklistCheckDates: async () => [],
      firstPaymentCheckAt: async () => null,
      firstPostSaleStageMoveAt: async () => null,
    },
    engagementRepository: deps?.engagementRepository ?? {
      countLeadsWorked: async () => 0,
      proposalStats: async () => ({ created: 0, shared: 0, opened: 0 }),
      backofficeWork: async () => ({
        quotasEffective: 0,
        checklistItems: 0,
        documents: 0,
        paymentsPaid: 0,
        paymentsLate: 0,
        tasksCompleted: 0,
      }),
    },
    managementDashboardRepository: deps?.managementDashboardRepository ?? {
      listOpenLeads: async () => [],
      statsByAssignee: async () => [],
      countPendingQueueOffers: async () => 0,
      wonInFunnelByAssignee: async () => [],
      periodDiagnostics: async () => ({
        firstResponse: [],
        salesCycle: [],
        lostReasons: [],
        activities: [],
        proposals: [],
      }),
      pendingTasksByAssignee: async () => [],
    },
    postSalePaymentRepository: deps?.postSalePaymentRepository ?? {
      listOpenLeadsWithDueDay: async () => [],
      createAutoTask: async () => false,
      deleteOrphanAutoTasks: async () => 0,
      findOpenAutoTasks: async () => [],
      completeTasks: async () => {},
    },
    // Sem banco, ninguém tem comissão.
    commissionRepository: deps?.commissionRepository ?? {
      listByLead: async () => [],
      createMany: async () => {},
      findById: async () => null,
      update: async () => null,
      deleteUnpaid: async () => 0,
      list: async () => [],
      listUnpaidDueBy: async () => [],
      listSellers: async () => [],
      findSupervisorUserId: async () => null,
      setQuotaPercent: async () => {},
    },
    leadChecklistRepository: deps?.leadChecklistRepository ?? {
      listChecked: async () => [],
      check: async () => {
        throw new Error('Database not configured — cannot save checklist items.')
      },
      uncheck: async () => false,
    },
    leadAdhesionRepository: deps?.leadAdhesionRepository ?? {
      findByLead: async () => null,
      upsert: async () => {
        throw new Error('Database not configured — cannot save lead adhesions.')
      },
      listDocuments: async () => [],
      createDocument: async () => {
        throw new Error('Database not configured — cannot save documents.')
      },
      renameDocument: async () => null,
      deleteDocument: async () => null,
    },
  }

  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
    trustProxy: env.TRUST_PROXY,
  })

  // :id/:userId/… malformado → 404 da rota, nunca 500 do Postgres (22P02).
  registerUuidParamGuard(app)

  // Decorate request with auth properties (required for type safety)
  app.decorateRequest('authIdentity', undefined)
  app.decorateRequest('authContext', undefined)

  // ── Plugins ───────────────────────────────────────────────────────────────
  // CORS_ORIGIN aceita vários endereços separados por vírgula. Em
  // desenvolvimento também libera o front aberto pelo IP da rede local
  // (celular/outro PC acessando o Vite da máquina na porta 5173).
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  app.register(cors, {
    origin: (origin, callback) => {
      // Sem Origin = chamada fora do navegador (curl, webhook, outro servidor).
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
      if (env.NODE_ENV === 'development' && isLocalNetworkDevOrigin(origin)) {
        return callback(null, true)
      }
      callback(null, false)
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    // O navegador reaproveita a checagem CORS (OPTIONS) por 10 min em vez de
    // repeti-la antes de cada GET — o board da rede refaz dezenas por minuto.
    maxAge: 600,
  })

  // Respostas da API nunca ficam no cache do navegador: trazem dados de
  // clientes (LGPD) e o cache do front é o TanStack Query. Sem isso o Chrome
  // ainda enfileira GETs iguais (ex: /funnels de 20 Representações, que só
  // mudam o X-Organization-Id) esperando um poder servir o outro do cache.
  // Rotas que definem Cache-Control (ex: ícones do PWA) mantêm o delas.
  app.addHook('onSend', async (_request, reply, payload) => {
    if (!reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store')
    return payload
  })

  // Limite do plugin fica ACIMA dos limites de negócio (2MB do ícone, ver
  // icon-validation.ts; 10MB dos documentos da ficha de adesão).
  // Se fossem iguais, um arquivo maior que 2MB seria truncado exatamente no limite
  // pelo @fastify/multipart em vez de disparar nosso erro real — a rota acabaria
  // aceitando um arquivo corrompido em silêncio.
  app.register(multipart, {
    limits: { fileSize: 12 * 1024 * 1024 },
  })

  // ── Routes ────────────────────────────────────────────────────────────────
  app.register(healthRoute, { checkDatabase: deps?.checkDatabase })

  app.register(authRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    userRepository: resolvedDeps.userRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    storageProvider: resolvedDeps.storageProvider,
  })

  app.register(leadsRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    leadRepository: resolvedDeps.leadRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    funnelRepository: resolvedDeps.funnelRepository,
    leadProposalRepository: resolvedDeps.leadProposalRepository,
    leadAdhesionRepository: resolvedDeps.leadAdhesionRepository,
    leadChecklistRepository: resolvedDeps.leadChecklistRepository,
    postSalePaymentRepository: resolvedDeps.postSalePaymentRepository,
    commissionRepository: resolvedDeps.commissionRepository,
    storageProvider: resolvedDeps.storageProvider,
    activityLogRepository: resolvedDeps.activityLogRepository,
    notificationRepository: resolvedDeps.notificationRepository,
  })

  app.register(commissionsRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    commissionRepository: resolvedDeps.commissionRepository,
  })

  app.register(leadQueueRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    leadRepository: resolvedDeps.leadRepository,
    leadQueueRepository: resolvedDeps.leadQueueRepository,
    notificationRepository: resolvedDeps.notificationRepository,
    pushActionTokens: resolvedDeps.pushActionTokens,
  })

  app.register(publicProposalsRoute, {
    leadProposalRepository: resolvedDeps.leadProposalRepository,
    leadRepository: resolvedDeps.leadRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    notificationRepository: resolvedDeps.notificationRepository,
  })

  app.register(funnelsRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    funnelRepository: resolvedDeps.funnelRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
  })

  app.register(tasksRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    taskRepository: resolvedDeps.taskRepository,
    leadRepository: resolvedDeps.leadRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
    notificationRepository: resolvedDeps.notificationRepository,
  })

  app.register(adhesionEmailRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    sendAdhesionEmail: resolvedDeps.mailSender
      ? new SendAdhesionEmailUseCase(
          resolvedDeps.mailSender,
          resolvedDeps.userRepository,
          resolvedDeps.leadRepository,
          resolvedDeps.organizationRepository,
          resolvedDeps.administratorRepository,
          resolvedDeps.leadAdhesionRepository,
          resolvedDeps.storageProvider,
          resolvedDeps.activityLogRepository,
        )
      : null,
  })

  app.register(administratorsRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    administrators: new AdministratorUseCases(resolvedDeps.administratorRepository),
  })

  app.register(chatRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    chat: new ChatUseCases(
      resolvedDeps.chatRepository,
      resolvedDeps.leadRepository,
      resolvedDeps.organizationRepository,
      resolvedDeps.membershipRepository,
      new CreateTaskUseCase(
        resolvedDeps.taskRepository,
        resolvedDeps.leadRepository,
        resolvedDeps.organizationRepository,
        resolvedDeps.activityLogRepository,
        resolvedDeps.notificationRepository,
        resolvedDeps.membershipRepository,
      ),
      resolvedDeps.notificationRepository,
    ),
  })

  app.register(organizationsRoute, {
    authProvider: resolvedDeps.authProvider,
    userRepository: resolvedDeps.userRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    membershipRepository: resolvedDeps.membershipRepository,
    funnelRepository: resolvedDeps.funnelRepository,
    storageProvider: resolvedDeps.storageProvider,
    organizationDeletionRepository: resolvedDeps.organizationDeletionRepository,
  })

  app.register(dashboardRoute, {
    authProvider: resolvedDeps.authProvider,
    userRepository: resolvedDeps.userRepository,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    taskRepository: resolvedDeps.taskRepository,
    leadRepository: resolvedDeps.leadRepository,
    streakRepository: resolvedDeps.streakRepository,
    funnelRepository: resolvedDeps.funnelRepository,
    managementDashboardRepository: resolvedDeps.managementDashboardRepository,
    engagementRepository: resolvedDeps.engagementRepository,
    achievementsRepository: resolvedDeps.achievementsRepository,
  })

  app.register(teamRoute, {
    authProvider: resolvedDeps.authProvider,
    userRepository: resolvedDeps.userRepository,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    leadRepository: resolvedDeps.leadRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
  })

  app.register(organizationSettingsRoute, {
    authProvider: resolvedDeps.authProvider,
    organizationRepository: resolvedDeps.organizationRepository,
    membershipRepository: resolvedDeps.membershipRepository,
    storageProvider: resolvedDeps.storageProvider,
    userRepository: resolvedDeps.userRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
  })

  app.register(activityRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
  })

  app.register(notificationsRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    notificationRepository: resolvedDeps.notificationRepository,
  })

  app.register(apiKeysRoute, {
    authProvider: resolvedDeps.authProvider,
    membershipRepository: resolvedDeps.membershipRepository,
    organizationRepository: resolvedDeps.organizationRepository,
    userRepository: resolvedDeps.userRepository,
    apiKeyRepository: resolvedDeps.apiKeyRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
  })

  app.register(pwaRoute, {
    organizationRepository: resolvedDeps.organizationRepository,
    allowedOrigins,
  })

  app.register(pushRoute, {
    authProvider: resolvedDeps.authProvider,
    pushSubscriptionRepository: resolvedDeps.pushSubscriptionRepository,
    vapidPublicKey: resolvedDeps.vapidPublicKey,
  })

  app.register(webhooksRoute, {
    apiKeyRepository: resolvedDeps.apiKeyRepository,
    leadRepository: resolvedDeps.leadRepository,
    funnelRepository: resolvedDeps.funnelRepository,
    membershipRepository: resolvedDeps.membershipRepository,
    activityLogRepository: resolvedDeps.activityLogRepository,
    notificationRepository: resolvedDeps.notificationRepository,
    leadQueueRepository: resolvedDeps.leadQueueRepository,
  })

  return app
}
