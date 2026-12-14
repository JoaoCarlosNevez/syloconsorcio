// Tests: ficha de adesão exigida pro Ganho no Comercial.

import { DataScope, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { IFunnelRepository } from '../ports/funnel.repository'
import type {
  AdhesionQuotaFields,
  ILeadAdhesionRepository,
  LeadAdhesionRecord,
} from '../ports/lead-adhesion.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { IStorageProvider } from '../ports/storage.provider'
import { AdhesionIncompleteError, missingAdhesionForWin } from './adhesion-requirements'
import { UpdateLeadUseCase } from './update-lead.use-case'

const LEAD = {
  name: 'Maria',
  profession: 'Médica',
  incomeCents: 20_000_00,
  email: 'maria@exemplo.com',
  maritalStatus: 'Solteira',
  phone: '(11) 90000-0000',
}

function quota(overrides: Partial<AdhesionQuotaFields> = {}): AdhesionQuotaFields {
  return {
    administrator: 'Porto',
    assetValueCents: 100_000_00,
    assetCode: null,
    planTable: 'Plano A',
    assetType: 'Imóvel',
    groupCode: null,
    quotaNumber: null,
    downPaymentCents: null,
    prepaidInstallments: null,
    paymentMethod: 'Boleto',
    installmentDueDay: null,
    termMonths: 200,
    installments: [{ from: 1, to: 200, valueCents: 534_92 }],
    commissionPercent: 1.5,
    ...overrides,
  }
}

const ADHESION = {
  sellerUserId: 'seller-01',
  birthplace: 'São Paulo',
  spouseName: null,
  address: 'Rua A, 1',
  zipCode: '01000-000',
  quotas: [quota()],
}

describe('missingAdhesionForWin', () => {
  it('passes a complete ficha (optional fields and documents do not count)', () => {
    expect(missingAdhesionForWin(LEAD, ADHESION)).toEqual([])
  })

  it('without a ficha, everything from the ficha is missing, in checklist order', () => {
    expect(missingAdhesionForWin({ ...LEAD, profession: null }, null)).toEqual([
      'Vendedor',
      'Administradora / intermediação',
      'Valor do bem',
      'Tabela / plano',
      'Tipo do bem',
      'Prazo (meses)',
      'Parcelas',
      'Forma de pagamento',
      'Comissão (%)',
      'Profissão',
      'Naturalidade',
      'Endereço',
      'CEP atualizado',
    ])
  })

  it('prefixes the quota with several quotas and requires the commission %', () => {
    expect(
      missingAdhesionForWin(LEAD, {
        ...ADHESION,
        zipCode: '  ',
        quotas: [quota(), quota({ commissionPercent: null, paymentMethod: '' })],
      }),
    ).toEqual(['Cota 2: Forma de pagamento', 'Cota 2: Comissão (%)', 'CEP atualizado'])
  })

  it('requires the spouse only for married / união estável', () => {
    expect(missingAdhesionForWin({ ...LEAD, maritalStatus: 'Casada' }, ADHESION)).toEqual([
      'Cônjuge',
    ])
    expect(missingAdhesionForWin({ ...LEAD, maritalStatus: 'União estável' }, ADHESION)).toEqual([
      'Cônjuge',
    ])
    expect(
      missingAdhesionForWin(
        { ...LEAD, maritalStatus: 'Casado' },
        { ...ADHESION, spouseName: 'João' },
      ),
    ).toEqual([])
    expect(missingAdhesionForWin({ ...LEAD, maritalStatus: null }, ADHESION)).toEqual([
      'Estado civil',
    ])
  })

  it('fields hidden in the funnel do not block the win', () => {
    expect(
      missingAdhesionForWin(
        { ...LEAD, profession: null, maritalStatus: 'Casada' },
        { ...ADHESION, birthplace: null, quotas: [quota({ commissionPercent: null })] },
        ['profession', 'birthplace', 'maritalStatus', 'quota.commissionPercent'],
      ),
    ).toEqual([])
    // Nome não se esconde
    expect(missingAdhesionForWin({ ...LEAD, name: '' }, ADHESION, ['name'])).toEqual(['Nome'])
  })

  it('a zero income or value still counts as filled', () => {
    expect(
      missingAdhesionForWin(
        { ...LEAD, incomeCents: 0 },
        { ...ADHESION, quotas: [quota({ assetValueCents: 0 })] },
      ),
    ).toEqual([])
  })
})

describe('UpdateLeadUseCase — Ganho exige a ficha', () => {
  const SALES_LEAD: LeadRecord = {
    id: 'lead-01',
    organizationId: 'org-01',
    ...LEAD,
    segment: 'Imobiliário',
    valueCents: 100_000_00,
    quotaCount: 1,
    source: 'SITE',
    funnelId: 'funnel-01',
    stageId: 'stage-last',
    assignedUserId: 'seller-01',
    stageChangedAt: new Date(),
    lostAt: null,
    lostReason: null,
    wonByUserId: null,
    wonValueCents: null,
    firstContactAt: null,
    wonAt: null,
    tags: [],
    notes: null,
    cpf: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
  // Super Admin entra como Dono, com todas as permissões — não pula a trava.
  const OWNER: MembershipContext = {
    organizationId: 'org-01',
    organizationType: OrganizationType.REPRESENTACAO,
    organizationName: 'Rep',
    organizationIconUrl: null,
    organizationSecondaryColor: null,
    role: Role.ADMIN,
    tier: 'bronze',
    sectors: [],
    dataScope: DataScope.REPRESENTATION,
    permissions: [],
  }

  function setup(
    kind: 'COMMERCIAL' | 'SALES' | 'BACKOFFICE',
    adhesion: Partial<LeadAdhesionRecord> | null,
  ) {
    const funnel = {
      id: 'funnel-01',
      organizationId: 'org-01',
      name: 'Funil',
      isDefault: true,
      duplicateToFunnelId: null,
      isActive: true,
      kind,
      stages: [
        { id: 'stage-last', funnelId: 'funnel-01', name: 'Fim', color: '#000', position: 0 },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const leadRepository = {
      findById: vi.fn().mockResolvedValue(SALES_LEAD),
      update: vi.fn().mockResolvedValue({ ...SALES_LEAD, wonAt: new Date() }),
      findByPhone: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ ...SALES_LEAD, id: 'copy' }),
    } as unknown as ILeadRepository
    const funnelRepository = {
      findById: vi.fn().mockResolvedValue(funnel),
      listByOrganization: vi
        .fn()
        .mockResolvedValue([
          funnel,
          { ...funnel, id: 'adm', kind: 'BACKOFFICE' },
          { ...funnel, id: 'pos', kind: 'POST_SALE' },
        ]),
    } as unknown as IFunnelRepository
    const leadAdhesionRepository = {
      findByLead: vi.fn().mockResolvedValue(adhesion),
      upsert: vi.fn(),
      listDocuments: vi.fn().mockResolvedValue([]),
    } as unknown as ILeadAdhesionRepository
    const useCase = new UpdateLeadUseCase(
      leadRepository,
      { findChildOrganizationIds: vi.fn() } as unknown as IOrganizationRepository,
      funnelRepository,
      undefined,
      { leadAdhesionRepository, storage: {} as IStorageProvider },
    )
    return { useCase, leadRepository }
  }

  const win = { id: 'lead-01', userId: 'owner-01', membership: OWNER, changes: { won: true } }

  it('refuses the Comercial win listing what is missing', async () => {
    const { useCase, leadRepository } = setup('COMMERCIAL', {
      ...ADHESION,
      quotas: [quota(), quota({ commissionPercent: null })],
    })
    const error = await useCase.execute(win).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AdhesionIncompleteError)
    expect((error as AdhesionIncompleteError).missing).toEqual(['Cota 2: Comissão (%)'])
    expect((error as AdhesionIncompleteError).issues[0]?.message).toBe(
      'Preencha a ficha de adesão antes do Ganho: falta Cota 2: Comissão (%).',
    )
    expect(leadRepository.update).not.toHaveBeenCalled()
  })

  it('refuses the Comercial win without a ficha', async () => {
    const { useCase } = setup('COMMERCIAL', null)
    await expect(useCase.execute(win)).rejects.toThrow(AdhesionIncompleteError)
  })

  it('lets the Comercial win through with a complete ficha', async () => {
    const { useCase, leadRepository } = setup('COMMERCIAL', ADHESION)
    await useCase.execute(win)
    expect(leadRepository.update).toHaveBeenCalled()
  })

  it('does not apply to other funnels (ADM keeps its own checklist)', async () => {
    const { useCase, leadRepository } = setup('SALES', null)
    await useCase.execute(win)
    expect(leadRepository.update).toHaveBeenCalled()
  })
})
