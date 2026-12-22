// Tests: CreateLeadUseCase
//
// Cobre a regra "telefone único por organização" — antes só era exercitada
// indiretamente via leads.route.test.ts.

import { AuthorizationError, Role, ValidationError } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { ICommissionRepository } from '../ports/commission.repository'
import type { FunnelRecord, IFunnelRepository } from '../ports/funnel.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import { CreateLeadUseCase } from './create-lead.use-case'

const ORG_ID = 'org-01'
const FUNNEL_ID = 'funnel-01'
const FIRST_STAGE_ID = 'stage-first'

const SAMPLE_FUNNEL: FunnelRecord = {
  id: FUNNEL_ID,
  organizationId: ORG_ID,
  name: 'Padrão',
  isDefault: true,
  duplicateToFunnelId: null,
  isActive: true,
  kind: 'SALES' as const,
  stages: [{ id: FIRST_STAGE_ID, funnelId: FUNNEL_ID, name: 'Lead', color: '#000', position: 0 }],
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
}

const EXISTING_LEAD: LeadRecord = {
  id: 'lead-existing',
  organizationId: ORG_ID,
  name: 'Já Cadastrado',
  phone: '(11) 90000-0000',
  email: null,
  segment: 'Imobiliário',
  valueCents: 1_000_00,
  quotaCount: 1,
  source: 'SITE',
  funnelId: FUNNEL_ID,
  stageId: FIRST_STAGE_ID,
  assignedUserId: null,
  stageChangedAt: new Date('2026-01-01T00:00:00Z'),
  lostAt: null,
  lostReason: null,
  wonByUserId: null,
  wonValueCents: null,
  firstContactAt: null,
  wonAt: null,
  tags: [],
  notes: null,
  profession: null,
  incomeCents: null,
  maritalStatus: null,
  cpf: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
}

function buildFunnelRepository(overrides: Partial<IFunnelRepository> = {}): IFunnelRepository {
  return {
    listByOrganization: vi.fn().mockResolvedValue([SAMPLE_FUNNEL]),
    findById: vi.fn().mockResolvedValue(SAMPLE_FUNNEL),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    countLeadsByStage: vi.fn().mockResolvedValue(0),
    countLeadsByFunnel: vi.fn().mockResolvedValue(0),
    ...overrides,
  }
}

function buildLeadRepository(overrides: Partial<ILeadRepository> = {}): ILeadRepository {
  return {
    list: vi.fn(),
    findById: vi.fn(),
    create: vi.fn().mockResolvedValue(EXISTING_LEAD),
    update: vi.fn(),
    delete: vi.fn(),
    recordAssignmentChange: vi.fn(),
    listAssignmentHistory: vi.fn(),
    listComments: vi.fn(),
    createComment: vi.fn(),
    markFirstContact: vi.fn(),
    sumWonValueCentsInDefaultFunnel: vi.fn().mockResolvedValue(0),
    findByPhone: vi.fn().mockResolvedValue(null),
    ...overrides,
  }
}

const VALID_INPUT = {
  organizationId: ORG_ID,
  funnelId: FUNNEL_ID,
  name: 'Novo Lead',
  phone: '(11) 91111-1111',
  segment: 'Imobiliário',
  valueCents: 1_000_00,
  source: 'SITE',
}

describe('CreateLeadUseCase', () => {
  it('does not let a seller create a lead straight in the ADM funnel', async () => {
    const leadRepository = buildLeadRepository()
    const funnelRepository = buildFunnelRepository({
      findById: vi.fn().mockResolvedValue({ ...SAMPLE_FUNNEL, kind: 'BACKOFFICE' }),
    })
    const useCase = new CreateLeadUseCase(leadRepository, funnelRepository)

    await expect(useCase.execute({ ...VALID_INPUT, actorRole: Role.SELLER })).rejects.toThrow(
      AuthorizationError,
    )
    await expect(
      useCase.execute({ ...VALID_INPUT, actorRole: Role.BACKOFFICE }),
    ).resolves.toBeDefined()
  })

  it('a card created straight in the ADM is a sale: its commissions are born', async () => {
    const created = { ...EXISTING_LEAD, id: 'lead-adm', clientId: null, assignedUserId: null }
    const leadRepository = buildLeadRepository({ create: vi.fn().mockResolvedValue(created) })
    const funnelRepository = buildFunnelRepository({
      findById: vi.fn().mockResolvedValue({ ...SAMPLE_FUNNEL, kind: 'BACKOFFICE' }),
    })
    const createMany = vi.fn()
    const commissionRepository = {
      listByLead: vi.fn().mockResolvedValue([]),
      findSupervisorUserId: vi.fn().mockResolvedValue(null),
      createMany,
    } as unknown as ICommissionRepository
    const useCase = new CreateLeadUseCase(
      leadRepository,
      funnelRepository,
      undefined,
      commissionRepository,
    )

    await useCase.execute({ ...VALID_INPUT, createdByUserId: 'adm-01', actorRole: Role.BACKOFFICE })

    expect(createMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'SELLER',
          leadId: 'lead-adm',
          sellerUserId: 'adm-01',
          wonAt: created.createdAt,
        }),
      ]),
    )
  })

  it('a lead created in a sales funnel has no commission until it is won', async () => {
    const createMany = vi.fn()
    const commissionRepository = {
      listByLead: vi.fn().mockResolvedValue([]),
      createMany,
    } as unknown as ICommissionRepository
    const useCase = new CreateLeadUseCase(
      buildLeadRepository(),
      buildFunnelRepository(),
      undefined,
      commissionRepository,
    )
    await useCase.execute({ ...VALID_INPUT, createdByUserId: 'seller-01' })
    expect(createMany).not.toHaveBeenCalled()
  })

  it('does not create a lead in a turned-off funnel', async () => {
    const leadRepository = buildLeadRepository()
    const funnelRepository = buildFunnelRepository({
      findById: vi
        .fn()
        .mockResolvedValue({ ...SAMPLE_FUNNEL, kind: 'BACKOFFICE', isActive: false }),
    })
    const useCase = new CreateLeadUseCase(leadRepository, funnelRepository)

    await expect(useCase.execute(VALID_INPUT)).rejects.toThrow('desligado')
    expect(leadRepository.create).not.toHaveBeenCalled()
  })

  it('rejects when a lead with the same phone already exists in the organization', async () => {
    const leadRepository = buildLeadRepository({
      findByPhone: vi.fn().mockResolvedValue(EXISTING_LEAD),
    })
    const useCase = new CreateLeadUseCase(leadRepository, buildFunnelRepository())

    await expect(useCase.execute(VALID_INPUT)).rejects.toThrow(ValidationError)
    expect(leadRepository.create).not.toHaveBeenCalled()
  })

  it('ignores phone formatting when checking for duplicates', async () => {
    const leadRepository = buildLeadRepository()
    const useCase = new CreateLeadUseCase(leadRepository, buildFunnelRepository())

    await useCase.execute(VALID_INPUT)

    expect(leadRepository.findByPhone).toHaveBeenCalledWith(ORG_ID, VALID_INPUT.phone)
  })

  it('creates the lead in the first stage of the funnel when the phone is free', async () => {
    const leadRepository = buildLeadRepository()
    const useCase = new CreateLeadUseCase(leadRepository, buildFunnelRepository())

    await useCase.execute(VALID_INPUT)

    expect(leadRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ stageId: FIRST_STAGE_ID }),
    )
  })
})
