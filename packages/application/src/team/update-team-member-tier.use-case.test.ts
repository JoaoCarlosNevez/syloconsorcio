// Tests: UpdateTeamMemberTierUseCase — só quem está acima define a patente de
// quem está abaixo; o Dono não tem patente.

import { AuthorizationError, MemberTier, Role, ValidationError } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { IActivityLogRepository } from '../ports/activity-log.repository'
import type { IMembershipRepository } from '../ports/membership.repository'
import { UpdateTeamMemberTierUseCase } from './update-team-member-tier.use-case'

function setup() {
  const membershipRepository = {
    updateTier: vi.fn().mockResolvedValue(undefined),
  } as unknown as IMembershipRepository
  const activityLog: IActivityLogRepository = { record: vi.fn(), list: vi.fn() }
  const useCase = new UpdateTeamMemberTierUseCase(membershipRepository, activityLog)
  const run = (
    actorRole: Role,
    targetRole: Role,
    actorIsPlatformAdmin = false,
    tier: MemberTier | null = MemberTier.OURO,
  ) =>
    useCase.execute({
      actorUserId: 'actor',
      actorRole,
      actorIsPlatformAdmin,
      targetUserId: 'target',
      targetRole,
      organizationId: 'org-01',
      tier,
    })
  return { run, membershipRepository }
}

// O Administrativo não chega aqui: a rota exige team.tier_update, que ele não tem.
describe('UpdateTeamMemberTierUseCase', () => {
  it.each([
    [Role.ADMIN, Role.MANAGER],
    [Role.ADMIN, Role.BACKOFFICE],
    [Role.ADMIN, Role.SELLER],
    [Role.MANAGER, Role.SELLER],
  ])('lets %s set the tier of %s', async (actor, target) => {
    const { run, membershipRepository } = setup()
    await run(actor, target)
    expect(membershipRepository.updateTier).toHaveBeenCalledWith('target', 'org-01', 'ouro')
  })

  it.each([
    [Role.MANAGER, Role.BACKOFFICE],
    [Role.MANAGER, Role.MANAGER],
    [Role.SELLER, Role.SELLER],
  ])('refuses %s setting the tier of %s', async (actor, target) => {
    const { run, membershipRepository } = setup()
    await expect(run(actor, target)).rejects.toBeInstanceOf(AuthorizationError)
    expect(membershipRepository.updateTier).not.toHaveBeenCalled()
  })

  it('refuses a tier for the owner, even for the platform admin', async () => {
    const { run } = setup()
    await expect(run(Role.ADMIN, Role.ADMIN, true)).rejects.toBeInstanceOf(ValidationError)
  })

  it('lets the one above leave the member without a tier ("Sem nível")', async () => {
    const { run, membershipRepository } = setup()
    await run(Role.ADMIN, Role.SELLER, false, null)
    expect(membershipRepository.updateTier).toHaveBeenCalledWith('target', 'org-01', null)
  })
})
