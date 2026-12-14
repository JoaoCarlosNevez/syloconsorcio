// Tests: CreateLeadCommentUseCase — comentar conta como primeiro contato.

import { DataScope, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import { CreateLeadCommentUseCase } from './create-lead-comment.use-case'

const MEMBERSHIP: MembershipContext = {
  organizationId: 'org-01',
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Representação Teste',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  role: Role.SELLER,
  dataScope: DataScope.OWN,
  permissions: [],
}

const COMMENTED_AT = new Date('2026-02-02T10:00:00Z')

function setup(lead: Partial<LeadRecord> | null) {
  const leadRepository = {
    findById: vi
      .fn()
      .mockResolvedValue(
        lead ? { id: 'lead-01', organizationId: 'org-01', name: 'Fulano', ...lead } : null,
      ),
    createComment: vi.fn().mockResolvedValue({
      id: 'comment-01',
      leadId: 'lead-01',
      userId: 'user-01',
      text: 'Cliente pediu retorno amanhã',
      createdAt: COMMENTED_AT,
    }),
    markFirstContact: vi.fn(),
  } as unknown as ILeadRepository
  const organizationRepository = {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
  } as unknown as IOrganizationRepository
  const useCase = new CreateLeadCommentUseCase(leadRepository, organizationRepository)
  const run = () =>
    useCase.execute({
      leadId: 'lead-01',
      userId: 'user-01',
      membership: MEMBERSHIP,
      text: 'Cliente pediu retorno amanhã',
    })
  return { leadRepository, run }
}

describe('CreateLeadCommentUseCase — first contact', () => {
  it('records the first contact at the comment time', async () => {
    const { leadRepository, run } = setup({ firstContactAt: null })

    await run()

    expect(leadRepository.markFirstContact).toHaveBeenCalledWith('lead-01', COMMENTED_AT)
  })

  it('keeps an existing first contact', async () => {
    const { leadRepository, run } = setup({ firstContactAt: new Date('2026-01-10T00:00:00Z') })

    await run()

    expect(leadRepository.markFirstContact).not.toHaveBeenCalled()
  })

  it('does nothing for a lead out of scope', async () => {
    const { leadRepository, run } = setup(null)

    await expect(run()).resolves.toBeNull()
    expect(leadRepository.createComment).not.toHaveBeenCalled()
    expect(leadRepository.markFirstContact).not.toHaveBeenCalled()
  })
})
