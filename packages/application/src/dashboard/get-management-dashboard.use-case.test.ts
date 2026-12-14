// Tests: GetManagementDashboardUseCase — resumo do período, saúde do pipeline,
// conversão por etapa, funil ADM, recorte (time/supervisor/vendedor) e o
// desempenho por vendedor e por supervisor.

import { AuthorizationError, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { FunnelRecord, IFunnelRepository } from '../ports/funnel.repository'
import type {
  AssigneePeriodStats,
  IManagementDashboardRepository,
  OpenLeadSnapshot,
  PendingTasksRow,
  PeriodDiagnosticsRows,
} from '../ports/management-dashboard.repository'
import type { IMembershipRepository, TeamMember } from '../ports/membership.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import { goalForPeriod } from '../shared/sales-goal'
import {
  type GetManagementDashboardInput,
  GetManagementDashboardUseCase,
  goalGapOf,
} from './get-management-dashboard.use-case'

// 15/10/2026 12:00 em Brasília.
const NOW = new Date('2026-10-15T15:00:00Z')
const DAY = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY)

function funnel(id: string, kind: 'SALES' | 'BACKOFFICE', stages: string[], isDefault = false) {
  return {
    id,
    organizationId: 'org-01',
    name: kind === 'BACKOFFICE' ? 'ADM' : id,
    isDefault,
    duplicateToFunnelId: null,
    isActive: true,
    kind,
    stages: stages.map((name, position) => ({
      id: `${id}-${name}`,
      funnelId: id,
      name,
      color: '#000',
      position,
    })),
    createdAt: NOW,
    updatedAt: NOW,
  } satisfies FunnelRecord
}

const SALES = funnel('padrao', 'SALES', ['lead', 'proposta', 'fechado'], true)
const ADM = funnel('adm', 'BACKOFFICE', ['conferencia', 'digitado'])
const POST = funnel('pos', 'POST_SALE', ['Em dia', 'Atrasado'])

function member(userId: string, role: Role, overrides: Partial<TeamMember> = {}): TeamMember {
  return {
    userId,
    name: userId,
    email: `${userId}@x.com`,
    avatarUrl: null,
    role,
    status: 'ACTIVE',
    salesGoalCents: null,
    tier: 'bronze',
    supervisorUserId: null,
    ...overrides,
  }
}

// Carlos supervisiona Ana e Bia; Duda está sem supervisor.
const MEMBERS = [
  member('dono', Role.ADMIN),
  member('carlos', Role.MANAGER),
  member('ana', Role.SELLER, { supervisorUserId: 'carlos', salesGoalCents: 500_000_00 }),
  member('bia', Role.SELLER, { supervisorUserId: 'carlos', salesGoalCents: 300_000_00 }),
  member('duda', Role.SELLER),
]

function lead(overrides: Partial<OpenLeadSnapshot>): OpenLeadSnapshot {
  return {
    id: Math.random().toString(36).slice(2),
    name: 'Cliente',
    funnelId: SALES.id,
    stageId: 'padrao-lead',
    assignedUserId: 'ana',
    valueCents: 100_000_00,
    stageChangedAt: daysAgo(1),
    createdAt: daysAgo(3),
    firstContactAt: daysAgo(2),
    clientId: null,
    ...overrides,
  }
}

const NO_DIAGNOSTICS: PeriodDiagnosticsRows = {
  firstResponse: [],
  salesCycle: [],
  lostReasons: [],
  activities: [],
  proposals: [],
}

function stats(
  assignedUserId: string | null,
  overrides: Partial<AssigneePeriodStats> = {},
): AssigneePeriodStats {
  return {
    assignedUserId,
    created: 0,
    wonCount: 0,
    wonValueCents: 0,
    lostCount: 0,
    ...overrides,
  }
}

const STATS = [
  stats('ana', { created: 6, wonCount: 3, wonValueCents: 300_000_00, lostCount: 3 }),
  stats('bia', { created: 2, wonCount: 1, wonValueCents: 100_000_00, lostCount: 0 }),
  stats('duda', { created: 2, lostCount: 1 }),
]

function setup(
  openLeads: OpenLeadSnapshot[],
  options: {
    wonInFunnel?: number
    funnels?: FunnelRecord[]
    stats?: AssigneePeriodStats[]
    diagnostics?: PeriodDiagnosticsRows
    previousDiagnostics?: PeriodDiagnosticsRows
    pendingTasks?: PendingTasksRow[]
  } = {},
) {
  let diagnosticsCalls = 0
  const dashboardRepository: IManagementDashboardRepository = {
    listOpenLeads: vi.fn().mockResolvedValue(openLeads),
    statsByAssignee: vi.fn().mockResolvedValue(options.stats ?? STATS),
    countPendingQueueOffers: vi.fn().mockResolvedValue(3),
    wonInFunnelByAssignee: vi
      .fn()
      .mockResolvedValue([{ assignedUserId: 'ana', count: options.wonInFunnel ?? 0 }]),
    // Cada execute pede o período atual e depois o anterior.
    periodDiagnostics: vi.fn().mockImplementation(async () => {
      diagnosticsCalls++
      return diagnosticsCalls % 2 === 1
        ? (options.diagnostics ?? NO_DIAGNOSTICS)
        : (options.previousDiagnostics ?? NO_DIAGNOSTICS)
    }),
    pendingTasksByAssignee: vi.fn().mockResolvedValue(options.pendingTasks ?? []),
  }
  const funnelRepository = {
    listByOrganization: vi.fn().mockResolvedValue(options.funnels ?? [SALES, ADM]),
  } as unknown as IFunnelRepository
  const organizationRepository = {
    findById: vi.fn().mockResolvedValue({ name: 'Sylo', salesGoalCents: 1_000_000_00 }),
  } as unknown as IOrganizationRepository
  const membershipRepository = {
    findActiveByOrganizationId: vi.fn().mockResolvedValue(MEMBERS),
  } as unknown as IMembershipRepository
  const useCase = new GetManagementDashboardUseCase(
    dashboardRepository,
    funnelRepository,
    organizationRepository,
    membershipRepository,
  )
  return { useCase, dashboardRepository }
}

const OWNER: GetManagementDashboardInput = {
  organizationId: 'org-01',
  viewer: { userId: 'dono', role: Role.ADMIN },
  now: NOW,
}
const SUPERVISOR: GetManagementDashboardInput = {
  ...OWNER,
  viewer: { userId: 'carlos', role: Role.MANAGER, teamUserIds: ['ana', 'bia'] },
}

describe('GetManagementDashboardUseCase', () => {
  it('summarizes the period: new leads, sales, conversion by close date, ticket and projection', async () => {
    const { useCase } = setup([lead({}), lead({})])

    const result = await useCase.execute(OWNER)

    expect(result.scope).toEqual({ kind: 'organization', label: 'Sylo' })
    expect(result.summary).toEqual({
      openLeads: 2,
      newLeads: 10,
      wonCount: 4,
      wonValueCents: 400_000_00,
      lostCount: 4,
      // 4 ganhos ÷ (4 ganhos + 4 perdidos) no período.
      conversionPercent: 50,
      avgTicketCents: 100_000_00,
      goalCents: 1_000_000_00,
      // 400 mil em ~14,5 de 31 dias → ~855 mil no fim do mês.
      projectedCents: expect.any(Number),
    })
    expect(result.summary.projectedCents).toBeGreaterThan(800_000_00)
    expect(result.summary.projectedCents).toBeLessThan(900_000_00)
  })

  it('makes the monthly goal proportional in the week', async () => {
    const { useCase } = setup([])

    const result = await useCase.execute({ ...OWNER, period: 'week' })

    const monthly = 1_000_000_00
    expect(result.summary.goalCents).toBe(
      goalForPeriod(monthly, new Date(result.periodStart), new Date(result.periodEnd)),
    )
    expect(result.summary.goalCents).toBeLessThan(monthly)
    // Ninguém passa de 100% da meta mensal só porque o período é curto.
    for (const seller of result.sellers) {
      if (seller.goalCents !== null) expect(seller.goalCents).toBeLessThan(monthly)
    }
  })

  it('uses the previous month for last_month, without projection', async () => {
    const { useCase, dashboardRepository } = setup([])

    const result = await useCase.execute({ ...OWNER, period: 'last_month' })

    expect(result.periodStart.toISOString()).toBe('2026-09-01T03:00:00.000Z')
    expect(result.periodEnd.toISOString()).toBe('2026-10-01T03:00:00.000Z')
    expect(result.summary.projectedCents).toBeNull()
    expect(dashboardRepository.statsByAssignee).toHaveBeenCalledWith(
      'org-01',
      result.periodStart,
      result.periodEnd,
    )
  })

  it('compares the month so far with the same days of the previous month', async () => {
    const { useCase, dashboardRepository } = setup([])
    // Período atual = STATS; anterior (1–15/09) = metade das vendas.
    vi.mocked(dashboardRepository.statsByAssignee).mockImplementation(async (_org, from) =>
      from.toISOString() === '2026-09-01T03:00:00.000Z'
        ? [
            stats('ana', { created: 5, wonCount: 2, wonValueCents: 200_000_00, lostCount: 6 }),
            stats('bia', { created: 0 }),
          ]
        : STATS,
    )

    const result = await useCase.execute(OWNER)

    expect(dashboardRepository.statsByAssignee).toHaveBeenCalledWith(
      'org-01',
      new Date('2026-09-01T03:00:00Z'),
      new Date('2026-09-16T03:00:00Z'),
    )
    expect(result).toMatchObject({ periodFrom: '2026-10-01', periodTo: '2026-10-31' })
    expect(result.comparison).toMatchObject({
      from: '2026-09-01',
      to: '2026-09-15',
      label: '1–15 set',
      previous: {
        newLeads: 5,
        wonCount: 2,
        wonValueCents: 200_000_00,
        lostCount: 6,
        conversionPercent: 25,
        avgTicketCents: 100_000_00,
      },
    })
    expect(result.comparison.deltas).toEqual({
      newLeadsPercent: 100, // 10 vs 5
      conversionPoints: 25, // 50% vs 25%
      wonValueCentsPercent: 100, // 400 mil vs 200 mil
      wonCountPercent: 100, // 4 vs 2
      avgTicketPercent: 0, // 100 mil vs 100 mil
    })
  })

  it('leaves the deltas empty when the previous period has nothing to compare', async () => {
    const { useCase, dashboardRepository } = setup([])
    vi.mocked(dashboardRepository.statsByAssignee).mockImplementation(async (_org, from) =>
      from.toISOString() === '2026-09-01T03:00:00.000Z' ? [] : STATS,
    )

    const result = await useCase.execute(OWNER)

    expect(result.comparison.deltas).toEqual({
      newLeadsPercent: null,
      conversionPoints: null,
      wonValueCentsPercent: null,
      wonCountPercent: null,
      avgTicketPercent: null,
    })
    expect(JSON.stringify(result)).not.toMatch(/Infinity|NaN/)
  })

  it('takes a custom range: inclusive end, prorated goal, no projection', async () => {
    const { useCase, dashboardRepository } = setup([])

    const result = await useCase.execute({
      ...OWNER,
      period: { from: '2026-10-01', to: '2026-10-10' },
    })

    expect(result).toMatchObject({ period: 'custom', periodLabel: '1–10 out' })
    expect(dashboardRepository.statsByAssignee).toHaveBeenCalledWith(
      'org-01',
      new Date('2026-10-01T03:00:00Z'),
      new Date('2026-10-11T03:00:00Z'),
    )
    expect(dashboardRepository.statsByAssignee).toHaveBeenCalledWith(
      'org-01',
      new Date('2026-09-21T03:00:00Z'),
      new Date('2026-10-01T03:00:00Z'),
    )
    expect(result.summary.goalCents).toBe(Math.round((1_000_000_00 * 10) / 31))
    expect(result.summary.projectedCents).toBeNull()
  })

  it('takes today and compares with yesterday', async () => {
    const { useCase, dashboardRepository } = setup([])

    const result = await useCase.execute({ ...OWNER, period: 'today' })

    expect(result).toMatchObject({ period: 'today', periodFrom: '2026-10-15' })
    expect(result.comparison).toMatchObject({ from: '2026-10-14', to: '2026-10-14' })
    expect(dashboardRepository.statsByAssignee).toHaveBeenCalledWith(
      'org-01',
      new Date('2026-10-15T03:00:00Z'),
      new Date('2026-10-16T03:00:00Z'),
    )
    expect(result.summary.projectedCents).toBeNull()
  })

  it('flags unassigned and stale sales leads, ignoring the ADM funnel', async () => {
    const { useCase } = setup([
      lead({ assignedUserId: null }),
      lead({ stageChangedAt: daysAgo(8) }),
      lead({ stageChangedAt: daysAgo(20) }),
      lead({ funnelId: ADM.id, stageId: 'adm-conferencia', stageChangedAt: daysAgo(30) }),
    ])

    const result = await useCase.execute(OWNER)

    expect(result.health).toEqual({
      unassigned: 1,
      staleAttention: 2,
      staleRisk: 1,
      pendingQueue: 3,
    })
    expect(result.summary.openLeads).toBe(3)
  })

  it('computes count, value, time in stage and conversion per stage', async () => {
    const { useCase, dashboardRepository } = setup(
      [
        lead({ stageId: 'padrao-lead', stageChangedAt: daysAgo(2) }),
        lead({ stageId: 'padrao-lead', stageChangedAt: daysAgo(4) }),
        lead({ stageId: 'padrao-proposta', valueCents: 50_000_00 }),
        lead({ stageId: 'padrao-fechado' }),
      ],
      { wonInFunnel: 2 },
    )

    const result = await useCase.execute(OWNER)
    const [first, second, last] = result.salesFunnel?.stages ?? []

    // alcançou: lead 2+1+1+2 = 6, proposta 1+1+2 = 4, fechado 1+2 = 3, ganho 2.
    expect(first).toMatchObject({ count: 2, avgDaysInStage: 3, conversionPercent: 66.7 })
    expect(second).toMatchObject({ count: 1, valueCents: 50_000_00, conversionPercent: 75 })
    expect(last).toMatchObject({ count: 1, conversionPercent: 66.7 })
    expect(result.salesFunnel?.wonCount).toBe(2)
    // Ganhos do funil escolhido, sempre recortados pela organização.
    expect(dashboardRepository.wonInFunnelByAssignee).toHaveBeenCalledWith('org-01', SALES.id)
  })

  it('shows the ADM funnel with stale cards and the oldest ones first', async () => {
    const { useCase } = setup([
      lead({
        funnelId: ADM.id,
        stageId: 'adm-conferencia',
        name: 'Novo',
        stageChangedAt: daysAgo(1),
      }),
      lead({
        funnelId: ADM.id,
        stageId: 'adm-conferencia',
        name: 'Velho',
        stageChangedAt: daysAgo(5),
      }),
      lead({
        funnelId: ADM.id,
        stageId: 'adm-digitado',
        assignedUserId: null,
        stageChangedAt: daysAgo(3),
      }),
    ])

    const result = await useCase.execute(OWNER)

    expect(result.backoffice?.stages.map((s) => [s.count, s.staleCount])).toEqual([
      [2, 1],
      [1, 1],
    ])
    expect(result.backoffice?.staleCount).toBe(2)
    expect(result.backoffice?.oldest[0]).toEqual({
      leadId: expect.any(String),
      name: 'Velho',
      stageName: 'conferencia',
      daysInStage: 5,
      sellerName: 'ana',
    })
    expect(result.backoffice?.oldest[1]?.sellerName).toBeNull()
  })

  it('charts the requested sales funnel', async () => {
    const other = funnel('outro', 'SALES', ['a'])
    const { useCase } = setup([], { funnels: [SALES, other, ADM] })

    const result = await useCase.execute({ ...OWNER, funnelId: 'outro' })

    expect(result.salesFunnel?.id).toBe('outro')
    expect(result.salesFunnels.map((f) => f.id)).toEqual(['padrao', 'outro'])
  })

  describe('recorte e desempenho', () => {
    const LEADS = [
      lead({ assignedUserId: 'ana' }),
      lead({ assignedUserId: 'bia', stageChangedAt: daysAgo(9) }),
      lead({ assignedUserId: 'duda' }),
      lead({ assignedUserId: null }),
    ]

    it('gives the owner every seller and the supervisors comparison', async () => {
      const { useCase } = setup(LEADS)

      const result = await useCase.execute(OWNER)

      expect(result.filters.supervisors).toEqual([{ userId: 'carlos', name: 'carlos' }])
      expect(result.filters.sellers.map((s) => s.userId)).toEqual(['ana', 'bia', 'duda'])
      expect(result.sellers.map((s) => s.userId)).toEqual(['ana', 'bia', 'duda'])
      expect(result.sellers[0]).toMatchObject({
        userId: 'ana',
        supervisorName: 'carlos',
        openLeads: 1,
        newLeads: 6,
        wonCount: 3,
        wonValueCents: 300_000_00,
        conversionPercent: 50,
        goalCents: 500_000_00,
        goalPercent: 60,
      })
      expect(result.supervisors).toEqual([
        expect.objectContaining({
          userId: 'carlos',
          teamSize: 2,
          openLeads: 2,
          wonValueCents: 400_000_00,
          goalCents: 800_000_00,
          goalPercent: 50,
          staleLeads: 1,
        }),
        expect.objectContaining({ userId: null, name: 'Sem supervisor', teamSize: 1 }),
      ])
    })

    it('limits a supervisor with a team to the team, themselves and unassigned leads', async () => {
      const { useCase } = setup(LEADS)

      const result = await useCase.execute(SUPERVISOR)

      expect(result.scope).toEqual({ kind: 'team', label: 'Meu time' })
      expect(result.summary.openLeads).toBe(3) // ana, bia e o sem responsável
      expect(result.summary.wonValueCents).toBe(400_000_00)
      expect(result.summary.goalCents).toBe(800_000_00)
      expect(result.sellers.map((s) => s.userId)).toEqual(['ana', 'bia'])
      expect(result.filters).toEqual({
        supervisors: [],
        sellers: [
          { userId: 'ana', name: 'ana' },
          { userId: 'bia', name: 'bia' },
        ],
      })
      expect(result.supervisors).toBeNull()
    })

    it('filters by seller', async () => {
      const { useCase } = setup(LEADS)

      const result = await useCase.execute({ ...SUPERVISOR, sellerUserId: 'bia' })

      expect(result.scope).toEqual({ kind: 'seller', label: 'bia' })
      expect(result.summary).toMatchObject({ openLeads: 1, wonCount: 1, goalCents: 300_000_00 })
      expect(result.health.unassigned).toBe(0)
      expect(result.sellers.map((s) => s.userId)).toEqual(['bia'])
    })

    it('does not let a supervisor see a seller outside the team', async () => {
      const { useCase } = setup(LEADS)

      await expect(useCase.execute({ ...SUPERVISOR, sellerUserId: 'duda' })).rejects.toBeInstanceOf(
        AuthorizationError,
      )
    })

    it('lets only the owner filter by supervisor', async () => {
      const { useCase } = setup(LEADS)

      const result = await useCase.execute({ ...OWNER, supervisorUserId: 'carlos' })

      expect(result.scope).toEqual({ kind: 'supervisor', label: 'Time de carlos' })
      expect(result.summary.openLeads).toBe(2)
      expect(result.sellers.map((s) => s.userId)).toEqual(['ana', 'bia'])
      expect(result.supervisors).toBeNull()
      await expect(
        useCase.execute({ ...SUPERVISOR, supervisorUserId: 'carlos' }),
      ).rejects.toBeInstanceOf(AuthorizationError)
    })
  })

  it('counts active and late quotas in the Pós-venda funnel', async () => {
    const { useCase } = setup(
      [
        lead({ funnelId: POST.id, stageId: 'pos-Em dia' }),
        lead({ funnelId: POST.id, stageId: 'pos-Atrasado' }),
        lead({ funnelId: POST.id, stageId: 'pos-Atrasado', assignedUserId: 'duda' }),
      ],
      { funnels: [SALES, ADM, POST] },
    )

    const owner = await useCase.execute(OWNER)
    expect(owner.postSale).toMatchObject({ activeCount: 3, lateCount: 2 })

    // Supervisor vê só o time (Duda é de fora).
    const supervisor = await useCase.execute(SUPERVISOR)
    expect(supervisor.postSale).toMatchObject({ activeCount: 2, lateCount: 1 })
  })
})

describe('GetManagementDashboardUseCase — falta pra meta', () => {
  it('splits what is left by the business days left in the month, today included', async () => {
    const { useCase } = setup([])

    const result = await useCase.execute(OWNER)

    // Meta 1 mi, vendido 400 mil; de qui 15/10 a 31/10 (sábado) = 12 dias úteis.
    expect(result.goalGap).toEqual({
      goalCents: 1_000_000_00,
      soldCents: 400_000_00,
      remainingCents: 600_000_00,
      reached: false,
      inProgress: true,
      businessDaysLeft: 12,
      perBusinessDayCents: 50_000_00,
    })
  })

  it('uses the prorated goal in the week (Thursday and Friday left)', async () => {
    const { useCase } = setup([])

    const result = await useCase.execute({ ...OWNER, period: 'week' })

    expect(result.goalGap).toMatchObject({
      goalCents: result.summary.goalCents,
      businessDaysLeft: 2,
      inProgress: true,
    })
  })

  it('never goes negative and drops the per-day value once the goal is met', async () => {
    const { useCase } = setup([], {
      stats: [stats('ana', { wonCount: 9, wonValueCents: 1_200_000_00 })],
    })

    const result = await useCase.execute(OWNER)

    expect(result.goalGap).toMatchObject({
      remainingCents: 0,
      reached: true,
      perBusinessDayCents: null,
      businessDaysLeft: 12,
    })
  })

  it('shows only the final gap for a closed period', async () => {
    const { useCase } = setup([])

    const result = await useCase.execute({ ...OWNER, period: 'last_month' })

    expect(result.goalGap).toEqual({
      goalCents: 1_000_000_00,
      soldCents: 400_000_00,
      remainingCents: 600_000_00,
      reached: false,
      inProgress: false,
      businessDaysLeft: null,
      perBusinessDayCents: null,
    })
  })

  it('follows the seller filter goal and is null without a goal', async () => {
    const { useCase } = setup([])

    const ana = await useCase.execute({ ...OWNER, sellerUserId: 'ana' })
    expect(ana.goalGap).toMatchObject({ goalCents: 500_000_00, soldCents: 300_000_00 })

    const duda = await useCase.execute({ ...OWNER, sellerUserId: 'duda' })
    expect(duda.goalGap).toBeNull()
  })

  it('rounds the per-day value up and has none on a weekend at month end', () => {
    const month = { from: '2026-10-01', to: '2026-10-31' }
    // Sexta 30/10: 1 dia útil.
    expect(goalGapOf(100_00, 0, month, new Date('2026-10-30T15:00:00Z'))).toMatchObject({
      businessDaysLeft: 1,
      perBusinessDayCents: 100_00,
    })
    // 3 dias úteis (qua 28 a sex 30): 100,00 ÷ 3 → 33,34.
    expect(goalGapOf(100_00, 0, month, new Date('2026-10-28T15:00:00Z'))?.perBusinessDayCents).toBe(
      3334,
    )
    // Sábado 31/10: período em andamento, mas sem dia útil.
    expect(goalGapOf(100_00, 0, month, new Date('2026-10-31T15:00:00Z'))).toMatchObject({
      inProgress: true,
      businessDaysLeft: 0,
      perBusinessDayCents: null,
      remainingCents: 100_00,
    })
  })
})

describe('GetManagementDashboardUseCase — diagnóstico', () => {
  const HOUR = 60 * 60
  const DIAGNOSTICS: PeriodDiagnosticsRows = {
    firstResponse: [
      // Ana: 4 entraram, 3 contatados em 1h, 2h e 3h → 6h.
      { assignedUserId: 'ana', created: 4, contacted: 3, totalResponseSeconds: 6 * HOUR },
      { assignedUserId: 'bia', created: 1, contacted: 1, totalResponseSeconds: 10 * HOUR },
      { assignedUserId: 'duda', created: 2, contacted: 0, totalResponseSeconds: 0 },
      { assignedUserId: null, created: 3, contacted: 0, totalResponseSeconds: 0 },
    ],
    salesCycle: [
      { assignedUserId: 'ana', wonCount: 2, totalCycleSeconds: 2 * 10 * 24 * HOUR },
      { assignedUserId: 'bia', wonCount: 1, totalCycleSeconds: 25 * 24 * HOUR },
    ],
    lostReasons: [
      { assignedUserId: 'ana', reason: 'Preço', count: 1, valueCents: 50_000_00 },
      { assignedUserId: 'bia', reason: 'Preço', count: 2, valueCents: 80_000_00 },
      { assignedUserId: 'duda', reason: 'Outro', count: 3, valueCents: 10_000_00 },
      { assignedUserId: 'ana', reason: null, count: 1, valueCents: 0 },
    ],
    activities: [
      { assignedUserId: 'ana', type: 'Ligação', count: 5 },
      { assignedUserId: 'ana', type: 'Visita', count: 1 },
      { assignedUserId: 'bia', type: 'Reunião', count: 2 },
      { assignedUserId: 'bia', type: 'Follow-up', count: 3 },
      { assignedUserId: 'duda', type: 'Ligação', count: 4 },
      // Fora das atividades comerciais.
      { assignedUserId: 'ana', type: 'Pendência', count: 7 },
      { assignedUserId: null, type: 'Tarefa', count: 2 },
    ],
    proposals: [
      { assignedUserId: 'ana', count: 2 },
      { assignedUserId: 'duda', count: 1 },
    ],
  }
  const PREVIOUS: PeriodDiagnosticsRows = {
    ...NO_DIAGNOSTICS,
    firstResponse: [
      { assignedUserId: 'ana', created: 2, contacted: 2, totalResponseSeconds: 4 * HOUR },
    ],
    salesCycle: [{ assignedUserId: 'ana', wonCount: 1, totalCycleSeconds: 20 * 24 * HOUR }],
    activities: [{ assignedUserId: 'ana', type: 'Ligação', count: 10 }],
  }

  it('sums first response, cycle, activities and losses for the whole representation', async () => {
    const { useCase, dashboardRepository } = setup([], {
      diagnostics: DIAGNOSTICS,
      previousDiagnostics: PREVIOUS,
    })

    const result = await useCase.execute(OWNER)

    expect(dashboardRepository.periodDiagnostics).toHaveBeenCalledWith(
      'org-01',
      result.periodStart,
      result.periodEnd,
    )
    expect(dashboardRepository.periodDiagnostics).toHaveBeenCalledWith(
      'org-01',
      result.comparison.start,
      result.comparison.end,
    )
    expect(result.diagnostics.firstResponse).toEqual({
      // 16h ÷ 4 contatados = 4h = 240 min.
      avgMinutes: 240,
      leadsCreated: 10,
      contacted: 4,
      withoutContact: 6,
      previousAvgMinutes: 120,
      deltaPercent: 100,
    })
    expect(result.diagnostics.salesCycle).toEqual({
      // (10 + 10 + 25) ÷ 3 = 15 dias.
      avgDays: 15,
      wonCount: 3,
      previousAvgDays: 20,
      deltaPercent: -25,
    })
    expect(result.diagnostics.activities).toEqual({
      calls: 9,
      meetings: 2,
      visits: 1,
      followUps: 3,
      proposals: 3,
      total: 18,
      previousTotal: 10,
      deltaPercent: 80,
    })
    // Mais perdas primeiro; no empate, o maior valor.
    expect(result.diagnostics.lostReasons).toEqual([
      { reason: 'Preço', count: 3, valueCents: 130_000_00 },
      { reason: 'Outro', count: 3, valueCents: 10_000_00 },
      { reason: 'Sem motivo', count: 1, valueCents: 0 },
    ])
  })

  it('respects the selection: seller filter and supervisor team', async () => {
    const { useCase: forSeller } = setup([], { diagnostics: DIAGNOSTICS })
    const bia = await forSeller.execute({ ...OWNER, sellerUserId: 'bia' })
    expect(bia.diagnostics.firstResponse).toMatchObject({
      avgMinutes: 600,
      leadsCreated: 1,
      withoutContact: 0,
    })
    expect(bia.diagnostics.salesCycle).toMatchObject({ avgDays: 25, wonCount: 1 })
    expect(bia.diagnostics.activities).toMatchObject({ meetings: 2, followUps: 3, total: 5 })
    expect(bia.diagnostics.lostReasons).toEqual([
      { reason: 'Preço', count: 2, valueCents: 80_000_00 },
    ])

    // Supervisor com time: Ana, Bia, ele mesmo e os sem responsável — sem a Duda.
    const { useCase: forSupervisor } = setup([], { diagnostics: DIAGNOSTICS })
    const team = await forSupervisor.execute(SUPERVISOR)
    expect(team.diagnostics.firstResponse).toMatchObject({ leadsCreated: 8, contacted: 4 })
    expect(team.diagnostics.activities).toMatchObject({ calls: 5, proposals: 2 })
    expect(team.diagnostics.lostReasons.map((r) => r.reason)).not.toContain('Outro')
  })

  it('keeps averages and deltas null without data (no NaN, no Infinity)', async () => {
    const { useCase } = setup([])

    const result = await useCase.execute(OWNER)

    expect(result.diagnostics.firstResponse).toMatchObject({
      avgMinutes: null,
      deltaPercent: null,
      withoutContact: 0,
    })
    expect(result.diagnostics.salesCycle).toMatchObject({ avgDays: null, deltaPercent: null })
    expect(result.diagnostics.activities).toMatchObject({ total: 0, deltaPercent: null })
    expect(result.diagnostics.lostReasons).toEqual([])
    expect(JSON.stringify(result)).not.toMatch(/Infinity|NaN/)
  })
})

describe('GetManagementDashboardUseCase — ação do dia', () => {
  const PENDING: PendingTasksRow[] = [
    { assignedUserId: 'ana', overdue: 2, dueToday: 1 },
    { assignedUserId: 'bia', overdue: 0, dueToday: 3 },
    { assignedUserId: 'duda', overdue: 5, dueToday: 0 },
  ]
  const OPEN = [
    lead({ assignedUserId: 'ana' }),
    lead({ assignedUserId: 'ana', firstContactAt: null, createdAt: daysAgo(4.5) }),
    // Cópia sem contato: não conta como lead sem contato, mas é pipeline.
    lead({ assignedUserId: 'ana', firstContactAt: null, clientId: 'origem' }),
    lead({ assignedUserId: 'duda', firstContactAt: null, createdAt: daysAgo(9) }),
    lead({ assignedUserId: null, firstContactAt: null, createdAt: daysAgo(1), valueCents: 50_00 }),
    // ADM não é pipeline de vendas.
    lead({ funnelId: ADM.id, stageId: 'adm-conferencia', firstContactAt: null }),
  ]

  it('counts overdue and today tasks, leads without contact and the open pipeline', async () => {
    const { useCase, dashboardRepository } = setup(OPEN, { pendingTasks: PENDING })

    const result = await useCase.execute({ ...OWNER, period: 'last_month' })

    // Hoje, mesmo com o período no mês anterior.
    expect(dashboardRepository.pendingTasksByAssignee).toHaveBeenCalledWith(
      'org-01',
      new Date('2026-10-15T03:00:00Z'),
      new Date('2026-10-16T03:00:00Z'),
    )
    expect(result.dayActions).toEqual({
      overdueTasks: 7,
      dueTodayTasks: 4,
      leadsWithoutContact: 3,
      oldestWithoutContactDays: 9,
      openPipelineCents: 100_000_00 * 4 + 50_00,
      openPipelineCount: 5,
    })
  })

  it('respects the selection', async () => {
    const { useCase } = setup(OPEN, { pendingTasks: PENDING })

    const ana = await useCase.execute({ ...OWNER, sellerUserId: 'ana' })
    expect(ana.dayActions).toEqual({
      overdueTasks: 2,
      dueTodayTasks: 1,
      leadsWithoutContact: 1,
      oldestWithoutContactDays: 4,
      openPipelineCents: 300_000_00,
      openPipelineCount: 3,
    })

    const team = await useCase.execute(SUPERVISOR)
    expect(team.dayActions).toMatchObject({
      overdueTasks: 2,
      dueTodayTasks: 4,
      // Ana + o sem responsável; a Duda é de fora.
      leadsWithoutContact: 2,
    })
  })
})
