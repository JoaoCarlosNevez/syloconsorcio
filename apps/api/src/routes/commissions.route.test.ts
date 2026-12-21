// Tests: commissionsRoute — contrato HTTP das comissões (ver spec):
// GET /commissions/mine, GET /commissions (commission.manage), PATCH /commissions/:id.

import type {
  CommissionRecord,
  IAuthProvider,
  ICommissionRepository,
  IMembershipRepository,
  IOrganizationRepository,
  IUserRepository,
  UserMembership,
} from '@sylocrm/application'
import { OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'

const IDENTITY = { id: 'user-uuid', email: 'user@empresa.com' }
const ORG_ID = 'org-rep-01'
const AUTH_HEADERS = { authorization: 'Bearer valid-token', 'x-organization-id': ORG_ID }

const MANAGER_MEMBERSHIP: UserMembership = {
  organizationId: ORG_ID,
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Representação Teste',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  sectors: [],
  role: Role.MANAGER,
  status: 'ACTIVE',
}

const SELLER_MEMBERSHIP: UserMembership = { ...MANAGER_MEMBERSHIP, role: Role.SELLER }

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

const COMMISSION_ID = '6f1d7a52-3c1b-4e7a-9a55-0d6c1f0b9e21'

const RECORD: CommissionRecord = {
  id: COMMISSION_ID,
  organizationId: ORG_ID,
  organizationName: 'Representação Teste',
  leadId: 'lead-01',
  leadName: 'Maria',
  quotaPosition: 0,
  quotaAdministrator: 'Porto',
  quotaGroupCode: '1234',
  kind: 'SELLER',
  beneficiaryUserId: IDENTITY.id,
  beneficiaryName: 'Vendedora',
  sellerUserId: IDENTITY.id,
  sellerName: 'Vendedora',
  creditCents: 100_000_00,
  percent: 1.5,
  expectedPayDate: '2026-11-27',
  status: 'ESTIMATED',
  wonAt: new Date('2026-11-26T15:00:00Z'),
  confirmedAt: null,
  paidAt: null,
}

function buildCommissionRepository(): ICommissionRepository {
  return {
    listByLead: vi.fn().mockResolvedValue([]),
    createMany: vi.fn(),
    findById: vi.fn().mockResolvedValue(RECORD),
    update: vi.fn(async (_id, _org, changes) => ({ ...RECORD, ...changes })),
    deleteUnpaid: vi.fn().mockResolvedValue(0),
    list: vi.fn().mockResolvedValue([RECORD]),
    listUnpaidDueBy: vi.fn().mockResolvedValue([]),
    listSellers: vi.fn().mockResolvedValue([{ id: IDENTITY.id, name: 'Vendedora' }]),
    findSupervisorUserId: vi.fn().mockResolvedValue(null),
    setQuotaPercent: vi.fn(),
  }
}

function setup(membership: UserMembership) {
  const commissionRepository = buildCommissionRepository()
  const app = buildApp({
    authProvider: buildAuthProvider(),
    userRepository: buildUserRepository(),
    membershipRepository: buildMembershipRepository(membership),
    commissionRepository,
  })
  return { app, commissionRepository }
}

describe('commissionsRoute', () => {
  it('GET /commissions/mine returns the CommissionList contract', async () => {
    const { app, commissionRepository } = setup(SELLER_MEMBERSHIP)
    const response = await app.inject({
      method: 'GET',
      url: '/commissions/mine?month=2026-11',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(commissionRepository.list).toHaveBeenCalledWith(
      expect.objectContaining({ organizationIds: [ORG_ID], beneficiaryUserIds: [IDENTITY.id] }),
    )
    const body = response.json()
    expect(body.items[0]).toEqual({
      id: COMMISSION_ID,
      leadId: 'lead-01',
      leadName: 'Maria',
      quotaPosition: 0,
      quotaLabel: 'Porto · Grupo 1234',
      kind: 'SELLER',
      beneficiaryUserId: IDENTITY.id,
      beneficiaryName: 'Vendedora',
      sellerUserId: IDENTITY.id,
      sellerName: 'Vendedora',
      creditCents: 100_000_00,
      percent: 1.5,
      amountCents: 1_500_00,
      expectedPayDate: '2026-11-27',
      status: 'ESTIMATED',
      wonAt: '2026-11-26T15:00:00.000Z',
      confirmedAt: null,
      paidAt: null,
    })
    expect(body.sellers).toBeUndefined()
    expect(Object.keys(body.totals).sort()).toEqual([
      'confirmedCents',
      'estimatedCents',
      'missingPercentCount',
      'nextPayDate',
      'nextPayDateCents',
      'paidCents',
    ])
  })

  it('GET /commissions/mine rejects a bad month', async () => {
    const { app } = setup(SELLER_MEMBERSHIP)
    const response = await app.inject({
      method: 'GET',
      url: '/commissions/mine?month=2026-1',
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(400)
  })

  it('keeps the Administrativo out of the commissions', async () => {
    const { app } = setup({ ...SELLER_MEMBERSHIP, role: Role.BACKOFFICE })
    const mine = await app.inject({
      method: 'GET',
      url: '/commissions/mine',
      headers: AUTH_HEADERS,
    })
    const patch = await app.inject({
      method: 'PATCH',
      url: '/commissions/00000000-0000-4000-8000-000000000001',
      headers: AUTH_HEADERS,
      payload: { status: 'PAID' },
    })
    expect(mine.statusCode).toBe(403)
    expect(patch.statusCode).toBe(403)
  })

  it('GET /commissions is forbidden to sellers and open to supervisors', async () => {
    expect(
      (
        await setup(SELLER_MEMBERSHIP).app.inject({
          method: 'GET',
          url: '/commissions',
          headers: AUTH_HEADERS,
        })
      ).statusCode,
    ).toBe(403)

    const { app, commissionRepository } = setup(MANAGER_MEMBERSHIP)
    const response = await app.inject({
      method: 'GET',
      url: '/commissions?status=CONFIRMED',
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(200)
    expect(commissionRepository.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'CONFIRMED' }),
    )
    expect(response.json().sellers).toEqual([{ id: IDENTITY.id, name: 'Vendedora' }])
  })

  it('PATCH /commissions/:id marks as paid', async () => {
    const { app } = setup(MANAGER_MEMBERSHIP)
    const response = await app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: AUTH_HEADERS,
      payload: { status: 'PAID' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ status: 'PAID', paidAt: expect.any(String) })
  })

  it('PATCH /commissions/:id validates the body and is forbidden to sellers', async () => {
    const manager = setup(MANAGER_MEMBERSHIP)
    const invalid = await manager.app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: AUTH_HEADERS,
      payload: { percent: 1.234 },
    })
    expect(invalid.statusCode).toBe(400)

    const seller = await setup(SELLER_MEMBERSHIP).app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: AUTH_HEADERS,
      payload: { status: 'PAID' },
    })
    expect(seller.statusCode).toBe(403)
  })

  it('PATCH /commissions/:id returns 404 when the commission does not exist', async () => {
    const { app, commissionRepository } = setup(MANAGER_MEMBERSHIP)
    vi.mocked(commissionRepository.findById).mockResolvedValue(null)
    const response = await app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: AUTH_HEADERS,
      payload: { status: 'CONFIRMED' },
    })
    expect(response.statusCode).toBe(404)
  })
})

describe('commissionsRoute — Master (network.read)', () => {
  const MASTER_ORG_ID = 'org-master-01'
  const MASTER_HEADERS = { ...AUTH_HEADERS, 'x-organization-id': MASTER_ORG_ID }
  const MASTER_MEMBERSHIP: UserMembership = {
    ...MANAGER_MEMBERSHIP,
    organizationId: MASTER_ORG_ID,
    organizationType: OrganizationType.MASTER,
    organizationName: 'Master Teste',
    role: Role.ADMIN,
  }

  function setupMaster(children: string[]) {
    const commissionRepository = buildCommissionRepository()
    // Só acha a comissão se a org dela estiver entre as do Master.
    vi.mocked(commissionRepository.findById).mockImplementation(async (_id, organizationIds) =>
      organizationIds.includes(ORG_ID) ? RECORD : null,
    )
    const organizationRepository = {
      findChildOrganizationIds: vi.fn().mockResolvedValue(children),
      findById: vi.fn(async (id: string) => ({
        id,
        name: `Org ${id}`,
        type: id === MASTER_ORG_ID ? OrganizationType.MASTER : OrganizationType.REPRESENTACAO,
      })),
      create: vi.fn(),
      list: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    } as unknown as IOrganizationRepository
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(),
      membershipRepository: buildMembershipRepository(MASTER_MEMBERSHIP),
      organizationRepository,
      commissionRepository,
    })
    return { app, commissionRepository }
  }

  it('GET /commissions/network lists the Representações commissions with organization data', async () => {
    const { app, commissionRepository } = setupMaster([ORG_ID])
    const response = await app.inject({
      method: 'GET',
      url: '/commissions/network?month=2026-11',
      headers: MASTER_HEADERS,
    })
    expect(response.statusCode).toBe(200)
    expect(commissionRepository.list).toHaveBeenCalledWith(
      expect.objectContaining({ organizationIds: [ORG_ID] }),
    )
    const body = response.json()
    expect(body.items[0]).toMatchObject({
      id: COMMISSION_ID,
      organizationId: ORG_ID,
      organizationName: 'Representação Teste',
    })
    expect(body.organizations).toEqual([{ id: ORG_ID, name: `Org ${ORG_ID}` }])
    expect(body.sellers).toEqual([{ id: IDENTITY.id, name: 'Vendedora' }])
  })

  it('GET /commissions/network is forbidden outside a Master', async () => {
    const response = await setup(MANAGER_MEMBERSHIP).app.inject({
      method: 'GET',
      url: '/commissions/network',
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(403)
  })

  it('PATCH /commissions/:id lets the master of the Representação mark it as paid', async () => {
    const { app } = setupMaster([ORG_ID])
    const response = await app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: MASTER_HEADERS,
      payload: { status: 'PAID' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ status: 'PAID', organizationId: ORG_ID })
  })

  it('PATCH /commissions/:id from a master of another network is not found', async () => {
    const { app } = setupMaster(['org-rep-other'])
    const response = await app.inject({
      method: 'PATCH',
      url: `/commissions/${COMMISSION_ID}`,
      headers: MASTER_HEADERS,
      payload: { status: 'PAID' },
    })
    expect(response.statusCode).toBe(404)
  })
})
