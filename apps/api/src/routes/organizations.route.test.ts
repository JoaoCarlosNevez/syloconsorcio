// Tests: organizationsRoute
//
// POST  /organizations             — só Super Admin; cria Representação ou Master + dono (ADMIN)
// GET   /organizations             — lista todas as organizações
// PATCH /organizations/:id         — edita nome e o Master da Representação
// POST  /organizations/:id/icon    — upload de ícone
// GET   /organizations/:id/members — equipe de uma organização qualquer
// PATCH /organizations/:id/funnels/:funnelId/adhesion-fields — campos da ficha por funil

import type {
  IAuthProvider,
  IFunnelRepository,
  IMembershipRepository,
  IOrganizationRepository,
  IStorageProvider,
  IUserRepository,
} from '@sylocrm/application'
import { ConflictError } from '@sylocrm/domain'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'
import { AuthErrorCode } from '../auth/errors'
import { buildTestPng } from '../test-utils/png'

function buildStorageProvider(): IStorageProvider {
  return {
    deleteFolderFiles: vi.fn(),
    uploadPrivateFile: vi.fn(),
    copyFile: vi.fn().mockResolvedValue(undefined),
    downloadPrivateFile: vi.fn(),
    createSignedUrl: vi.fn(),
    deleteFiles: vi.fn(),
    uploadPublicFile: vi.fn().mockResolvedValue({
      url: 'https://xvzsobntyhvxrbdfboax.supabase.co/storage/v1/object/public/organization-icons/b0000000-0000-4000-8000-000000000001/icon.png',
    }),
  }
}

/** Monta um corpo multipart/form-data mínimo com um único arquivo. */
function buildMultipartUpload(filename: string, contentType: string, content: Buffer | string) {
  const boundary = '----sylocrmTestBoundary'
  const contentBuffer = typeof content === 'string' ? Buffer.from(content) : content
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
  )
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`)
  const payload = Buffer.concat([header, contentBuffer, footer])

  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } }
}

const IDENTITY = { id: 'b0000000-0000-4000-8000-0000000000aa', email: 'admin@sylo.app' }
const AUTH_HEADERS = { authorization: 'Bearer valid-token' }

function buildAuthProvider(createUserResult?: { id: string; email: string }): IAuthProvider {
  return {
    verifyToken: vi.fn().mockResolvedValue(IDENTITY),
    signOut: vi.fn(),
    createUser: vi
      .fn()
      .mockResolvedValue(createUserResult ?? { id: 'owner-uuid', email: 'dono@empresa.com' }),
    deleteUser: vi.fn(),
  }
}

function buildUserRepository(isPlatformAdmin: boolean): IUserRepository {
  return {
    findById: vi
      .fn()
      .mockResolvedValue({ id: IDENTITY.id, email: IDENTITY.email, name: null, isPlatformAdmin }),
    upsert: vi.fn().mockResolvedValue({
      id: 'owner-uuid',
      email: 'dono@empresa.com',
      name: 'Dono',
      isPlatformAdmin: false,
    }),
    updateProfile: vi.fn(),
    listPlatformAdmins: vi.fn().mockResolvedValue([]),
  }
}

function buildOrganizationRepository(): IOrganizationRepository {
  return {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Nova Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      branding: null,
    }),
    list: vi.fn().mockResolvedValue([]),
    findById: vi.fn().mockResolvedValue(null),
    update: vi.fn(),
  }
}

function buildMembershipRepository(): IMembershipRepository {
  return {
    findActiveByUserId: vi.fn().mockResolvedValue([]),
    findActiveByUserAndOrganization: vi.fn().mockResolvedValue(null),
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

function buildFunnelRepository(): IFunnelRepository {
  return {
    listByOrganization: vi.fn().mockResolvedValue([]),
    findById: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockImplementation((input: { organizationId: string; name: string }) =>
      Promise.resolve({
        id: 'funnel-uuid',
        organizationId: input.organizationId,
        name: input.name,
        isDefault: true,
        duplicateToFunnelId: null,
        isActive: true,
        adhesionHiddenFields: [],
        kind: 'SALES' as const,
        stages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ),
    update: vi.fn().mockResolvedValue(null),
    delete: vi.fn().mockResolvedValue(false),
    countLeadsByStage: vi.fn().mockResolvedValue(0),
    countLeadsByFunnel: vi.fn().mockResolvedValue(0),
  }
}

const validPayload = {
  organizationName: 'Nova Representação',
  ownerName: 'Dono',
  ownerEmail: 'dono@empresa.com',
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('POST /organizations', () => {
  it('returns 401 when Authorization header is absent', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      payload: validPayload,
    })

    expect(response.statusCode).toBe(401)
  })

  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: validPayload,
    })

    expect(response.statusCode).toBe(403)
    const body = response.json<{ code: string }>()
    expect(body.code).toBe(AuthErrorCode.PERMISSION_DENIED)
  })

  it('returns 400 when required fields are missing', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: { ownerName: 'Dono', ownerEmail: 'dono@empresa.com' },
    })

    expect(response.statusCode).toBe(400)
  })

  it('returns 400 when only one of the owner fields is sent', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: { organizationName: 'Nova Representação', ownerName: 'Dono' },
    })

    expect(response.statusCode).toBe(400)
  })

  it('creates only the organization when no owner is sent', async () => {
    const authProvider = buildAuthProvider()
    const organizationRepository = buildOrganizationRepository()
    const membershipRepository = buildMembershipRepository()
    const funnelRepository = buildFunnelRepository()
    const app = buildApp({
      authProvider,
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository,
      funnelRepository,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: { organizationName: 'Só a organização' },
    })

    expect(response.statusCode).toBe(201)
    const body = response.json<{ organization: { type: string }; owner: null }>()
    expect(body.organization.type).toBe('REPRESENTACAO')
    expect(body.owner).toBeNull()
    expect(authProvider.createUser).not.toHaveBeenCalled()
    expect(membershipRepository.create).not.toHaveBeenCalled()
    // Mesmo sem dono, a organização nasce com o funil padrão.
    expect(funnelRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'b0000000-0000-4000-8000-000000000001',
        isDefault: true,
      }),
    )
  })

  it('creates a Master without funnels — it does not operate leads', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.create = vi.fn().mockImplementation((input: { type: string }) =>
      Promise.resolve({
        id: 'b0000000-0000-4000-8000-000000000001',
        name: 'Rede',
        type: input.type,
        parentOrganizationId: null,
      }),
    )
    const funnelRepository = buildFunnelRepository()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      funnelRepository,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: {
        organizationName: 'Rede',
        type: 'MASTER',
        masterOrganizationId: '11111111-1111-4111-8111-111111111111',
      },
    })

    expect(response.statusCode).toBe(201)
    expect(organizationRepository.create).toHaveBeenCalledWith({
      name: 'Rede',
      type: 'MASTER',
      parentOrganizationId: null,
    })
    expect(funnelRepository.create).not.toHaveBeenCalled()
  })

  it('creates a representação already linked to a Master', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi
      .fn()
      .mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', type: 'MASTER' })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: {
        organizationName: 'Filial',
        masterOrganizationId: '11111111-1111-4111-8111-111111111111',
      },
    })

    expect(response.statusCode).toBe(201)
    expect(organizationRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'REPRESENTACAO',
        parentOrganizationId: '11111111-1111-4111-8111-111111111111',
      }),
    )
  })

  it('returns 400 when the chosen Master is not a MASTER organization', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi
      .fn()
      .mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', type: 'REPRESENTACAO' })
    const authProvider = buildAuthProvider()
    const app = buildApp({
      authProvider,
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: { ...validPayload, masterOrganizationId: '11111111-1111-4111-8111-111111111111' },
    })

    expect(response.statusCode).toBe(400)
    expect(organizationRepository.create).not.toHaveBeenCalled()
    // Nada fica pela metade: o login do dono nem chega a ser criado.
    expect(authProvider.createUser).not.toHaveBeenCalled()
  })

  it('creates the organization and its owner when the caller is a platform admin', async () => {
    const organizationRepository = buildOrganizationRepository()
    const membershipRepository = buildMembershipRepository()
    const funnelRepository = buildFunnelRepository()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository,
      funnelRepository,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: validPayload,
    })

    expect(response.statusCode).toBe(201)
    const body = response.json<{
      organization: { id: string; type: string }
      owner: { email: string; temporaryPassword: string }
    }>()
    expect(body.organization.type).toBe('REPRESENTACAO')
    expect(body.owner.email).toBe('dono@empresa.com')
    expect(body.owner.temporaryPassword).toBeTruthy()
    expect(membershipRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'b0000000-0000-4000-8000-000000000001',
        role: 'ADMIN',
      }),
    )
    expect(funnelRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'b0000000-0000-4000-8000-000000000001',
        name: 'Comercial',
        isDefault: true,
        kind: 'COMMERCIAL',
      }),
    )
  })

  it('returns 409 when the owner email is already registered', async () => {
    const authProvider = buildAuthProvider()
    authProvider.createUser = vi.fn().mockRejectedValue(new ConflictError('E-mail já cadastrado'))

    const app = buildApp({
      authProvider,
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository: buildFunnelRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: AUTH_HEADERS,
      payload: validPayload,
    })

    expect(response.statusCode).toBe(409)
  })
})

// ── GET /organizations ──────────────────────────────────────────────────────

describe('GET /organizations', () => {
  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('lists all organizations for a platform admin', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.list = vi.fn().mockResolvedValue([
      {
        id: 'org-1',
        name: 'Representação A',
        type: 'REPRESENTACAO',
        parentOrganizationId: null,
        branding: null,
      },
    ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ organizations: { id: string }[] }>()
    expect(body.organizations).toHaveLength(1)
  })
})

// ── GET /organizations/members ────────────────────────────────────────────────

describe('GET /organizations/members', () => {
  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('lists members across every organization for a platform admin', async () => {
    const membershipRepository = buildMembershipRepository()
    membershipRepository.findAll = vi.fn().mockResolvedValue([
      {
        userId: 'u1',
        name: 'Dono',
        email: 'dono@empresa.com',
        role: 'ADMIN',
        status: 'ACTIVE',
        organizationId: 'org-1',
        organizationName: 'Representação A',
      },
    ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ members: { organizationId: string }[] }>()
    expect(body.members).toHaveLength(1)
    expect(body.members[0]?.organizationId).toBe('org-1')
  })

  it('also returns the platform admins, even those without an organization', async () => {
    const userRepository = buildUserRepository(true)
    userRepository.listPlatformAdmins = vi.fn().mockResolvedValue([
      {
        id: 'admin-1',
        email: 'admin@sylo.com',
        name: 'Admin Sem Org',
        avatarUrl: null,
        isPlatformAdmin: true,
      },
    ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository,
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<{ platformAdmins: unknown[] }>().platformAdmins).toEqual([
      { userId: 'admin-1', name: 'Admin Sem Org', email: 'admin@sylo.com', avatarUrl: null },
    ])
  })
})

// ── POST /organizations/members ─────────────────────────────────────────────

describe('POST /organizations/members', () => {
  const validMemberPayload = {
    organizationId: 'b0000000-0000-4000-8000-000000000001',
    name: 'Novo Supervisor',
    email: 'supervisor@empresa.com',
    role: 'MANAGER',
  }

  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: validMemberPayload,
    })

    expect(response.statusCode).toBe(403)
  })

  it('returns 400 for an invalid role', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: { ...validMemberPayload, role: 'SUPER' },
    })

    expect(response.statusCode).toBe(400)
  })

  it('returns 404 when the target organization does not exist', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: validMemberPayload,
    })

    expect(response.statusCode).toBe(404)
  })

  it('creates an ADMIN for an existing organization that has none yet', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: false,
      branding: null,
    })
    const membershipRepository = buildMembershipRepository()
    const app = buildApp({
      authProvider: buildAuthProvider({ id: 'new-user-uuid', email: 'novo-admin@empresa.com' }),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: { ...validMemberPayload, email: 'novo-admin@empresa.com', role: 'ADMIN' },
    })

    expect(response.statusCode).toBe(201)
    const body = response.json<{ member: { role: string; temporaryPassword: string } }>()
    expect(body.member.role).toBe('ADMIN')
    expect(body.member.temporaryPassword).toBeTruthy()
    expect(membershipRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'b0000000-0000-4000-8000-000000000001',
        role: 'ADMIN',
      }),
    )
  })

  it('returns 409 when the email is already registered', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: false,
      branding: null,
    })
    const authProvider = buildAuthProvider()
    authProvider.createUser = vi.fn().mockRejectedValue(new ConflictError('E-mail já cadastrado'))
    const app = buildApp({
      authProvider,
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: validMemberPayload,
    })

    expect(response.statusCode).toBe(409)
  })

  it('returns 409 when the organization already has an ADMIN', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: false,
      branding: null,
    })
    const membershipRepository = buildMembershipRepository()
    membershipRepository.findActiveByOrganizationId = vi.fn().mockResolvedValue([
      {
        userId: 'existing-admin-uuid',
        name: 'Dono Existente',
        email: 'dono@empresa.com',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    ])
    const app = buildApp({
      authProvider: buildAuthProvider({ id: 'new-user-uuid', email: 'segundo-admin@empresa.com' }),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/organizations/members',
      headers: AUTH_HEADERS,
      payload: { ...validMemberPayload, email: 'segundo-admin@empresa.com', role: 'ADMIN' },
    })

    expect(response.statusCode).toBe(409)
    expect(membershipRepository.create).not.toHaveBeenCalled()
  })
})

// ── PATCH /organizations/:id ─────────────────────────────────────────────────

describe('PATCH /organizations/:id', () => {
  it('returns 404 when the organization does not exist', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'PATCH',
      url: '/organizations/b0000000-0000-4000-8000-0000000000ff',
      headers: AUTH_HEADERS,
      payload: { name: 'Novo Nome' },
    })

    expect(response.statusCode).toBe(404)
  })

  it('turns the base plan on for a platform admin', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.update = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isBasePlan: true,
      branding: null,
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'PATCH',
      url: '/organizations/b0000000-0000-4000-8000-000000000001',
      headers: AUTH_HEADERS,
      payload: { isBasePlan: true },
    })

    expect(response.statusCode).toBe(200)
    expect(organizationRepository.update).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000001',
      { isBasePlan: true },
    )
  })

  it('updates the organization name for a platform admin', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.update = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Novo Nome',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      branding: null,
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'PATCH',
      url: '/organizations/b0000000-0000-4000-8000-000000000001',
      headers: AUTH_HEADERS,
      payload: { name: 'Novo Nome' },
    })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ organization: { name: string } }>()
    expect(body.organization.name).toBe('Novo Nome')
  })
  it('links a representação to a Master', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi
      .fn()
      .mockImplementation((id: string) =>
        Promise.resolve(
          id === '11111111-1111-4111-8111-111111111111'
            ? { id, type: 'MASTER' }
            : { id, name: 'Filial', type: 'REPRESENTACAO', parentOrganizationId: null },
        ),
      )
    organizationRepository.update = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      type: 'REPRESENTACAO',
      parentOrganizationId: '11111111-1111-4111-8111-111111111111',
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'PATCH',
      url: '/organizations/b0000000-0000-4000-8000-000000000001',
      headers: AUTH_HEADERS,
      payload: { masterOrganizationId: '11111111-1111-4111-8111-111111111111' },
    })

    expect(response.statusCode).toBe(200)
    expect(organizationRepository.update).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000001',
      {
        parentOrganizationId: '11111111-1111-4111-8111-111111111111',
      },
    )
  })

  it('returns 400 when trying to put a Master under another Master', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi
      .fn()
      .mockImplementation((id: string) => Promise.resolve({ id, type: 'MASTER' }))
    organizationRepository.update = vi.fn()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'PATCH',
      url: '/organizations/b0000000-0000-4000-8000-000000000001',
      headers: AUTH_HEADERS,
      payload: { masterOrganizationId: '11111111-1111-4111-8111-111111111111' },
    })

    expect(response.statusCode).toBe(400)
    expect(organizationRepository.update).not.toHaveBeenCalled()
  })
})

// ── POST /organizations/:id/icon ─────────────────────────────────────────────

describe('POST /organizations/:id/icon', () => {
  it('returns 404 when the organization does not exist', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      storageProvider: buildStorageProvider(),
    })

    const { payload, headers } = buildMultipartUpload('icon.png', 'image/png', 'fake-image-bytes')
    const response = await app.inject({
      method: 'POST',
      url: '/organizations/b0000000-0000-4000-8000-0000000000ff/icon',
      headers: { ...AUTH_HEADERS, ...headers },
      payload,
    })

    expect(response.statusCode).toBe(404)
  })

  it('uploads the icon and updates the organization branding regardless of White Label', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: false,
      branding: null,
    })
    organizationRepository.update = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: false,
      branding: { iconUrl: 'https://example.com/icon.png' },
    })
    const storageProvider = buildStorageProvider()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      storageProvider,
    })

    const { payload, headers } = buildMultipartUpload('icon.png', 'image/png', buildTestPng(64, 64))
    const response = await app.inject({
      method: 'POST',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/icon',
      headers: { ...AUTH_HEADERS, ...headers },
      payload,
    })

    expect(response.statusCode).toBe(200)
    expect(storageProvider.uploadPublicFile).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: 'organization-icons',
        path: 'b0000000-0000-4000-8000-000000000001/icon.webp',
      }),
    )
    expect(storageProvider.deleteFolderFiles).toHaveBeenCalledWith({
      bucket: 'organization-icons',
      folder: 'b0000000-0000-4000-8000-000000000001',
      keepPath: 'b0000000-0000-4000-8000-000000000001/icon.webp',
    })
    expect(organizationRepository.update).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000001',
      expect.objectContaining({
        branding: expect.objectContaining({ iconUrl: expect.any(String) }),
      }),
    )
  })

  it('returns 400 for an unsupported image format', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: true,
      branding: null,
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      storageProvider: buildStorageProvider(),
    })

    const { payload, headers } = buildMultipartUpload('icon.gif', 'image/gif', 'fake-image-bytes')
    const response = await app.inject({
      method: 'POST',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/icon',
      headers: { ...AUTH_HEADERS, ...headers },
      payload,
    })

    expect(response.statusCode).toBe(400)
  })

  it('returns 400 when the image is not square', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: true,
      branding: null,
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      storageProvider: buildStorageProvider(),
    })

    const { payload, headers } = buildMultipartUpload(
      'icon.png',
      'image/png',
      buildTestPng(600, 300),
    )
    const response = await app.inject({
      method: 'POST',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/icon',
      headers: { ...AUTH_HEADERS, ...headers },
      payload,
    })

    expect(response.statusCode).toBe(400)
    const body = response.json<{ code: string }>()
    expect(body.code).toBe('NOT_SQUARE')
  })

  it('returns 400 when the image is larger than 2MB', async () => {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue({
      id: 'b0000000-0000-4000-8000-000000000001',
      name: 'Representação',
      type: 'REPRESENTACAO',
      parentOrganizationId: null,
      isWhiteLabel: true,
      branding: null,
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
      storageProvider: buildStorageProvider(),
    })

    const oversizedContent = Buffer.alloc(2 * 1024 * 1024 + 1, 1)
    const { payload, headers } = buildMultipartUpload('icon.png', 'image/png', oversizedContent)
    const response = await app.inject({
      method: 'POST',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/icon',
      headers: { ...AUTH_HEADERS, ...headers },
      payload,
    })

    expect(response.statusCode).toBe(400)
    const body = response.json<{ code: string }>()
    expect(body.code).toBe('FILE_TOO_LARGE')
  })
})

// ── GET /organizations/:id/members ───────────────────────────────────────────

describe('GET /organizations/:id/members', () => {
  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/members',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it("lists any organization's team for a platform admin", async () => {
    const membershipRepository = buildMembershipRepository()
    membershipRepository.findActiveByOrganizationId = vi
      .fn()
      .mockResolvedValue([
        { userId: 'u1', name: 'Dono', email: 'dono@empresa.com', role: 'ADMIN', status: 'ACTIVE' },
      ])
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/organizations/b0000000-0000-4000-8000-000000000001/members',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ members: unknown[] }>()
    expect(body.members).toHaveLength(1)
    expect(membershipRepository.findActiveByOrganizationId).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000001',
    )
  })
})

// ── DELETE /organizations/members/:userId ───────────────────────────────────

describe('DELETE /organizations/members/:userId', () => {
  it('returns 401 when Authorization header is absent', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'DELETE',
      url: '/organizations/members/b0000000-0000-4000-8000-000000000002',
    })

    expect(response.statusCode).toBe(401)
  })

  it('returns 403 when the caller is not a platform admin', async () => {
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
    })

    const response = await app.inject({
      method: 'DELETE',
      url: '/organizations/members/b0000000-0000-4000-8000-000000000002',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
  })

  it('returns 403 when the platform admin tries to delete their own account', async () => {
    const authProvider = buildAuthProvider()
    const membershipRepository = buildMembershipRepository()
    const app = buildApp({
      authProvider,
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository,
    })

    const response = await app.inject({
      method: 'DELETE',
      url: `/organizations/members/${IDENTITY.id}`,
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(403)
    const body = response.json<{ code: string }>()
    expect(body.code).toBe('AUTHORIZATION_ERROR')
    expect(authProvider.deleteUser).not.toHaveBeenCalled()
    expect(membershipRepository.removeAllForUser).not.toHaveBeenCalled()
  })

  it('deletes the auth identity, all memberships and the avatar file, keeping the users row', async () => {
    const authProvider = buildAuthProvider()
    const membershipRepository = buildMembershipRepository()
    const userRepository = buildUserRepository(true)
    const storageProvider = buildStorageProvider()
    const app = buildApp({
      authProvider,
      userRepository,
      organizationRepository: buildOrganizationRepository(),
      membershipRepository,
      storageProvider,
    })

    const response = await app.inject({
      method: 'DELETE',
      url: '/organizations/members/b0000000-0000-4000-8000-000000000002',
      headers: AUTH_HEADERS,
    })

    expect(response.statusCode).toBe(204)
    expect(membershipRepository.removeAllForUser).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000002',
    )
    expect(authProvider.deleteUser).toHaveBeenCalledWith('b0000000-0000-4000-8000-000000000002')
    expect(storageProvider.deleteFolderFiles).toHaveBeenCalledWith({
      bucket: 'user-avatars',
      folder: 'b0000000-0000-4000-8000-000000000002',
    })
    expect(userRepository.updateProfile).toHaveBeenCalledWith(
      'b0000000-0000-4000-8000-000000000002',
      {
        avatarUrl: null,
      },
    )
  })
})

describe('POST /organizations/:id/archive | /restore', () => {
  const ORG_ID = '7f1c2b8e-1d2a-4c3b-9e8f-0a1b2c3d4e5f'
  const ACTIVE = { id: ORG_ID, name: 'Rep', type: 'REPRESENTACAO', archivedAt: null }

  function setup(isPlatformAdmin = true, current: object | null = ACTIVE) {
    const organizationRepository = buildOrganizationRepository()
    organizationRepository.findById = vi.fn().mockResolvedValue(current)
    organizationRepository.update = vi.fn(
      async (_id: string, input: { archivedAt?: Date | null }) => ({
        ...ACTIVE,
        archivedAt: input.archivedAt ?? null,
      }),
    ) as never
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(isPlatformAdmin),
      organizationRepository,
      membershipRepository: buildMembershipRepository(),
    })
    return { app, organizationRepository }
  }

  it('archives without deleting anything', async () => {
    const { app, organizationRepository } = setup()
    const response = await app.inject({
      method: 'POST',
      url: `/organizations/${ORG_ID}/archive`,
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(200)
    expect(organizationRepository.update).toHaveBeenCalledWith(ORG_ID, {
      archivedAt: expect.any(Date),
    })
    expect(response.json().organization.archivedAt).not.toBeNull()
  })

  it('restores an archived organization', async () => {
    const { app, organizationRepository } = setup(true, { ...ACTIVE, archivedAt: new Date() })
    const response = await app.inject({
      method: 'POST',
      url: `/organizations/${ORG_ID}/restore`,
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(200)
    expect(organizationRepository.update).toHaveBeenCalledWith(ORG_ID, { archivedAt: null })
  })

  it('keeps the original date when archiving twice', async () => {
    const { app, organizationRepository } = setup(true, { ...ACTIVE, archivedAt: new Date() })
    const response = await app.inject({
      method: 'POST',
      url: `/organizations/${ORG_ID}/archive`,
      headers: AUTH_HEADERS,
    })
    expect(response.statusCode).toBe(200)
    expect(organizationRepository.update).not.toHaveBeenCalled()
  })

  it('is only for the platform admin and 404s on unknown ids', async () => {
    const denied = setup(false)
    expect(
      (
        await denied.app.inject({
          method: 'POST',
          url: `/organizations/${ORG_ID}/archive`,
          headers: AUTH_HEADERS,
        })
      ).statusCode,
    ).toBe(403)
    const missing = setup(true, null)
    for (const url of [`/organizations/${ORG_ID}/archive`, '/organizations/not-a-uuid/restore']) {
      expect(
        (await missing.app.inject({ method: 'POST', url, headers: AUTH_HEADERS })).statusCode,
      ).toBe(404)
    }
  })
})

describe('PATCH /organizations/:id/funnels/:funnelId/adhesion-fields', () => {
  const ORG = 'b0000000-0000-4000-8000-000000000001'
  const FUNNEL = 'c0000000-0000-4000-8000-000000000001'
  const URL = `/organizations/${ORG}/funnels/${FUNNEL}/adhesion-fields`

  it('saves the hidden fields of a funnel, deduped and in the options order', async () => {
    const funnelRepository = buildFunnelRepository()
    funnelRepository.update = vi.fn().mockResolvedValue({
      id: 'funnel-uuid',
      name: 'Comercial',
      kind: 'COMMERCIAL',
      isActive: true,
      adhesionHiddenFields: ['birthplace', 'quota.assetCode'],
    })
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository,
    })

    const response = await app.inject({
      method: 'PATCH',
      url: URL,
      headers: AUTH_HEADERS,
      payload: { hiddenFields: ['quota.assetCode', 'birthplace', 'birthplace'] },
    })

    expect(response.statusCode).toBe(200)
    expect(funnelRepository.update).toHaveBeenCalledWith(FUNNEL, ORG, {
      adhesionHiddenFields: ['birthplace', 'quota.assetCode'],
    })
  })

  it('rejects an unknown field (Nome and Vendedor always stay)', async () => {
    const funnelRepository = buildFunnelRepository()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(true),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository,
    })

    const response = await app.inject({
      method: 'PATCH',
      url: URL,
      headers: AUTH_HEADERS,
      payload: { hiddenFields: ['name'] },
    })

    expect(response.statusCode).toBe(400)
    expect(funnelRepository.update).not.toHaveBeenCalled()
  })

  it('is only for the platform admin', async () => {
    const funnelRepository = buildFunnelRepository()
    const app = buildApp({
      authProvider: buildAuthProvider(),
      userRepository: buildUserRepository(false),
      organizationRepository: buildOrganizationRepository(),
      membershipRepository: buildMembershipRepository(),
      funnelRepository,
    })

    const response = await app.inject({
      method: 'PATCH',
      url: URL,
      headers: AUTH_HEADERS,
      payload: { hiddenFields: [] },
    })

    expect(response.statusCode).toBe(403)
    expect(funnelRepository.update).not.toHaveBeenCalled()
  })
})
