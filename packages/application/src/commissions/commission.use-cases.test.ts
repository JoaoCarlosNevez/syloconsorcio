// Tests: comissões — datas, nascimento no Ganho, sincronização com a ficha,
// regra do vendedor, listagem/totais, gestão (PATCH) e aviso de sexta.

import {
  AuthorizationError,
  DataScope,
  OrganizationType,
  Permission,
  Role,
  ValidationError,
} from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import { SaveLeadAdhesionUseCase } from '../leads/lead-adhesion.use-cases'
import { UpdateLeadUseCase } from '../leads/update-lead.use-case'
import { buildPushMessage } from '../notifications/push-message'
import type {
  CommissionChanges,
  CommissionFilter,
  CommissionRecord,
  ICommissionRepository,
  NewCommission,
} from '../ports/commission.repository'
import type { IFunnelRepository } from '../ports/funnel.repository'
import type {
  AdhesionQuotaFields,
  ILeadAdhesionRepository,
} from '../ports/lead-adhesion.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { IMembershipRepository, TeamMember } from '../ports/membership.repository'
import type { INotificationRepository, NewNotification } from '../ports/notification.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { IStorageProvider } from '../ports/storage.provider'
import { expectedPayDateFor, nextPayDate } from './commission-dates'
import {
  ListCommissionsUseCase,
  NotifyCommissionsDueUseCase,
  UpdateCommissionUseCase,
  applyCommissionPercentRule,
  syncLeadCommissions,
} from './commission.use-cases'

const ORG_ID = 'org-01'
const SELLER_ID = 'seller-01'
const MANAGER_ID = 'manager-01'

function membership(overrides: Partial<MembershipContext> = {}): MembershipContext {
  return {
    organizationId: ORG_ID,
    organizationType: OrganizationType.REPRESENTACAO,
    organizationName: 'Representação',
    organizationIconUrl: null,
    organizationSecondaryColor: null,
    role: Role.SELLER,
    tier: 'bronze',
    sectors: [],
    dataScope: DataScope.OWN,
    permissions: [],
    ...overrides,
  }
}

const SELLER = membership()
const MANAGER = membership({
  role: Role.MANAGER,
  dataScope: DataScope.REPRESENTATION,
  permissions: [Permission.COMMISSION_MANAGE],
})

const WON_AT = new Date('2026-11-26T15:00:00Z') // quinta, 12:00 em Brasília

const LEAD: LeadRecord = {
  id: 'lead-01',
  organizationId: ORG_ID,
  name: 'Maria',
  phone: '(11) 90000-0000',
  email: null,
  segment: 'Imobiliário',
  valueCents: 300_000_00,
  quotaCount: 2,
  source: 'SITE',
  funnelId: 'funnel-sales',
  stageId: 'stage-last',
  assignedUserId: SELLER_ID,
  stageChangedAt: WON_AT,
  lostAt: null,
  lostReason: null,
  wonByUserId: null,
  wonValueCents: null,
  firstContactAt: null,
  wonAt: WON_AT,
  tags: [],
  notes: null,
  profession: null,
  incomeCents: null,
  maritalStatus: null,
  cpf: null,
  createdAt: WON_AT,
  updatedAt: WON_AT,
}

function quota(overrides: Partial<AdhesionQuotaFields> = {}): AdhesionQuotaFields {
  return {
    administrator: 'Porto',
    assetValueCents: null,
    assetCode: null,
    planTable: null,
    assetType: null,
    groupCode: '1234',
    quotaNumber: null,
    downPaymentCents: null,
    prepaidInstallments: null,
    paymentMethod: null,
    installmentDueDay: null,
    termMonths: 200,
    installments: [{ from: 1, to: 200, valueCents: 534_92 }],
    commissionPercent: null,
    ...overrides,
  }
}

/** Repositório em memória — o suficiente pras regras. */
function fakeRepository(initial: CommissionRecord[] = [], supervisorUserId: string | null = null) {
  const rows = [...initial]
  const quotaPercents: { leadId: string; position: number; percent: number | null }[] = []
  let nextId = rows.length + 1
  const repository: ICommissionRepository & {
    rows: CommissionRecord[]
    quotaPercents: typeof quotaPercents
  } = {
    rows,
    quotaPercents,
    listByLead: async (leadId) =>
      rows.filter((row) => row.leadId === leadId).sort((a, b) => a.quotaPosition - b.quotaPosition),
    createMany: async (items: readonly NewCommission[]) => {
      for (const item of items) {
        rows.push({
          ...item,
          id: `c-${nextId++}`,
          organizationName: 'Representação',
          leadName: LEAD.name,
          quotaAdministrator: null,
          quotaGroupCode: null,
          beneficiaryUserId:
            item.kind === 'SELLER'
              ? item.sellerUserId
              : item.kind === 'SUPERVISOR'
                ? item.beneficiaryUserId
                : null,
          beneficiaryName:
            item.kind === 'SELLER'
              ? item.sellerUserId
              : item.kind === 'SUPERVISOR'
                ? item.beneficiaryUserId
                : null,
          sellerName: item.sellerUserId,
          status: 'ESTIMATED',
          confirmedAt: null,
          paidAt: null,
        })
      }
    },
    findById: async (id, organizationIds) =>
      rows.find((row) => row.id === id && organizationIds.includes(row.organizationId)) ?? null,
    update: async (id, _organizationId, changes: CommissionChanges) => {
      const row = rows.find((candidate) => candidate.id === id)
      if (!row) return null
      const { confirmedByUserId: _c, paidByUserId: _p, ...rest } = changes
      Object.assign(row, rest)
      return { ...row }
    },
    deleteUnpaid: async (leadId, positions) => {
      const before = rows.length
      for (let index = rows.length - 1; index >= 0; index--) {
        const row = rows[index] as CommissionRecord
        if (row.leadId !== leadId) continue
        const matches = positions
          ? positions.includes(row.quotaPosition) && row.status === 'ESTIMATED'
          : row.status !== 'PAID'
        if (matches) rows.splice(index, 1)
      }
      return before - rows.length
    },
    list: vi.fn(async (filter: CommissionFilter) =>
      rows.filter(
        (row) =>
          filter.organizationIds.includes(row.organizationId) &&
          (!filter.kinds || filter.kinds.includes(row.kind)) &&
          (!filter.sellerUserIds || filter.sellerUserIds.includes(row.sellerUserId)) &&
          (!filter.beneficiaryUserIds ||
            (row.beneficiaryUserId !== null &&
              filter.beneficiaryUserIds.includes(row.beneficiaryUserId))) &&
          (!filter.status || row.status === filter.status),
      ),
    ),
    listSellers: async (organizationIds) => [
      ...new Map(
        rows
          .filter((row) => organizationIds.includes(row.organizationId))
          .map((row) => [row.sellerUserId, { id: row.sellerUserId, name: row.sellerName }]),
      ).values(),
    ],
    listUnpaidDueBy: async (payDate) =>
      rows.filter((row) => row.status !== 'PAID' && row.expectedPayDate <= payDate),
    findSupervisorUserId: async () => supervisorUserId,
    setQuotaPercent: async (leadId, position, percent) => {
      quotaPercents.push({ leadId, position, percent })
    },
  }
  return repository
}

function commission(overrides: Partial<CommissionRecord> = {}): CommissionRecord {
  // Na do vendedor, quem recebe é o próprio vendedor.
  const seller = overrides.sellerUserId ?? SELLER_ID
  return {
    id: 'c-1',
    organizationId: ORG_ID,
    organizationName: 'Representação',
    leadId: LEAD.id,
    leadName: LEAD.name,
    quotaPosition: 0,
    quotaAdministrator: 'Porto',
    quotaGroupCode: '1234',
    kind: 'SELLER',
    beneficiaryUserId: seller,
    beneficiaryName: 'Vendedora',
    sellerUserId: SELLER_ID,
    sellerName: 'Vendedora',
    creditCents: 100_000_00,
    percent: 1.5,
    expectedPayDate: '2026-11-27',
    status: 'ESTIMATED',
    wonAt: WON_AT,
    confirmedAt: null,
    paidAt: null,
    ...overrides,
  }
}

describe('commission dates (Brasília)', () => {
  it('pays on the first Friday strictly after the win', () => {
    expect(expectedPayDateFor(new Date('2026-11-26T15:00:00Z'))).toBe('2026-11-27') // quinta
    expect(expectedPayDateFor(new Date('2026-11-27T15:00:00Z'))).toBe('2026-12-04') // sexta
    // Sexta 23:30 em Brasília já é sábado em UTC — continua sendo sexta.
    expect(expectedPayDateFor(new Date('2026-11-28T02:30:00Z'))).toBe('2026-12-04')
    // Sábado → sexta seguinte, virando o mês.
    expect(expectedPayDateFor(new Date('2026-11-28T15:00:00Z'))).toBe('2026-12-04')
  })

  it('next pay date counts today when today is Friday', () => {
    expect(nextPayDate(new Date('2026-11-27T12:00:00Z'))).toBe('2026-11-27')
    expect(nextPayDate(new Date('2026-11-30T12:00:00Z'))).toBe('2026-12-04')
  })
})

describe('syncLeadCommissions', () => {
  it('a card created straight in the ADM is a sale: commissions dated by the ADM entry', async () => {
    const enteredAt = new Date('2026-12-02T13:00:00Z') // quarta
    const admCard: LeadRecord = {
      ...LEAD,
      wonAt: null,
      clientId: null,
      quotaCount: 1,
      createdAt: enteredAt,
    }
    const repository = fakeRepository()
    await syncLeadCommissions(repository, {
      lead: admCard,
      quotas: [],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'create',
      soldAt: enteredAt,
    })
    expect(repository.rows.find((row) => row.kind === 'SELLER')).toMatchObject({
      wonAt: enteredAt,
      expectedPayDate: '2026-12-04',
      sellerUserId: SELLER_ID,
    })

    // A ficha salva depois acerta o vendedor e as cotas da mesma venda.
    await syncLeadCommissions(repository, {
      lead: admCard,
      quotas: [quota({ assetValueCents: 100_000_00 }), quota({ assetValueCents: 200_000_00 })],
      adhesionSellerUserId: 'seller-ficha',
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    const own = repository.rows.filter((row) => row.kind === 'SELLER')
    expect(own).toHaveLength(2)
    expect(own.every((row) => row.sellerUserId === 'seller-ficha')).toBe(true)
  })

  it('a reopened Comercial lead keeps ignoring ficha saves', async () => {
    const repository = fakeRepository()
    await syncLeadCommissions(repository, {
      lead: { ...LEAD, clientId: null, createdAt: new Date('2026-11-01T12:00:00Z') },
      quotas: [],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'create',
    })
    const before = repository.rows.length
    await syncLeadCommissions(repository, {
      lead: { ...LEAD, wonAt: null, clientId: null, createdAt: new Date('2026-11-01T12:00:00Z') },
      quotas: [quota(), quota()],
      adhesionSellerUserId: 'seller-ficha',
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    expect(repository.rows).toHaveLength(before)
  })

  it('creates one commission per quota on the win, with credit and percent from the ficha', async () => {
    const repository = fakeRepository()
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ assetValueCents: 200_000_00, commissionPercent: 1.5 }), quota()],
      adhesionSellerUserId: 'seller-ficha',
      fallbackSellerUserId: 'actor',
      mode: 'create',
    })

    const own = repository.rows.filter((row) => row.kind === 'SELLER')
    expect(own).toHaveLength(2)
    expect(own[0]).toMatchObject({
      quotaPosition: 0,
      creditCents: 200_000_00,
      percent: 1.5,
      sellerUserId: 'seller-ficha',
      expectedPayDate: '2026-11-27',
      status: 'ESTIMATED',
    })
    // Sem crédito na cota: valor do lead ÷ número de cotas.
    expect(own[1]).toMatchObject({
      quotaPosition: 1,
      creditCents: 150_000_00,
      percent: null,
    })
  })

  it('without a ficha creates a single commission for the lead, seller = assignee', async () => {
    const repository = fakeRepository()
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'create',
    })
    expect(repository.rows.filter((row) => row.kind === 'SELLER')).toEqual([
      expect.objectContaining({ creditCents: 300_000_00, sellerUserId: SELLER_ID, percent: null }),
    ])
  })

  it('does nothing on a ficha save when the lead has no commissions (no retroactive)', async () => {
    const repository = fakeRepository()
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ commissionPercent: 2 })],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    expect(repository.rows).toHaveLength(0)
  })

  it('updates unpaid commissions, keeps paid ones and drops estimates of removed quotas', async () => {
    const repository = fakeRepository([
      commission({ id: 'c-1', quotaPosition: 0, percent: 1 }),
      commission({ id: 'c-2', quotaPosition: 1, status: 'PAID', percent: 1 }),
      commission({ id: 'c-3', quotaPosition: 2, percent: 1 }),
    ])
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [
        quota({ assetValueCents: 100_000_00, commissionPercent: 2 }),
        quota({ assetValueCents: 100_000_00, commissionPercent: 3 }),
      ],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })

    expect(repository.rows.map((row) => [row.id, row.percent])).toEqual([
      ['c-1', 2],
      ['c-2', 1],
    ])
  })

  it('turns a confirmed commission back into an estimate when the % is cleared', async () => {
    const repository = fakeRepository([
      commission({ status: 'CONFIRMED', confirmedAt: new Date(), creditCents: 100_000_00 }),
    ])
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ assetValueCents: 100_000_00, commissionPercent: null })],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    expect(repository.rows[0]).toMatchObject({
      status: 'ESTIMATED',
      percent: null,
      confirmedAt: null,
    })
  })
})

describe('applyCommissionPercentRule', () => {
  const confirmed = [commission({ status: 'CONFIRMED', percent: 1.5, confirmedAt: new Date() })]

  it('forbids a seller from changing the % of a confirmed commission', () => {
    expect(() =>
      applyCommissionPercentRule(
        [quota({ commissionPercent: 3 })],
        [quota({ commissionPercent: 1.5 })],
        confirmed,
        SELLER,
      ),
    ).toThrow(AuthorizationError)
  })

  it('lets a seller resave the ficha unchanged, keeping the confirmed %', () => {
    const result = applyCommissionPercentRule(
      [quota({ commissionPercent: null })],
      [quota({ commissionPercent: null })],
      confirmed,
      SELLER,
    )
    expect(result[0]?.commissionPercent).toBe(1.5)
  })

  it('lets a seller edit while the commission is still an estimate', () => {
    const result = applyCommissionPercentRule(
      [quota({ commissionPercent: 3 })],
      [quota({ commissionPercent: 1.5 })],
      [commission({ status: 'ESTIMATED' })],
      SELLER,
    )
    expect(result[0]?.commissionPercent).toBe(3)
  })

  it('lets owner/supervisor change a confirmed %', () => {
    const result = applyCommissionPercentRule(
      [quota({ commissionPercent: 3 })],
      [quota({ commissionPercent: 1.5 })],
      confirmed,
      MANAGER,
    )
    expect(result[0]?.commissionPercent).toBe(3)
  })
})

describe('ListCommissionsUseCase', () => {
  const NOW = new Date('2026-11-30T15:00:00Z') // segunda → próxima sexta 04/12

  it('lists the user own commissions with totals', async () => {
    const repository = fakeRepository([
      commission({ id: 'a', percent: 1.5, creditCents: 100_000_00, expectedPayDate: '2026-11-27' }),
      commission({
        id: 'b',
        status: 'CONFIRMED',
        percent: 1,
        creditCents: 100_000_00,
        expectedPayDate: '2026-12-11',
      }),
      commission({ id: 'c', status: 'PAID', percent: 2, creditCents: 50_000_00 }),
      commission({ id: 'd', percent: null }),
      commission({ id: 'e', sellerUserId: 'other' }),
    ])
    const result = await new ListCommissionsUseCase(repository).execute({
      userId: SELLER_ID,
      membership: SELLER,
      scope: 'mine',
      now: NOW,
    })

    // Mais recente (previsão) primeiro.
    expect(result.items.map((item) => item.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(result.items.find((item) => item.id === 'a')).toMatchObject({
      amountCents: 1_500_00,
      quotaLabel: 'Porto · Grupo 1234',
    })
    expect(result.totals).toEqual({
      estimatedCents: 1_500_00,
      confirmedCents: 1_000_00,
      paidCents: 1_000_00,
      nextPayDate: '2026-12-04',
      // Só a "a" (atrasada) vence até a próxima sexta.
      nextPayDateCents: 1_500_00,
      missingPercentCount: 1,
    })
  })

  it('filters by month on the expected pay date', async () => {
    const repository = fakeRepository()
    await new ListCommissionsUseCase(repository).execute({
      userId: SELLER_ID,
      membership: SELLER,
      scope: 'mine',
      month: '2026-02',
      now: NOW,
    })
    expect(repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        payDateFrom: '2026-02-01',
        payDateTo: '2026-02-28',
        unpaidOrPaidSince: undefined,
      }),
    )
  })

  it('without month lists unpaid + paid in the last 60 days', async () => {
    const repository = fakeRepository()
    await new ListCommissionsUseCase(repository).execute({
      userId: SELLER_ID,
      membership: SELLER,
      scope: 'mine',
      now: NOW,
    })
    expect(repository.list).toHaveBeenCalledWith(
      expect.objectContaining({ unpaidOrPaidSince: new Date('2026-10-01T15:00:00Z') }),
    )
  })

  it('requires commission.manage for the team view', async () => {
    await expect(
      new ListCommissionsUseCase(fakeRepository()).execute({
        userId: SELLER_ID,
        membership: SELLER,
        scope: 'team',
      }),
    ).rejects.toThrow(AuthorizationError)
  })

  it('a supervisor with a team only sees the team', async () => {
    const repository = fakeRepository([
      commission({ id: 'team', sellerUserId: SELLER_ID }),
      commission({ id: 'other', sellerUserId: 'other-seller' }),
    ])
    const supervisor = { ...MANAGER, teamUserIds: [SELLER_ID] }
    const useCase = new ListCommissionsUseCase(repository)

    const all = await useCase.execute({ userId: MANAGER_ID, membership: supervisor, scope: 'team' })
    expect(all.items.map((item) => item.id)).toEqual(['team'])

    const outside = await useCase.execute({
      userId: MANAGER_ID,
      membership: supervisor,
      scope: 'team',
      sellerUserId: 'other-seller',
    })
    expect(outside.items).toEqual([])
  })

  it('the team view lists the sellers the user can filter, regardless of filters', async () => {
    const repository = fakeRepository([
      commission({ id: 'a', sellerUserId: SELLER_ID, sellerName: 'Bruna' }),
      // Já saiu da organização, mas tem comissão.
      commission({ id: 'b', sellerUserId: 'gone', sellerName: 'Ana' }),
    ])
    const membershipRepository = {
      findActiveByOrganizationId: vi.fn().mockResolvedValue([
        { userId: SELLER_ID, name: 'Bruna', email: 'b@x.com', status: 'ACTIVE' },
        { userId: 'new-seller', name: null, email: 'carla@x.com', status: 'ACTIVE' },
        { userId: MANAGER_ID, name: 'Davi', email: 'd@x.com', status: 'ACTIVE' },
      ]),
    } as unknown as IMembershipRepository
    const useCase = new ListCommissionsUseCase(repository, membershipRepository)

    const owner = await useCase.execute({
      userId: MANAGER_ID,
      membership: MANAGER,
      scope: 'team',
      status: 'PAID',
    })
    expect(owner.items).toEqual([])
    expect(owner.sellers).toEqual([
      { id: 'gone', name: 'Ana' },
      { id: SELLER_ID, name: 'Bruna' },
      { id: 'new-seller', name: 'carla@x.com' },
      { id: MANAGER_ID, name: 'Davi' },
    ])

    const supervisor = await useCase.execute({
      userId: MANAGER_ID,
      membership: { ...MANAGER, teamUserIds: [SELLER_ID] },
      scope: 'team',
    })
    expect(supervisor.sellers).toEqual([
      { id: SELLER_ID, name: 'Bruna' },
      { id: MANAGER_ID, name: 'Davi' },
    ])

    const mine = await useCase.execute({ userId: SELLER_ID, membership: SELLER, scope: 'mine' })
    expect(mine.sellers).toBeUndefined()
  })

  it('rejects an invalid month', async () => {
    await expect(
      new ListCommissionsUseCase(fakeRepository()).execute({
        userId: SELLER_ID,
        membership: SELLER,
        scope: 'mine',
        month: '2026-13',
      }),
    ).rejects.toThrow(ValidationError)
  })
})

describe('UpdateCommissionUseCase', () => {
  const NOW = new Date('2026-11-27T13:00:00Z')

  it('marks as paid (and confirmed), then undoing clears paidAt', async () => {
    const repository = fakeRepository([commission()])
    const useCase = new UpdateCommissionUseCase(repository)

    const paid = await useCase.execute({
      id: 'c-1',
      userId: MANAGER_ID,
      membership: MANAGER,
      status: 'PAID',
      now: NOW,
    })
    expect(paid).toMatchObject({ status: 'PAID', paidAt: NOW, confirmedAt: NOW })

    const back = await useCase.execute({
      id: 'c-1',
      userId: MANAGER_ID,
      membership: MANAGER,
      status: 'CONFIRMED',
    })
    expect(back).toMatchObject({ status: 'CONFIRMED', paidAt: null, confirmedAt: NOW })
  })

  it('changing the % also writes it to the quota in the ficha', async () => {
    const repository = fakeRepository([commission({ quotaPosition: 1 })])
    const result = await new UpdateCommissionUseCase(repository).execute({
      id: 'c-1',
      userId: MANAGER_ID,
      membership: MANAGER,
      percent: 2.25,
      expectedPayDate: '2026-12-04',
    })
    expect(result).toMatchObject({
      percent: 2.25,
      amountCents: 2_250_00,
      expectedPayDate: '2026-12-04',
    })
    expect(repository.quotaPercents).toEqual([{ leadId: LEAD.id, position: 1, percent: 2.25 }])
  })

  it('does not confirm without a %', async () => {
    await expect(
      new UpdateCommissionUseCase(fakeRepository([commission({ percent: null })])).execute({
        id: 'c-1',
        userId: MANAGER_ID,
        membership: MANAGER,
        status: 'CONFIRMED',
      }),
    ).rejects.toThrow(ValidationError)
  })

  it('rejects invalid % and dates', async () => {
    const useCase = new UpdateCommissionUseCase(fakeRepository([commission()]))
    for (const input of [{ percent: 0 }, { percent: 100.5 }, { percent: 1.234 }]) {
      await expect(
        useCase.execute({ id: 'c-1', userId: MANAGER_ID, membership: MANAGER, ...input }),
      ).rejects.toThrow(ValidationError)
    }
    await expect(
      useCase.execute({
        id: 'c-1',
        userId: MANAGER_ID,
        membership: MANAGER,
        expectedPayDate: '2026-02-30',
      }),
    ).rejects.toThrow(ValidationError)
  })

  it('is only for owner/supervisor, and a supervisor only for the team', async () => {
    const repository = fakeRepository([commission({ sellerUserId: 'other-seller' })])
    const useCase = new UpdateCommissionUseCase(repository)
    await expect(
      useCase.execute({ id: 'c-1', userId: SELLER_ID, membership: SELLER, status: 'CONFIRMED' }),
    ).rejects.toThrow(AuthorizationError)
    expect(
      await useCase.execute({
        id: 'c-1',
        userId: MANAGER_ID,
        membership: { ...MANAGER, teamUserIds: [SELLER_ID] },
        status: 'CONFIRMED',
      }),
    ).toBeNull()
  })
})

describe('NotifyCommissionsDueUseCase', () => {
  function member(overrides: Partial<TeamMember>): TeamMember {
    return {
      userId: 'x',
      name: null,
      email: 'x@example.com',
      avatarUrl: null,
      role: Role.SELLER,
      status: 'ACTIVE',
      salesGoalCents: null,
      tier: 'bronze',
      supervisorUserId: null,
      sectors: [],
      ...overrides,
    }
  }

  function setup() {
    const repository = fakeRepository([
      commission({ id: 'a', percent: 1.5, creditCents: 100_000_00, expectedPayDate: '2026-11-27' }),
      commission({ id: 'b', percent: 1, creditCents: 100_000_00, expectedPayDate: '2026-11-20' }),
      commission({
        id: 'c',
        sellerUserId: 'seller-02',
        percent: 1,
        creditCents: 50_000_00,
        expectedPayDate: '2026-11-27',
      }),
      // Fora: sem %, paga, ou prevista pra depois.
      commission({ id: 'd', percent: null }),
      commission({ id: 'e', status: 'PAID' }),
      commission({ id: 'f', expectedPayDate: '2026-12-04' }),
    ])
    const members = [
      member({ userId: 'owner', role: Role.ADMIN }),
      member({ userId: MANAGER_ID, role: Role.MANAGER }),
      member({ userId: 'manager-with-team', role: Role.MANAGER }),
      member({ userId: 'seller-02', supervisorUserId: 'manager-with-team' }),
    ]
    const membershipRepository = {
      findActiveByOrganizationId: vi.fn().mockResolvedValue(members),
    } as unknown as IMembershipRepository
    const sent: NewNotification[] = []
    const notifications = {
      notify: vi.fn(async (notification: NewNotification) => {
        sent.push(notification)
      }),
    } as unknown as INotificationRepository
    return {
      sent,
      useCase: new NotifyCommissionsDueUseCase(repository, membershipRepository, notifications),
    }
  }

  it('does nothing outside Friday morning', async () => {
    const { useCase, sent } = setup()
    await useCase.execute({ now: new Date('2026-11-26T11:00:00Z') }) // quinta 08:00
    await useCase.execute({ now: new Date('2026-11-27T10:59:00Z') }) // sexta 07:59
    await useCase.execute({ now: new Date('2026-11-27T15:00:00Z') }) // sexta 12:00
    expect(sent).toEqual([])
  })

  it('on Friday 08:00 tells each seller and each owner/supervisor, with a dedupe key', async () => {
    const { useCase, sent } = setup()
    await useCase.execute({ now: new Date('2026-11-27T11:00:00Z') })

    const byUser = new Map(sent.map((notification) => [notification.userId, notification]))
    expect(byUser.get(SELLER_ID)).toMatchObject({
      type: 'commission.due',
      organizationId: ORG_ID,
      title: 'Previsão de comissão pra hoje: R$ 2.500,00 (2 cotas)',
      dedupeKey: `commission.due:seller:${ORG_ID}:2026-11-27`,
    })
    expect(byUser.get('seller-02')?.title).toBe('Previsão de comissão pra hoje: R$ 500,00 (1 cota)')
    expect(byUser.get('owner')?.title).toBe('Comissões a pagar hoje: R$ 3.000,00 de 2 pessoas')
    // Supervisor sem time vê a organização; com time, só o time.
    expect(byUser.get(MANAGER_ID)?.title).toBe('Comissões a pagar hoje: R$ 3.000,00 de 2 pessoas')
    expect(byUser.get('manager-with-team')?.title).toBe(
      'Comissões a pagar hoje: R$ 500,00 de 1 pessoa',
    )
    expect(byUser.get('owner')?.dedupeKey).toBe(`commission.due:team:${ORG_ID}:2026-11-27`)
  })
})

const COMPLETE_QUOTA: Partial<AdhesionQuotaFields> = {
  assetValueCents: 100_000_00,
  planTable: 'Plano A',
  assetType: 'Imóvel',
  paymentMethod: 'Boleto',
  commissionPercent: 1,
}

describe('UpdateLeadUseCase → comissões', () => {
  const SALES_FUNNEL = {
    id: 'funnel-sales',
    organizationId: ORG_ID,
    name: 'Comercial',
    isDefault: true,
    duplicateToFunnelId: null,
    isActive: true,
    kind: 'COMMERCIAL' as const,
    stages: [
      { id: 'stage-last', funnelId: 'funnel-sales', name: 'Fechado', color: '#000', position: 0 },
    ],
    createdAt: WON_AT,
    updatedAt: WON_AT,
  }
  const ADM_FUNNEL = {
    ...SALES_FUNNEL,
    id: 'funnel-adm',
    name: 'ADM',
    isDefault: false,
    kind: 'BACKOFFICE' as const,
    stages: [{ id: 'adm-first', funnelId: 'funnel-adm', name: 'Novo', color: '#000', position: 0 }],
  }

  function setup(before: LeadRecord, after: LeadRecord) {
    const leadRepository = {
      findById: vi.fn().mockResolvedValue(before),
      update: vi.fn().mockResolvedValue(after),
      create: vi.fn().mockResolvedValue({ ...after, id: 'lead-copy', funnelId: 'funnel-adm' }),
      findByPhone: vi.fn().mockResolvedValue(null),
      recordAssignmentChange: vi.fn(),
    } as unknown as ILeadRepository
    const funnelRepository = {
      findById: vi.fn((id: string) =>
        Promise.resolve(id === 'funnel-adm' ? ADM_FUNNEL : SALES_FUNNEL),
      ),
      listByOrganization: vi.fn().mockResolvedValue([SALES_FUNNEL, ADM_FUNNEL]),
    } as unknown as IFunnelRepository
    const organizationRepository = {
      findChildOrganizationIds: vi.fn().mockResolvedValue([]),
    } as unknown as IOrganizationRepository
    const leadAdhesionRepository = {
      findByLead: vi.fn().mockResolvedValue({
        leadId: LEAD.id,
        organizationId: ORG_ID,
        sellerUserId: SELLER_ID,
        birthplace: 'São Paulo',
        spouseName: null,
        address: 'Rua A, 1',
        zipCode: '01000-000',
        quotas: [quota(COMPLETE_QUOTA), quota({ ...COMPLETE_QUOTA, commissionPercent: 2 })],
      }),
      upsert: vi.fn(),
      listDocuments: vi.fn().mockResolvedValue([]),
    } as unknown as ILeadAdhesionRepository
    const repository = fakeRepository()
    const useCase = new UpdateLeadUseCase(
      leadRepository,
      organizationRepository,
      funnelRepository,
      undefined,
      { leadAdhesionRepository, storage: {} as IStorageProvider },
      null,
      repository,
    )
    return { useCase, repository }
  }

  it('creates the commissions when the Comercial lead is won', async () => {
    const complete = {
      ...LEAD,
      profession: 'Médica',
      incomeCents: 20_000_00,
      email: 'maria@exemplo.com',
      maritalStatus: 'Solteira',
    }
    const { useCase, repository } = setup({ ...complete, wonAt: null }, complete)
    await useCase.execute({
      id: LEAD.id,
      userId: SELLER_ID,
      membership: MANAGER,
      changes: { won: true },
    })
    expect(
      repository.rows
        .filter((row) => row.kind === 'SELLER')
        .map((row) => [row.quotaPosition, row.percent]),
    ).toEqual([
      [0, 1],
      [1, 2],
    ])
  })

  it('deletes the unpaid commissions when the lead is reopened', async () => {
    const { useCase, repository } = setup(LEAD, { ...LEAD, wonAt: null })
    repository.rows.push(
      commission({ id: 'open' }),
      commission({ id: 'paid', quotaPosition: 1, status: 'PAID' }),
    )
    await useCase.execute({
      id: LEAD.id,
      userId: SELLER_ID,
      membership: MANAGER,
      changes: { won: false },
    })
    expect(repository.rows.map((row) => row.id)).toEqual(['paid'])
  })
})

describe('SaveLeadAdhesionUseCase → comissões', () => {
  function setup(status: CommissionRecord['status']) {
    const stored = {
      leadId: LEAD.id,
      organizationId: ORG_ID,
      sellerUserId: null,
      birthplace: null,
      spouseName: null,
      phone2: null,
      address: null,
      zipCode: null,
      preferredAdministrator: null,
      contactHours: null,
      notes: null,
      quotas: [quota({ assetValueCents: 100_000_00, commissionPercent: 1.5 })],
      updatedByUserId: null,
      createdAt: WON_AT,
      updatedAt: WON_AT,
    }
    const leadAdhesionRepository = {
      findByLead: vi.fn().mockResolvedValue(stored),
      upsert: vi.fn(async (input: typeof stored) => ({ ...stored, quotas: input.quotas })),
    } as unknown as ILeadAdhesionRepository
    const repository = fakeRepository([
      commission({
        status,
        percent: 1.5,
        confirmedAt: status === 'ESTIMATED' ? null : new Date('2026-11-27T12:00:00Z'),
      }),
    ])
    const useCase = new SaveLeadAdhesionUseCase(
      { findById: vi.fn().mockResolvedValue(LEAD) } as unknown as ILeadRepository,
      { findChildOrganizationIds: vi.fn() } as unknown as IOrganizationRepository,
      {} as IMembershipRepository,
      leadAdhesionRepository,
      undefined,
      repository,
    )
    const fields = (percent: number | null) => ({
      ...stored,
      quotas: [quota({ assetValueCents: 100_000_00, commissionPercent: percent })],
    })
    return { useCase, repository, fields }
  }

  it('a seller changing the % of a confirmed commission gets 403', async () => {
    const { useCase, fields } = setup('CONFIRMED')
    await expect(
      useCase.execute({
        leadId: LEAD.id,
        userId: SELLER_ID,
        membership: SELLER,
        fields: fields(3),
      }),
    ).rejects.toThrow(AuthorizationError)
  })

  it('editing the % while estimated updates the commission and returns commissionConfirmedAt', async () => {
    const { useCase, repository, fields } = setup('ESTIMATED')
    const saved = await useCase.execute({
      leadId: LEAD.id,
      userId: SELLER_ID,
      membership: SELLER,
      fields: { ...fields(2), sellerUserId: null },
    })
    expect(repository.rows[0]?.percent).toBe(2)
    expect(saved?.quotas[0]).toMatchObject({ commissionPercent: 2, commissionConfirmedAt: null })
  })
})

describe('push of the Friday notice', () => {
  function pending(audience: 'seller' | 'team') {
    return {
      id: 'n-1',
      userId: SELLER_ID,
      organizationId: ORG_ID,
      type: 'commission.due' as const,
      title: 'Comissões a pagar hoje: R$ 10,00 de 1 pessoa',
      metadata: { audience, totalCents: 1000, count: 1, payDate: '2026-11-27' },
      taskId: null,
      actorName: null,
      createdAt: new Date('2026-11-27T11:00:00Z'),
      preferences: null,
    }
  }

  it('opens the team view for owner/supervisor and the own view for the seller', () => {
    expect(buildPushMessage(pending('team')).url).toBe(`/m/comissoes?org=${ORG_ID}&visao=equipe`)
    expect(buildPushMessage(pending('seller')).url).toBe(`/m/comissoes?org=${ORG_ID}`)
  })
})

describe('Master (network.read)', () => {
  const MASTER_ID = 'master-01'
  const MASTER = membership({
    organizationId: MASTER_ID,
    organizationType: OrganizationType.MASTER,
    role: Role.ADMIN,
    dataScope: DataScope.MASTER,
    permissions: [Permission.REPORTS_READ, Permission.NETWORK_READ],
  })
  const ORGS: Record<string, { name: string; parent: string | null; type: OrganizationType }> = {
    [MASTER_ID]: { name: 'Master', parent: null, type: OrganizationType.MASTER },
    'org-01': { name: 'Rep Sul', parent: MASTER_ID, type: OrganizationType.REPRESENTACAO },
    'org-02': { name: 'Rep Norte', parent: MASTER_ID, type: OrganizationType.REPRESENTACAO },
    'org-other': { name: 'Outra rede', parent: 'master-02', type: OrganizationType.REPRESENTACAO },
    'master-02': { name: 'Outro Master', parent: null, type: OrganizationType.MASTER },
  }
  const organizationRepository = {
    findChildOrganizationIds: vi.fn(async (id: string) =>
      Object.entries(ORGS)
        .filter(([, org]) => org.parent === id)
        .map(([childId]) => childId),
    ),
    findById: vi.fn(async (id: string) => {
      const org = ORGS[id]
      return org ? { id, name: org.name, type: org.type, parentOrganizationId: org.parent } : null
    }),
  } as unknown as IOrganizationRepository

  function rows() {
    return fakeRepository([
      commission({ id: 'sul', organizationId: 'org-01', organizationName: 'Rep Sul' }),
      commission({
        id: 'norte',
        organizationId: 'org-02',
        organizationName: 'Rep Norte',
        sellerUserId: 'seller-norte',
        sellerName: 'Nina',
        creditCents: 200_000_00,
        percent: 1,
      }),
      commission({ id: 'fora', organizationId: 'org-other', sellerUserId: 'seller-fora' }),
    ])
  }

  it('lists the commissions of the master Representações, with orgs and sellers to filter', async () => {
    const useCase = new ListCommissionsUseCase(rows(), null, organizationRepository)
    const all = await useCase.execute({
      userId: 'master-user',
      membership: MASTER,
      scope: 'network',
    })
    expect(all.items.map((item) => [item.id, item.organizationName])).toEqual([
      ['sul', 'Rep Sul'],
      ['norte', 'Rep Norte'],
    ])
    expect(all.organizations).toEqual([
      { id: 'org-02', name: 'Rep Norte' },
      { id: 'org-01', name: 'Rep Sul' },
    ])
    expect(all.sellers?.map((seller) => seller.id).sort()).toEqual([SELLER_ID, 'seller-norte'])

    const one = await useCase.execute({
      userId: 'master-user',
      membership: MASTER,
      scope: 'network',
      organizationId: 'org-02',
    })
    expect(one.items.map((item) => item.id)).toEqual(['norte'])
    // Filtros não mudam as opções.
    expect(one.organizations).toHaveLength(2)

    const otherNetwork = await useCase.execute({
      userId: 'master-user',
      membership: MASTER,
      scope: 'network',
      organizationId: 'org-other',
    })
    expect(otherNetwork.items).toEqual([])
  })

  it('the network view requires network.read', async () => {
    await expect(
      new ListCommissionsUseCase(rows(), null, organizationRepository).execute({
        userId: MANAGER_ID,
        membership: MANAGER,
        scope: 'network',
      }),
    ).rejects.toThrow(AuthorizationError)
  })

  it('a master manages commissions of its own Representações only', async () => {
    const repository = rows()
    const useCase = new UpdateCommissionUseCase(repository, organizationRepository)
    const paid = await useCase.execute({
      id: 'sul',
      userId: 'master-user',
      membership: MASTER,
      status: 'PAID',
    })
    expect(paid?.status).toBe('PAID')

    // Comissão de outra rede: não encontrada.
    expect(
      await useCase.execute({
        id: 'fora',
        userId: 'master-user',
        membership: MASTER,
        status: 'PAID',
      }),
    ).toBeNull()
    // Master de outra rede também não acha a da rede deste.
    expect(
      await useCase.execute({
        id: 'sul',
        userId: 'other-master-user',
        membership: { ...MASTER, organizationId: 'master-02' },
        status: 'ESTIMATED',
      }),
    ).toBeNull()
  })

  it('the Friday notice also goes to master members with the network total', async () => {
    const repository = rows()
    const membershipRepository = {
      findActiveByOrganizationId: vi.fn(async (id: string) =>
        id === MASTER_ID
          ? [{ userId: 'master-user', role: Role.ADMIN, status: 'ACTIVE', supervisorUserId: null }]
          : [],
      ),
    } as unknown as IMembershipRepository
    const sent: NewNotification[] = []
    const notifications = {
      notify: vi.fn(async (notification: NewNotification) => {
        sent.push(notification)
      }),
    } as unknown as INotificationRepository
    await new NotifyCommissionsDueUseCase(
      repository,
      membershipRepository,
      notifications,
      organizationRepository,
    ).execute({ now: new Date('2026-11-27T11:00:00Z') })

    const master = sent.find((notification) => notification.userId === 'master-user')
    expect(master).toMatchObject({
      organizationId: MASTER_ID,
      title: 'Comissões a pagar hoje: R$ 3.500,00 de 2 pessoas',
      metadata: expect.objectContaining({ audience: 'team' }),
      dedupeKey: `commission.due:network:${MASTER_ID}:2026-11-27`,
    })
  })
})

describe('commission levels (Supervisor and Representação)', () => {
  const NOW = new Date('2026-11-30T12:00:00Z')
  const OWNER = membership({
    role: Role.ADMIN,
    dataScope: DataScope.REPRESENTATION,
    permissions: [Permission.COMMISSION_MANAGE],
  })

  async function wonWithSupervisor(supervisor: string | null = MANAGER_ID) {
    const repository = fakeRepository([], supervisor)
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ assetValueCents: 200_000_00, commissionPercent: 1.5 }), quota()],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'create',
    })
    return repository
  }

  function find(repository: ReturnType<typeof fakeRepository>, kind: string): CommissionRecord {
    return repository.rows.find((row) => row.kind === kind) as CommissionRecord
  }

  it('on the win creates, per quota, the seller, the supervisor and the representação commissions', async () => {
    const repository = await wonWithSupervisor()
    const byKind = (kind: string) => repository.rows.filter((row) => row.kind === kind)
    expect(byKind('SELLER')).toHaveLength(2)
    expect(byKind('SUPERVISOR')).toEqual([
      expect.objectContaining({ quotaPosition: 0, beneficiaryUserId: MANAGER_ID, percent: null }),
      expect.objectContaining({ quotaPosition: 1, beneficiaryUserId: MANAGER_ID, percent: null }),
    ])
    expect(byKind('REPRESENTATION')).toEqual([
      expect.objectContaining({
        quotaPosition: 0,
        beneficiaryUserId: null,
        creditCents: 200_000_00,
      }),
      expect.objectContaining({
        quotaPosition: 1,
        beneficiaryUserId: null,
        creditCents: 150_000_00,
      }),
    ])
  })

  it('skips the supervisor commission when the seller has no supervisor', async () => {
    const repository = await wonWithSupervisor(null)
    expect(repository.rows.some((row) => row.kind === 'SUPERVISOR')).toBe(false)
    expect(repository.rows.filter((row) => row.kind === 'REPRESENTATION')).toHaveLength(2)
  })

  it('a ficha save keeps the upline % and follows the quota credit', async () => {
    const repository = await wonWithSupervisor()
    const supervisorRow = find(repository, 'SUPERVISOR')
    supervisorRow.percent = 0.5
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ assetValueCents: 250_000_00, commissionPercent: 2 }), quota()],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    expect(supervisorRow).toMatchObject({ percent: 0.5, creditCents: 250_000_00 })
  })

  it('a ficha save on a lead won before the levels does not create them (no retroactive)', async () => {
    const repository = fakeRepository([commission({ id: 'old' })], MANAGER_ID)
    await syncLeadCommissions(repository, {
      lead: LEAD,
      quotas: [quota({ commissionPercent: 2 })],
      adhesionSellerUserId: null,
      fallbackSellerUserId: 'actor',
      mode: 'update',
    })
    expect(repository.rows.map((row) => row.kind)).toEqual(['SELLER'])
  })

  it('"mine": the supervisor sees his own supervisor commission; the owner sees the representação', async () => {
    const repository = await wonWithSupervisor()
    const mine = await new ListCommissionsUseCase(repository).execute({
      userId: MANAGER_ID,
      membership: MANAGER,
      scope: 'mine',
      now: NOW,
    })
    expect(mine.items.map((item) => item.kind)).toEqual(['SUPERVISOR', 'SUPERVISOR'])

    const owner = await new ListCommissionsUseCase(repository).execute({
      userId: 'owner',
      membership: OWNER,
      scope: 'mine',
      now: NOW,
    })
    expect(owner.items.map((item) => item.kind)).toEqual(['REPRESENTATION', 'REPRESENTATION'])
  })

  it('"team": the owner sees seller and supervisor; the supervisor only the sellers', async () => {
    const repository = await wonWithSupervisor()
    const owner = await new ListCommissionsUseCase(repository).execute({
      userId: 'owner',
      membership: OWNER,
      scope: 'team',
      now: NOW,
    })
    expect(new Set(owner.items.map((item) => item.kind))).toEqual(new Set(['SELLER', 'SUPERVISOR']))

    const manager = await new ListCommissionsUseCase(repository).execute({
      userId: MANAGER_ID,
      membership: MANAGER,
      scope: 'team',
      now: NOW,
    })
    expect(new Set(manager.items.map((item) => item.kind))).toEqual(new Set(['SELLER']))
  })

  it('the supervisor sets his own % but cannot confirm it nor touch the representação', async () => {
    const repository = await wonWithSupervisor()
    const useCase = new UpdateCommissionUseCase(repository)
    const own = find(repository, 'SUPERVISOR')
    const representation = find(repository, 'REPRESENTATION')

    const updated = await useCase.execute({
      id: own.id,
      userId: MANAGER_ID,
      membership: MANAGER,
      percent: 0.5,
    })
    expect(updated).toMatchObject({ kind: 'SUPERVISOR', percent: 0.5, amountCents: 1_000_00 })
    // O % do Supervisor não vai pra ficha.
    expect(repository.quotaPercents).toEqual([])

    await expect(
      useCase.execute({ id: own.id, userId: MANAGER_ID, membership: MANAGER, status: 'CONFIRMED' }),
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(
      await useCase.execute({
        id: representation.id,
        userId: MANAGER_ID,
        membership: MANAGER,
        percent: 3,
      }),
    ).toBeNull()
  })

  it('the owner sets the representação %, confirms the supervisor and marks it paid', async () => {
    const repository = await wonWithSupervisor()
    const useCase = new UpdateCommissionUseCase(repository)
    const supervisorRow = find(repository, 'SUPERVISOR')
    const representation = find(repository, 'REPRESENTATION')

    expect(
      await useCase.execute({
        id: representation.id,
        userId: 'owner',
        membership: OWNER,
        percent: 3,
        status: 'PAID',
      }),
    ).toMatchObject({ kind: 'REPRESENTATION', status: 'PAID', amountCents: 6_000_00 })
    expect(
      await useCase.execute({
        id: supervisorRow.id,
        userId: 'owner',
        membership: OWNER,
        percent: 0.5,
        status: 'CONFIRMED',
      }),
    ).toMatchObject({ status: 'CONFIRMED' })
    // Confirmada: o Supervisor não muda mais o próprio %.
    await expect(
      useCase.execute({
        id: supervisorRow.id,
        userId: MANAGER_ID,
        membership: MANAGER,
        percent: 1,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError)
  })
})
