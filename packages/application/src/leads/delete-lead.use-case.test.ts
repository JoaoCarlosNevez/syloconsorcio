// Tests: DeleteLeadUseCase — lead ganho (venda) não pode ser apagado.

import { DataScope, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { IActivityLogRepository } from '../ports/activity-log.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import { DeleteLeadUseCase, WonLeadNotDeletableError } from './delete-lead.use-case'

const MEMBERSHIP: MembershipContext = {
  organizationId: 'org-01',
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Representação Teste',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  role: Role.ADMIN,
  dataScope: DataScope.REPRESENTATION,
  permissions: [],
}

const LEAD: LeadRecord = {
  id: 'lead-01',
  organizationId: 'org-01',
  name: 'Fulano',
  phone: '(11) 90000-0000',
  email: null,
  segment: 'Imobiliário',
  valueCents: 1_000_00,
  quotaCount: 1,
  source: 'Indicação',
  funnelId: 'funnel-01',
  stageId: 'stage-01',
  assignedUserId: 'user-01',
  clientId: null,
  stageChangedAt: new Date('2026-01-01T00:00:00Z'),
  lostAt: null,
  lostReason: null,
  wonAt: null,
  wonByUserId: null,
  wonValueCents: null,
  firstContactAt: null,
  tags: [],
  notes: null,
  profession: null,
  incomeCents: null,
  maritalStatus: null,
  cpf: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
}

function setup(lead: LeadRecord | null) {
  const leadRepository = {
    findById: vi.fn().mockResolvedValue(lead),
    delete: vi.fn().mockResolvedValue(lead !== null),
  } as unknown as ILeadRepository
  const organizationRepository = {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
  } as unknown as IOrganizationRepository
  const activityLog = { record: vi.fn() } as unknown as IActivityLogRepository
  const useCase = new DeleteLeadUseCase(leadRepository, organizationRepository, activityLog)
  return { useCase, leadRepository, activityLog }
}

const INPUT = { id: 'lead-01', userId: 'user-01', membership: MEMBERSHIP }

describe('DeleteLeadUseCase', () => {
  it('deletes an open lead and logs it', async () => {
    const { useCase, leadRepository, activityLog } = setup(LEAD)

    await expect(useCase.execute(INPUT)).resolves.toBe(true)

    expect(leadRepository.delete).toHaveBeenCalledWith('lead-01', expect.anything())
    expect(activityLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'lead.deleted', entityId: 'lead-01' }),
    )
  })

  it('deletes a lost lead (only won leads are protected)', async () => {
    const { useCase, leadRepository } = setup({
      ...LEAD,
      lostAt: new Date('2026-02-01T00:00:00Z'),
      lostReason: 'Preço',
    })

    await expect(useCase.execute(INPUT)).resolves.toBe(true)
    expect(leadRepository.delete).toHaveBeenCalled()
  })

  it('refuses to delete a won lead — it is a sale', async () => {
    const { useCase, leadRepository, activityLog } = setup({
      ...LEAD,
      wonAt: new Date('2026-02-01T00:00:00Z'),
      wonByUserId: 'user-01',
      wonValueCents: 1_000_00,
    })

    await expect(useCase.execute(INPUT)).rejects.toBeInstanceOf(WonLeadNotDeletableError)
    expect(leadRepository.delete).not.toHaveBeenCalled()
    expect(activityLog.record).not.toHaveBeenCalled()
  })

  it('returns false when the lead is not in scope', async () => {
    const { useCase } = setup(null)

    await expect(useCase.execute(INPUT)).resolves.toBe(false)
  })
})
