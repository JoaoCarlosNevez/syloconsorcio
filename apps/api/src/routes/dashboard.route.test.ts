// Tests: dashboardRoute
//
// GET /dashboard/me/monthly — números do mês de quem está logado (qualquer
// papel).
// GET /dashboard/master     — comparativo da rede, só pra organização MASTER.

import type {
  IAuthProvider,
  ILeadRepository,
  IMembershipRepository,
  IOrganizationRepository,
  ITaskRepository,
  IUserRepository,
  UserMembership,
} from '@sylocrm/application'
import { OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'

const IDENTITY = { id: 'user-uuid', email: 'user@empresa.com' }
const ORG_ID = 'org-rep-01'
const AUTH_HEADERS = { authorization: 'Bearer valid-token', 'x-organization-id': ORG_ID }

/** Diagnóstico e ação do dia vazios — os testes que não olham pra eles. */
const NEW_INDICATORS = {
  periodDiagnostics: vi.fn().mockResolvedValue({
    firstResponse: [],
    salesCycle: [],
    lostReasons: [],
    activities: [],
    proposals: [],
  }),
  pendingTasksByAssignee: vi.fn().mockResolvedValue([]),
}

const SELLER_MEMBERSHIP: UserMembership = {
  organizationId: ORG_ID,
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Representação Teste',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  sectors: [],
  role: Role.SELLER,
  status: 'ACTIVE',
}

const NO_BACKOFFICE_WORK = {
  quotasEffective: 0,
  checklistItems: 0,
  documents: 0,
  paymentsPaid: 0,
  paymentsLate: 0,
  tasksCompleted: 0,
}

const NO_BACKOFFICE_ACHIEVEMENTS = {
  listEffectiveQuotaDates: vi.fn().mockResolvedValue([]),
  listChecklistCheckDates: vi.fn().mockResolvedValue([]),
  firstPaymentCheckAt: vi.fn().mockResolvedValue(null),
  firstPostSaleStageMoveAt: vi.fn().mockResolvedValue(null),
}

function buildAuthProvider(): IAuthProvider {
  return {
    verifyToken: vi.fn().mockResolvedValue(IDENTITY),
    signOut: vi.fn(),
    createUser: vi.fn(),
    deleteUser: vi.fn(),
  }
}

function buildUserRepository(): IUserRepository {
  return {
    findById: vi.fn().mockResolvedValue({
      id: IDENTITY.id,
      email: IDENTITY.email,
      name: null,
      isPlatformAdmin: false,
    }),
    upsert: vi.fn(),
    updateProfile: vi.fn(),
    listPlatformAdmins: vi.fn().mockResolvedValue([]),
  }
}

function buildMembershipRepository(membership: UserMembership): IMembershipRepository {
  return {
    findActiveByUserId: vi.fn().mockResolvedValue([membership]),
    findActiveByUserAndOrganization: vi.fn().mockResolvedValue(membership),
    findActiveByOrganizationId: vi.fn().mockResolvedValue([]),
    findAllActive: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    findByUserAndOrganization: vi.fn().mockResolvedValue(null),
    findByOrganizationId: vi.fn().mockResolvedValue([]),
    findAll: vi.fn().mockResolvedValue([]),
    deactivate: vi.fn(),
    reactivate: vi.fn(),
    updateSalesGoal: vi.fn(),
    updateTier: vi.fn(),
    updateRole: vi.fn(),
    findPersonalGoal: vi.fn().mockResolvedValue(null),
    updatePersonalGoal: vi.fn(),
    removeAllForUser: vi.fn(),
    updateSupervisor: vi.fn(),
    findTeamUserIds: vi.fn().mockResolvedValue([]),
    clearSupervisorLinks: vi.fn(),
    updateSectors: vi.fn(),
    findActiveUserIdsBySector: vi.fn().mockResolvedValue([]),
  }
}

function buildTestApp(membership: UserMembership) {
  const taskRepository = {
    count: vi.fn().mockResolvedValueOnce(6).mockResolvedValueOnce(4).mockResolvedValueOnce(3),
    countByAssigneeAndType: vi.fn().mockResolvedValue(new Map()),
  } as unknown as ITaskRepository
  const leadRepository = {
    sumWonValueCentsInDefaultFunnel: vi.fn().mockResolvedValue(300_000_00),
    countWonInDefaultFunnel: vi.fn().mockResolvedValue(2),
    markFirstContact: vi.fn(),
    wonTotalsByAssigneeInDefaultFunnel: vi.fn().mockResolvedValue(new Map()),
  } as unknown as ILeadRepository
  const streakRepository = {
    listActiveDays: vi.fn().mockResolvedValue(['2026-01-01', '2026-01-02']),
    listActiveDaysByUser: vi.fn().mockResolvedValue(new Map()),
  }
  const app = buildApp({
    authProvider: buildAuthProvider(),
    userRepository: buildUserRepository(),
    membershipRepository: buildMembershipRepository(membership),
    taskRepository,
    leadRepository,
    streakRepository,
  })
  return { app, taskRepository, leadRepository, streakRepository }
}

describe('GET /dashboard/me/monthly', () => {
  it('returns 401 when Authorization header is absent', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({ method: 'GET', url: '/dashboard/me/monthly' })

    expect(response.statusCode).toBe(401)
  })

  it('returns the logged-in seller’s monthly numbers', async () => {
    const { app, taskRepository } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/monthly',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      meetingsScheduled: 6,
      meetingsCompleted: 4,
      visitsCompleted: 3,
      wonTotalCents: 300_000_00,
      wonCount: 2,
      averageTicketCents: 150_000_00,
    })
    expect(taskRepository.count).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG_ID, assignedUserId: IDENTITY.id }),
    )
  })
})

describe('GET /dashboard/me/streak', () => {
  it("returns the logged-in user's streak", async () => {
    const { app, streakRepository } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/streak',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(streakRepository.listActiveDays).toHaveBeenCalledWith(IDENTITY.id)
    const body = response.json<{ record: number; week: unknown[] }>()
    expect(body.record).toBe(2)
    expect(body.week).toHaveLength(7)
  })

  it('returns 401 without a token', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({ method: 'GET', url: '/dashboard/me/streak' })

    expect(response.statusCode).toBe(401)
  })
})

describe('GET /dashboard/ranking', () => {
  it('is open to sellers and returns the month ranking', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/ranking',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ sellers: unknown[]; organization: { achievedCents: number } }>()
    expect(body.sellers).toEqual([])
    expect(body.organization.achievedCents).toBe(300_000_00)
  })

  it('accepts the week period and rejects an unknown one', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const week = await app.inject({
      method: 'GET',
      url: '/dashboard/ranking?period=week',
      headers: AUTH_HEADERS,
    })
    expect(week.statusCode).toBe(200)
    expect(week.json<{ period: string }>().period).toBe('week')

    const bad = await app.inject({
      method: 'GET',
      url: '/dashboard/ranking?period=ano',
      headers: AUTH_HEADERS,
    })
    expect(bad.statusCode).toBe(400)
  })

  it('keeps the Administrativo out of both rankings', async () => {
    const { app } = buildTestApp({ ...SELLER_MEMBERSHIP, role: Role.BACKOFFICE })

    for (const url of ['/dashboard/ranking', '/dashboard/ranking/activities']) {
      const response = await app.inject({ method: 'GET', url, headers: AUTH_HEADERS })
      expect(response.statusCode).toBe(403)
    }
  })

  it('returns 401 without a token', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({ method: 'GET', url: '/dashboard/ranking' })

    expect(response.statusCode).toBe(401)
  })
})

describe('GET /dashboard/ranking/activities', () => {
  it('is open to sellers and defaults to the week', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/ranking/activities',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<{ period: string; sellers: unknown[] }>()).toMatchObject({
      period: 'week',
      sellers: [],
    })
  })
})

describe('GET /dashboard/management', () => {
  const MANAGER_MEMBERSHIP: UserMembership = { ...SELLER_MEMBERSHIP, role: Role.MANAGER }

  it('returns 403 for a seller (no reports.read)', async () => {
    const { app } = buildTestApp(SELLER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('returns the management numbers for a supervisor', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(MANAGER_MEMBERSHIP),
      managementDashboardRepository: {
        listOpenLeads: vi.fn().mockResolvedValue([]),
        statsByAssignee: vi.fn().mockResolvedValue([
          {
            assignedUserId: 'seller-01',
            created: 4,
            lostCount: 1,
            wonCount: 2,
            wonValueCents: 300_000_00,
          },
        ]),
        countPendingQueueOffers: vi.fn().mockResolvedValue(0),
        wonInFunnelByAssignee: vi.fn().mockResolvedValue([]),
        ...NEW_INDICATORS,
      },
    })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?period=last_month',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      period: 'last_month',
      scope: { kind: 'organization' },
      summary: { newLeads: 4, wonCount: 2, wonValueCents: 300_000_00, projectedCents: null },
      health: { unassigned: 0, staleAttention: 0, staleRisk: 0, pendingQueue: 0 },
    })
  })

  it('returns 400 for an unknown period', async () => {
    const { app } = buildTestApp(MANAGER_MEMBERSHIP)

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?period=year',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(400)
  })
})

describe('GET /dashboard/management — período', () => {
  const MANAGER_MEMBERSHIP: UserMembership = { ...SELLER_MEMBERSHIP, role: Role.MANAGER }

  function buildPeriodApp() {
    const statsByAssignee = vi
      .fn()
      .mockResolvedValue([
        { assignedUserId: null, created: 2, lostCount: 0, wonCount: 1, wonValueCents: 100_00 },
      ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(MANAGER_MEMBERSHIP),
      managementDashboardRepository: {
        listOpenLeads: vi.fn().mockResolvedValue([]),
        statsByAssignee,
        countPendingQueueOffers: vi.fn().mockResolvedValue(0),
        wonInFunnelByAssignee: vi.fn().mockResolvedValue([]),
        ...NEW_INDICATORS,
      },
    })
    return { app, statsByAssignee }
  }

  it('queries the custom range (inclusive end, Recife time) and the same days before', async () => {
    const { app, statsByAssignee } = buildPeriodApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?period=custom&from=2026-12-01&to=2026-12-10',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(statsByAssignee).toHaveBeenCalledWith(
      ORG_ID,
      new Date('2026-12-01T03:00:00Z'),
      new Date('2026-12-11T03:00:00Z'),
    )
    expect(statsByAssignee).toHaveBeenCalledWith(
      ORG_ID,
      new Date('2026-11-21T03:00:00Z'),
      new Date('2026-12-01T03:00:00Z'),
    )
    expect(response.json()).toMatchObject({
      period: 'custom',
      periodStart: '2026-12-01T03:00:00.000Z',
      periodEnd: '2026-12-11T03:00:00.000Z',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-10',
      periodLabel: '1–10 dez',
      comparison: {
        start: '2026-11-21T03:00:00.000Z',
        end: '2026-12-01T03:00:00.000Z',
        label: '21–30 nov',
        previous: { newLeads: 2, wonCount: 1 },
        deltas: { newLeadsPercent: 0, wonValueCentsPercent: 0 },
      },
    })
  })

  it('treats from/to without a period as custom', async () => {
    const { app } = buildPeriodApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?from=2026-12-01&to=2026-12-01',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ period: 'custom', periodTo: '2026-12-01' })
  })

  it('accepts today', async () => {
    const { app } = buildPeriodApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?period=today',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ period: 'today', periodLabel: 'Hoje' })
  })

  it.each([
    ['custom without dates', 'period=custom'],
    ['custom with only from', 'period=custom&from=2026-12-01'],
    ['a malformed date', 'period=custom&from=2026-12-1&to=2026-12-10'],
    ['a date that does not exist', 'period=custom&from=2026-02-30&to=2026-03-10'],
    ['from after to', 'period=custom&from=2026-12-10&to=2026-12-01'],
    ['more than 366 days', 'period=custom&from=2025-01-01&to=2026-12-31'],
  ])('returns 400 for %s', async (_name, params) => {
    const { app, statsByAssignee } = buildPeriodApp()

    const response = await app.inject({
      method: 'GET',
      url: `/dashboard/management?${params}`,
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ code: 'VALIDATION_ERROR' })
    expect(statsByAssignee).not.toHaveBeenCalled()
  })
})

describe('GET /dashboard/me/performance', () => {
  const member = (userId: string, name: string) => ({
    userId,
    email: `${userId}@empresa.com`,
    name,
    avatarUrl: null,
    role: Role.SELLER,
    status: 'ACTIVE',
    salesGoalCents: 310_000_00,
    supervisorUserId: null,
    tier: null,
    sectors: [],
  })

  function buildSellerApp() {
    const membershipRepository = buildMembershipRepository(SELLER_MEMBERSHIP)
    membershipRepository.findActiveByOrganizationId = vi
      .fn()
      .mockResolvedValue([member(IDENTITY.id, 'Eu'), member('colega-01', 'Colega')])
    const statsByAssignee = vi.fn().mockResolvedValue([
      {
        assignedUserId: IDENTITY.id,
        created: 5,
        wonCount: 2,
        wonValueCents: 200_000_00,
        lostCount: 2,
      },
      {
        assignedUserId: 'colega-01',
        created: 9,
        wonCount: 7,
        wonValueCents: 900_000_00,
        lostCount: 0,
      },
    ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository,
      managementDashboardRepository: {
        listOpenLeads: vi.fn().mockResolvedValue([]),
        statsByAssignee,
        countPendingQueueOffers: vi.fn().mockResolvedValue(3),
        wonInFunnelByAssignee: vi.fn().mockResolvedValue([]),
        periodDiagnostics: vi.fn().mockResolvedValue({
          firstResponse: [
            {
              assignedUserId: IDENTITY.id,
              created: 5,
              contacted: 4,
              totalResponseSeconds: 4 * 3600,
            },
            {
              assignedUserId: 'colega-01',
              created: 9,
              contacted: 9,
              totalResponseSeconds: 90 * 3600,
            },
          ],
          salesCycle: [
            { assignedUserId: IDENTITY.id, wonCount: 2, totalCycleSeconds: 2 * 10 * 86400 },
            { assignedUserId: 'colega-01', wonCount: 7, totalCycleSeconds: 7 * 40 * 86400 },
          ],
          lostReasons: [
            { assignedUserId: IDENTITY.id, reason: 'Preço', count: 2, valueCents: 100_00 },
            { assignedUserId: 'colega-01', reason: 'Concorrência', count: 5, valueCents: 900_00 },
          ],
          activities: [
            { assignedUserId: IDENTITY.id, type: 'Ligação', count: 3 },
            { assignedUserId: 'colega-01', type: 'Ligação', count: 30 },
          ],
          proposals: [
            { assignedUserId: IDENTITY.id, count: 1 },
            { assignedUserId: 'colega-01', count: 8 },
          ],
        }),
        pendingTasksByAssignee: vi.fn().mockResolvedValue([
          { assignedUserId: IDENTITY.id, overdue: 1, dueToday: 2 },
          { assignedUserId: 'colega-01', overdue: 10, dueToday: 20 },
        ]),
      },
    })
    return app
  }

  it('gives a seller only their own diagnostics and day actions', async () => {
    const app = buildSellerApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/performance?period=month',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.goalGap).toMatchObject({ goalCents: 310_000_00, soldCents: 200_000_00 })
    expect(body.diagnostics).toEqual({
      firstResponse: {
        avgMinutes: 60,
        leadsCreated: 5,
        contacted: 4,
        withoutContact: 1,
        previousAvgMinutes: 60,
        deltaPercent: 0,
      },
      salesCycle: { avgDays: 10, wonCount: 2, previousAvgDays: 10, deltaPercent: 0 },
      activities: {
        calls: 3,
        meetings: 0,
        visits: 0,
        followUps: 0,
        proposals: 1,
        total: 4,
        previousTotal: 4,
        deltaPercent: 0,
      },
      lostReasons: [{ reason: 'Preço', count: 2, valueCents: 100_00 }],
    })
    expect(body.dayActions).toMatchObject({ overdueTasks: 1, dueTodayTasks: 2 })
    expect(JSON.stringify(body)).not.toContain('Concorrência')
  })

  it('gives a seller only their own numbers, without the team', async () => {
    const app = buildSellerApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/performance?period=month',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.scope).toMatchObject({ kind: 'seller' })
    expect(body.summary).toMatchObject({
      newLeads: 5,
      wonCount: 2,
      wonValueCents: 200_000_00,
      conversionPercent: 50,
      goalCents: 310_000_00,
    })
    expect(body.filters).toEqual({ supervisors: [], sellers: [] })
    expect(body.health).toMatchObject({ unassigned: 0, pendingQueue: 0 })
    expect(body.sellers.map((row: { userId: string }) => row.userId)).toEqual([IDENTITY.id])
    expect(body.supervisors).toBeNull()
    expect(body.backoffice).toBeNull()
    expect(JSON.stringify(body)).not.toContain('Colega')
  })

  it('takes the custom period and rejects an invalid one', async () => {
    const app = buildSellerApp()

    const ok = await app.inject({
      method: 'GET',
      url: '/dashboard/me/performance?period=custom&from=2026-11-01&to=2026-11-30',
      headers: AUTH_HEADERS,
    })
    expect(ok.statusCode).toBe(200)
    expect(ok.json()).toMatchObject({
      period: 'custom',
      comparison: { from: '2026-10-02', to: '2026-10-31' },
    })

    const bad = await app.inject({
      method: 'GET',
      url: '/dashboard/me/performance?period=custom&from=2026-11-30&to=2026-11-01',
      headers: AUTH_HEADERS,
    })
    expect(bad.statusCode).toBe(400)
  })

  it('ignores a sellerUserId sent by the client', async () => {
    const app = buildSellerApp()

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/performance?sellerUserId=8d6c6a5e-2f7b-4b5e-9c1d-1a2b3c4d5e6f',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().summary.wonValueCents).toBe(200_000_00)
  })

  it('returns 401 without a token', async () => {
    const app = buildSellerApp()

    const response = await app.inject({ method: 'GET', url: '/dashboard/me/performance' })

    expect(response.statusCode).toBe(401)
  })
})

describe('GET /dashboard/management — recorte', () => {
  it('returns 403 when a supervisor filters by supervisor', async () => {
    const { app } = buildTestApp({ ...SELLER_MEMBERSHIP, role: Role.MANAGER })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/management?supervisorUserId=8d6c6a5e-2f7b-4b5e-9c1d-1a2b3c4d5e6f',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })
})

describe('GET /dashboard/me/engagement', () => {
  it('returns the logged-in user engagement for the last 30 days', async () => {
    const engagementRepository = {
      countLeadsWorked: vi.fn().mockResolvedValue(5),
      proposalStats: vi.fn().mockResolvedValue({ created: 3, shared: 2, opened: 1 }),
      backofficeWork: vi.fn().mockResolvedValue(NO_BACKOFFICE_WORK),
    }
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(SELLER_MEMBERSHIP),
      leadRepository: {
        sumWonValueCentsInDefaultFunnel: vi.fn().mockResolvedValue(150_000_00),
        countWonInDefaultFunnel: vi.fn().mockResolvedValue(1),
        markFirstContact: vi.fn(),
        wonTotalsByAssigneeInDefaultFunnel: vi.fn().mockResolvedValue(new Map()),
      } as unknown as ILeadRepository,
      engagementRepository,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/engagement',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      leadsWorked: 5,
      proposalsCreated: 3,
      proposalsShared: 2,
      proposalsOpened: 1,
      wonCount: 1,
      wonValueCents: 150_000_00,
    })
    expect(engagementRepository.countLeadsWorked).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG_ID, userId: IDENTITY.id }),
    )
  })
})

describe('GET /dashboard/me/achievements', () => {
  it('returns the logged-in user achievements', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(SELLER_MEMBERSHIP),
      achievementsRepository: {
        listWonSales: vi
          .fn()
          .mockResolvedValue([{ wonAt: new Date('2026-10-01T12:00:00Z'), valueCents: 600_000_00 }]),
        firstPostSaleStageAt: vi.fn().mockResolvedValue(null),
        firstChecklistItemAt: vi.fn().mockResolvedValue(null),
        ...NO_BACKOFFICE_ACHIEVEMENTS,
      },
    })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/achievements',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const byId = Object.fromEntries(
      response.json().achievements.map((a: { id: string }) => [a.id, a]),
    )
    expect(byId.first_quota.unlockedAt).toBe('2026-10-01T12:00:00.000Z')
    expect(byId.sold_500k.unlockedAt).toBe('2026-10-01T12:00:00.000Z')
    expect(byId.sold_1m.unlockedAt).toBeNull()
  })
})

describe('GET /dashboard/me/xp', () => {
  it('returns the month XP and the level', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(SELLER_MEMBERSHIP),
      leadRepository: {
        countWonInDefaultFunnel: vi.fn().mockResolvedValue(0),
        markFirstContact: vi.fn(),
        wonTotalsByAssigneeInDefaultFunnel: vi.fn().mockResolvedValue(new Map()),
      } as unknown as ILeadRepository,
      engagementRepository: {
        countLeadsWorked: vi.fn().mockResolvedValue(3),
        proposalStats: vi.fn().mockResolvedValue({ created: 0, shared: 0, opened: 0 }),
        backofficeWork: vi.fn().mockResolvedValue(NO_BACKOFFICE_WORK),
      },
    })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/xp',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      month: { total: 6 },
      totalXp: 6,
      level: { level: 1, name: 'Iniciante Sylo' },
      nextLevel: { level: 2, minXp: 500 },
    })
  })
})

describe('GET /dashboard/me/xp — Administrativo', () => {
  it('scores the back-office work instead of sales', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository({
        ...SELLER_MEMBERSHIP,
        role: Role.BACKOFFICE,
      }),
      engagementRepository: {
        countLeadsWorked: vi.fn().mockResolvedValue(99),
        proposalStats: vi.fn().mockResolvedValue({ created: 0, shared: 0, opened: 0 }),
        backofficeWork: vi.fn().mockResolvedValue({ ...NO_BACKOFFICE_WORK, quotasEffective: 2 }),
      },
    })

    const response = await app.inject({
      method: 'GET',
      url: '/dashboard/me/xp',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.month.items[0]).toEqual({
      key: 'effective',
      label: 'Cotas efetivadas',
      count: 2,
      xp: 60,
    })
    expect(body.month.items.map((i: { key: string }) => i.key)).not.toContain('leads')
    expect(body.levels[1]).toMatchObject({ name: 'Operador Ágil' })
  })
})

describe('GET /dashboard/master', () => {
  const OWNER_MEMBERSHIP: UserMembership = { ...SELLER_MEMBERSHIP, role: Role.ADMIN }
  const MASTER_MEMBERSHIP: UserMembership = {
    ...OWNER_MEMBERSHIP,
    organizationType: OrganizationType.MASTER,
    organizationName: 'Rede Teste',
  }

  function buildMasterApp(membership: UserMembership) {
    const organizationRepository = {
      findChildOrganizationIds: vi.fn().mockResolvedValue(['rep-a']),
      findById: vi.fn(async (id: string) =>
        id === 'rep-a'
          ? {
              id: 'rep-a',
              name: 'Filial A',
              salesGoalCents: null,
              type: OrganizationType.REPRESENTACAO,
            }
          : { id, name: 'Rede Teste', type: OrganizationType.MASTER },
      ),
    } as unknown as IOrganizationRepository
    return buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(membership),
      organizationRepository,
      managementDashboardRepository: {
        listOpenLeads: vi.fn().mockResolvedValue([]),
        statsByAssignee: vi.fn().mockResolvedValue([
          {
            assignedUserId: null,
            created: 3,
            lostCount: 0,
            wonCount: 1,
            wonValueCents: 500_00,
          },
        ]),
        countPendingQueueOffers: vi.fn().mockResolvedValue(0),
        wonInFunnelByAssignee: vi.fn().mockResolvedValue([]),
        ...NEW_INDICATORS,
      },
    })
  }

  it('returns 403 for the owner of a representação (no network.read)', async () => {
    const response = await buildMasterApp(OWNER_MEMBERSHIP).inject({
      method: 'GET',
      url: '/dashboard/master',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('compares the representações linked to the Master', async () => {
    const response = await buildMasterApp(MASTER_MEMBERSHIP).inject({
      method: 'GET',
      url: '/dashboard/master?period=month',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      period: 'month',
      totals: { newLeads: 3, wonCount: 1, wonValueCents: 500_00 },
      representations: [{ id: 'rep-a', name: 'Filial A' }],
    })
  })

  it('takes the custom period on the network and on a representação', async () => {
    const network = await buildMasterApp(MASTER_MEMBERSHIP).inject({
      method: 'GET',
      url: '/dashboard/master?period=custom&from=2026-12-01&to=2026-12-07',
      headers: AUTH_HEADERS,
    })
    expect(network.statusCode).toBe(200)
    expect(network.json()).toMatchObject({
      period: 'custom',
      periodFrom: '2026-12-01',
      comparison: { from: '2026-11-24', to: '2026-11-30', previous: { newLeads: 3 } },
      representations: [{ id: 'rep-a', comparison: { from: '2026-11-24' } }],
    })

    const invalid = await buildMasterApp(MASTER_MEMBERSHIP).inject({
      method: 'GET',
      url: '/dashboard/master/representations/c0000000-0000-4000-8000-0000000000ff?period=custom',
      headers: AUTH_HEADERS,
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('lists the representações of the network to the Master backoffice', async () => {
    const response = await buildMasterApp({ ...MASTER_MEMBERSHIP, role: Role.BACKOFFICE }).inject({
      method: 'GET',
      url: '/dashboard/master/backoffice/representations',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.representations).toEqual([
      { id: 'rep-a', name: 'Filial A', masterId: expect.any(String), masterName: 'Rede Teste' },
    ])
    expect(body.masters).toHaveLength(1)
  })

  it('the Master backoffice sees the network dashboard', async () => {
    const response = await buildMasterApp({ ...MASTER_MEMBERSHIP, role: Role.BACKOFFICE }).inject({
      method: 'GET',
      url: '/dashboard/master',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).not.toBe(403)
  })

  it('the network ADM board is only for the Master backoffice', async () => {
    for (const membership of [MASTER_MEMBERSHIP, OWNER_MEMBERSHIP]) {
      const response = await buildMasterApp(membership).inject({
        method: 'GET',
        url: '/dashboard/master/backoffice/representations',
        headers: AUTH_HEADERS,
      })
      expect(response.statusCode).toBe(403)
    }
  })

  it("refuses the dashboard of a representação outside the Master's network", async () => {
    const response = await buildMasterApp(MASTER_MEMBERSHIP).inject({
      method: 'GET',
      url: '/dashboard/master/representations/c0000000-0000-4000-8000-0000000000ff',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('a Master cannot operate: no access to the leads of its own organization', async () => {
    const response = await buildMasterApp(MASTER_MEMBERSHIP).inject({
      method: 'POST',
      url: '/leads',
      headers: AUTH_HEADERS,
      payload: { name: 'Teste', phone: '11999999999' },
    })

    expect(response.statusCode).toBe(403)
  })
})
