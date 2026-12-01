// Tests: parâmetros de rota UUID (lib/uuid-params.ts).
//
// Um :id/:userId/… malformado não pode chegar ao Postgres (500, 22P02): a
// rota responde 404 com o mesmo "não encontrado" de um recurso inexistente.

import type {
  IAuthProvider,
  ILeadRepository,
  IMembershipRepository,
  IUserRepository,
  UserMembership,
} from '@sylocrm/application'
import { OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'
import { malformedUuidParam } from './uuid-params'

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

const VALID_ID = '6f1d7a52-3c1b-4e7a-9a55-0d6c1f0b9e21'

function setup(leadRepository: Partial<ILeadRepository> = {}) {
  return buildApp({
    authProvider: buildAuthProvider(),
    userRepository: buildUserRepository(),
    membershipRepository: buildMembershipRepository(MANAGER_MEMBERSHIP),
    ...(Object.keys(leadRepository).length > 0
      ? { leadRepository: leadRepository as ILeadRepository }
      : {}),
  })
}

describe('malformedUuidParam', () => {
  it('maps the malformed param to the not-found response of its resource', () => {
    expect(malformedUuidParam('/leads/:id', { id: 'abc' })?.code).toBe('LEAD_NOT_FOUND')
    expect(
      malformedUuidParam('/leads/:id/proposals/:proposalId/share', {
        id: VALID_ID,
        proposalId: 'x',
      })?.code,
    ).toBe('PROPOSAL_NOT_FOUND')
    expect(malformedUuidParam('/team/members/:userId', { userId: '1' })?.code).toBe(
      'MEMBER_NOT_FOUND',
    )
    expect(malformedUuidParam('/leads/:id', { id: VALID_ID })).toBeNull()
  })

  it('ignores params that are not ids', () => {
    expect(malformedUuidParam('/public/proposals/:token', { token: 'abc' })).toBeNull()
    expect(
      malformedUuidParam('/leads/:id/checklist/:itemKey', { id: VALID_ID, itemKey: 'x' }),
    ).toBeNull()
    expect(malformedUuidParam('/pwa/icon/:org/:size', { org: 'x', size: '192' })).toBeNull()
  })
})

describe('UUID route params', () => {
  it.each([
    ['GET', '/leads/nao-e-uuid', 'Lead não encontrado.', 'LEAD_NOT_FOUND'],
    ['PATCH', '/leads/123', 'Lead não encontrado.', 'LEAD_NOT_FOUND'],
    ['GET', '/leads/123/adhesion', 'Lead não encontrado.', 'LEAD_NOT_FOUND'],
    ['DELETE', '/tasks/nao-e-uuid', 'Tarefa não encontrada.', 'TASK_NOT_FOUND'],
    ['POST', '/tasks/123/claim', 'Tarefa não encontrada.', 'TASK_NOT_FOUND'],
    ['PATCH', '/tasks/123', 'Tarefa não encontrada.', 'TASK_NOT_FOUND'],
    ['PATCH', '/commissions/123', 'Comissão não encontrada.', 'COMMISSION_NOT_FOUND'],
    ['PUT', '/team/members/abc/tier', 'Membro não encontrado.', 'MEMBER_NOT_FOUND'],
    [
      'GET',
      '/chat/conversations/abc/messages',
      'Conversa não encontrada.',
      'CONVERSATION_NOT_FOUND',
    ],
  ])('%s %s → 404 not found, not 500', async (method, url, error, code) => {
    const response = await setup().inject({
      method: method as 'GET' | 'PATCH' | 'PUT' | 'POST' | 'DELETE',
      url,
      headers: AUTH_HEADERS,
      payload: method === 'PATCH' || method === 'PUT' ? {} : undefined,
    })
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({ error, code, status: 404 })
  })

  it('lets a well-formed id through to the route (still its own 404 when missing)', async () => {
    const findById = vi.fn().mockResolvedValue(null)
    const response = await setup({ findById }).inject({
      method: 'GET',
      url: `/leads/${VALID_ID}`,
      headers: AUTH_HEADERS,
    })
    expect(findById).toHaveBeenCalled()
    expect(response.statusCode).toBe(404)
    expect(response.json().code).toBe('LEAD_NOT_FOUND')
  })

  it('a 22P02 that still reaches the database becomes a 404', async () => {
    const error = Object.assign(new Error('invalid input syntax for type uuid'), { code: '22P02' })
    const response = await setup({ findById: vi.fn().mockRejectedValue(error) }).inject({
      method: 'GET',
      url: `/leads/${VALID_ID}`,
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(404)
  })

  it('other errors keep the default 500', async () => {
    const response = await setup({
      findById: vi.fn().mockRejectedValue(new Error('boom')),
    }).inject({ method: 'GET', url: `/leads/${VALID_ID}`, headers: AUTH_HEADERS })
    expect(response.statusCode).toBe(500)
  })
})
