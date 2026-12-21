import { AuthorizationError, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { IOrganizationRepository } from '../ports/organization.repository'
import {
  type GetManagementDashboardUseCase,
  type ManagementDashboard,
  type PeriodNumbers,
  type SellerPerformance,
  periodNumbers,
} from './get-management-dashboard.use-case'
import {
  GetMasterDashboardUseCase,
  GetMasterRepresentationDashboardUseCase,
} from './get-master-dashboard.use-case'

const NOW = new Date('2026-10-15T15:00:00Z')

function seller(userId: string, wonValueCents: number, wonCount = 1): SellerPerformance {
  return {
    userId,
    name: userId,
    avatarUrl: null,
    supervisorName: null,
    openLeads: 0,
    newLeads: 0,
    wonCount,
    wonValueCents,
    conversionPercent: null,
    goalCents: null,
    goalPercent: null,
    staleLeads: 0,
  }
}

function dashboard(
  name: string,
  summary: Partial<ManagementDashboard['summary']>,
  sellers: SellerPerformance[] = [],
  previous: Partial<PeriodNumbers> = {},
): ManagementDashboard {
  const previousNumbers = periodNumbers({
    newLeads: 0,
    wonCount: 0,
    wonValueCents: 0,
    lostCount: 0,
    ...previous,
  })
  return {
    period: 'month',
    periodStart: new Date('2026-10-01T03:00:00Z'),
    periodEnd: new Date('2026-11-01T03:00:00Z'),
    periodFrom: '2026-10-01',
    periodTo: '2026-10-31',
    periodLabel: 'Este mês',
    comparison: {
      start: new Date('2026-09-01T03:00:00Z'),
      end: new Date('2026-09-16T03:00:00Z'),
      from: '2026-09-01',
      to: '2026-09-15',
      label: '1–15 set',
      previous: previousNumbers,
      deltas: {
        newLeadsPercent: null,
        conversionPoints: null,
        wonValueCentsPercent: null,
        wonCountPercent: null,
        avgTicketPercent: null,
      },
    },
    scope: { kind: 'organization', label: name },
    filters: { supervisors: [], sellers: [] },
    summary: {
      openLeads: 0,
      newLeads: 0,
      wonCount: 0,
      lostCount: 0,
      wonValueCents: 0,
      conversionPercent: null,
      avgTicketCents: null,
      goalCents: null,
      projectedCents: null,
      ...summary,
    },
    goalGap: null,
    diagnostics: {
      firstResponse: {
        avgMinutes: null,
        leadsCreated: 0,
        contacted: 0,
        withoutContact: 0,
        previousAvgMinutes: null,
        deltaPercent: null,
      },
      salesCycle: { avgDays: null, wonCount: 0, previousAvgDays: null, deltaPercent: null },
      activities: {
        calls: 0,
        meetings: 0,
        visits: 0,
        followUps: 0,
        proposals: 0,
        total: 0,
        previousTotal: 0,
        deltaPercent: null,
      },
      lostReasons: [],
    },
    dayActions: {
      overdueTasks: 0,
      dueTodayTasks: 0,
      leadsWithoutContact: 0,
      oldestWithoutContactDays: null,
      openPipelineCents: 0,
      openPipelineCount: 0,
    },
    health: { unassigned: 0, staleAttention: 1, staleRisk: 0, pendingQueue: 0 },
    salesFunnels: [],
    salesFunnel: null,
    backoffice: {
      id: 'adm',
      stages: [{ id: 's', name: 'S', color: '#000', count: 3, avgDaysInStage: 1, staleCount: 1 }],
      staleCount: 1,
      oldest: [],
    },
    postSale: { id: 'ps', stages: [], activeCount: 5, lateCount: 2 },
    sellers,
    supervisors: [],
  }
}

function setup(children: string[], byOrg: Record<string, ManagementDashboard>) {
  const management = {
    execute: vi.fn(async ({ organizationId }: { organizationId: string }) => {
      const result = byOrg[organizationId]
      if (!result) throw new Error(`unexpected org ${organizationId}`)
      return result
    }),
  }
  return withRepository(management, { m: children })
}

/** Árvore de organizações: 'm' (e 'm*') são Masters, 'd*' Diretorias, o resto Representações. */
function withRepository(
  management: { execute: ReturnType<typeof vi.fn> },
  tree: Record<string, string[]>,
) {
  const typeOf = (id: string) =>
    id.startsWith('d')
      ? OrganizationType.INCORPORADORA
      : id.startsWith('m')
        ? OrganizationType.MASTER
        : OrganizationType.REPRESENTACAO
  const organizationRepository = {
    findChildOrganizationIds: vi.fn(async (id: string) => tree[id] ?? []),
    findById: vi.fn(async (id: string) => ({ id, name: `Org ${id}`, type: typeOf(id) })),
  } as unknown as IOrganizationRepository
  return {
    management,
    organizationRepository,
    useCase: new GetMasterDashboardUseCase(
      management as unknown as GetManagementDashboardUseCase,
      organizationRepository,
    ),
  }
}

describe('GetMasterDashboardUseCase', () => {
  it('compares every linked representação, best seller first, seen as the owner', async () => {
    const { useCase, management } = setup(['a', 'b'], {
      a: dashboard('Alfa', { wonValueCents: 100_000, wonCount: 1, goalCents: 200_000 }, [
        seller('ana', 100_000),
      ]),
      b: dashboard('Beta', { wonValueCents: 300_000, wonCount: 2 }, [
        seller('bia', 250_000),
        seller('bob', 50_000),
      ]),
    })

    const result = await useCase.execute({ masterOrganizationId: 'm', userId: 'u', now: NOW })

    expect(management.execute).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'a', viewer: { userId: 'u', role: Role.ADMIN } }),
    )
    expect(result.representations.map((r) => r.name)).toEqual(['Beta', 'Alfa'])
    expect(result.representations[1]?.goalPercent).toBe(50)
    expect(result.representations[0]?.backoffice).toEqual({ openCount: 3, staleCount: 1 })
    expect(result.representations[0]?.postSale).toEqual({ activeCount: 5, lateCount: 2 })
    expect(result.sellers.map((s) => [s.userId, s.representationName])).toEqual([
      ['bia', 'Beta'],
      ['ana', 'Alfa'],
      ['bob', 'Beta'],
    ])
  })

  it('adds up the network: conversion = won ÷ (won + lost), ticket = value ÷ sales', async () => {
    const { useCase } = setup(['a', 'b'], {
      a: dashboard('Alfa', {
        newLeads: 10,
        conversionPercent: 25,
        wonCount: 1,
        lostCount: 3,
        wonValueCents: 100_000,
        goalCents: 400_000,
      }),
      b: dashboard('Beta', {
        newLeads: 30,
        conversionPercent: 75,
        wonCount: 3,
        lostCount: 1,
        wonValueCents: 500_000,
        projectedCents: 900_000,
      }),
    })

    const { totals } = await useCase.execute({ masterOrganizationId: 'm', userId: 'u', now: NOW })

    expect(totals.newLeads).toBe(40)
    expect(totals.conversionPercent).toBe(50)
    expect(totals.avgTicketCents).toBe(150_000)
    expect(totals.goalCents).toBe(400_000)
    expect(totals.goalPercent).toBe(150)
    expect(totals.projectedCents).toBe(900_000)
    expect(totals.postSaleLate).toBe(4)
  })

  it('compares the network with the previous period, adding up every representação', async () => {
    const { useCase, management } = setup(['a', 'b'], {
      a: dashboard(
        'Alfa',
        { newLeads: 10, wonCount: 2, lostCount: 2, wonValueCents: 200_000 },
        [],
        {
          newLeads: 5,
          wonCount: 1,
          lostCount: 3,
          wonValueCents: 100_000,
        },
      ),
      b: dashboard('Beta', { newLeads: 5, wonCount: 2, wonValueCents: 400_000 }, [], {
        newLeads: 0,
        wonCount: 0,
        wonValueCents: 0,
      }),
    })

    const result = await useCase.execute({
      masterOrganizationId: 'm',
      userId: 'u',
      period: { from: '2026-10-01', to: '2026-10-10' },
      now: NOW,
    })

    expect(management.execute).toHaveBeenCalledWith(
      expect.objectContaining({ period: { from: '2026-10-01', to: '2026-10-10' } }),
    )
    expect(result.period).toBe('custom')
    expect(result.comparison).toMatchObject({ from: '2026-09-21', to: '2026-09-30' })
    expect(result.comparison.previous).toMatchObject({
      newLeads: 5,
      wonCount: 1,
      wonValueCents: 100_000,
      conversionPercent: 25,
    })
    // 15 vs 5 novos; 6 em 100 mil → 600 mil; 4 de 6 fechados (66,7%) vs 25%.
    expect(result.comparison.deltas).toEqual({
      newLeadsPercent: 200,
      wonValueCentsPercent: 500,
      wonCountPercent: 300,
      conversionPoints: 41.7,
      avgTicketPercent: 50,
    })
  })

  it('filters the dashboard to one representação, keeping the whole network as options', async () => {
    const { useCase, management } = setup(['r1', 'r2'], {
      r1: dashboard('Rep r1', { wonValueCents: 100_00 }),
      r2: dashboard('Rep r2', { wonValueCents: 200_00 }),
    })

    const result = await useCase.execute({
      masterOrganizationId: 'm',
      userId: 'u',
      representationId: 'r2',
      now: NOW,
    })

    expect(result.representations.map((r) => r.id)).toEqual(['r2'])
    expect(management.execute).toHaveBeenCalledTimes(1)
    expect(result.network.map((r) => r.id)).toEqual(['r1', 'r2'])
  })

  it('refuses a representação outside the network', async () => {
    const { useCase } = setup(['r1'], { r1: dashboard('Rep r1', {}) })
    await expect(
      useCase.execute({ masterOrganizationId: 'm', userId: 'u', representationId: 'x' }),
    ).rejects.toThrow('não está na sua rede')
  })

  it('covers every Master of a Diretoria and filters by Master', async () => {
    const management = {
      execute: vi.fn(async ({ organizationId }: { organizationId: string }) =>
        dashboard(`Rep ${organizationId}`, { wonValueCents: 100_00 }),
      ),
    }
    const { useCase } = withRepository(management, {
      d1: ['m1', 'm2'],
      m1: ['r1'],
      m2: ['r2', 'r3'],
    })

    const all = await useCase.execute({ masterOrganizationId: 'd1', userId: 'u', now: NOW })
    expect(all.representations.map((r) => r.id).sort()).toEqual(['r1', 'r2', 'r3'])
    expect(all.masters.map((m) => m.id)).toEqual(['m1', 'm2'])
    expect(all.network.find((r) => r.id === 'r2')?.masterId).toBe('m2')

    const onlyM2 = await useCase.execute({
      masterOrganizationId: 'd1',
      userId: 'u',
      masterId: 'm2',
      now: NOW,
    })
    expect(onlyM2.representations.map((r) => r.id).sort()).toEqual(['r2', 'r3'])
    expect(onlyM2.network).toHaveLength(3)
  })

  it('refuses a Master outside the Diretoria', async () => {
    const management = { execute: vi.fn() }
    const { useCase } = withRepository(management, { d1: ['m1'], m1: [] })
    await expect(
      useCase.execute({ masterOrganizationId: 'd1', userId: 'u', masterId: 'm9' }),
    ).rejects.toBeInstanceOf(AuthorizationError)
  })

  it('works with no representação linked yet', async () => {
    const { useCase } = setup([], {})

    const result = await useCase.execute({ masterOrganizationId: 'm', userId: 'u', now: NOW })

    expect(result.representations).toEqual([])
    expect(result.totals.conversionPercent).toBeNull()
    expect(result.totals.goalCents).toBeNull()
    expect(result.periodStart.toISOString()).toBe('2026-10-01T03:00:00.000Z')
  })
})

describe('GetMasterRepresentationDashboardUseCase', () => {
  it('opens the owner dashboard of a linked representação', async () => {
    const { management, organizationRepository } = setup(['a'], { a: dashboard('Alfa', {}) })
    const useCase = new GetMasterRepresentationDashboardUseCase(
      management as unknown as GetManagementDashboardUseCase,
      organizationRepository,
    )

    const result = await useCase.execute({
      masterOrganizationId: 'm',
      representationId: 'a',
      userId: 'u',
    })

    expect(result.scope.label).toBe('Alfa')
  })

  it('refuses a representação of another Master', async () => {
    const { management, organizationRepository } = setup(['a'], {})
    const useCase = new GetMasterRepresentationDashboardUseCase(
      management as unknown as GetManagementDashboardUseCase,
      organizationRepository,
    )

    await expect(
      useCase.execute({ masterOrganizationId: 'm', representationId: 'z', userId: 'u' }),
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(management.execute).not.toHaveBeenCalled()
  })
})
