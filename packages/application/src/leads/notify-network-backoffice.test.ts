import { Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { LeadRecord } from '../ports/lead.repository'
import type { IMembershipRepository } from '../ports/membership.repository'
import type { INotificationRepository } from '../ports/notification.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import { notifyNetworkBackoffice } from './notify-network-backoffice'

const CARD = {
  id: 'lead-1',
  organizationId: 'rep-1',
  funnelId: 'funnel-adm',
  name: 'Maria — Cota 1/2',
} as LeadRecord

function setup(parentOrganizationId: string | null, diretoriaId: string | null = null) {
  const organizations: Record<string, unknown> = {
    'rep-1': { id: 'rep-1', name: 'Filial Recife', parentOrganizationId },
    'master-1': { id: 'master-1', name: 'Master', parentOrganizationId: diretoriaId },
  }
  const organizationRepository = {
    findById: vi.fn(async (id: string) => organizations[id] ?? null),
  } as unknown as IOrganizationRepository
  const membershipRepository = {
    findActiveByOrganizationId: vi.fn().mockResolvedValue([
      { userId: 'adm-1', role: Role.BACKOFFICE, status: 'ACTIVE' },
      { userId: 'adm-off', role: Role.BACKOFFICE, status: 'SUSPENDED' },
      { userId: 'owner', role: Role.ADMIN, status: 'ACTIVE' },
    ]),
  } as unknown as IMembershipRepository
  const notifications = { notify: vi.fn() } as unknown as INotificationRepository
  return { organizationRepository, membershipRepository, notifications }
}

describe('notifyNetworkBackoffice', () => {
  it('notifies the active backoffice of the Master, in the Master organization', async () => {
    const { organizationRepository, membershipRepository, notifications } = setup('master-1')

    await notifyNetworkBackoffice(CARD, organizationRepository, {
      membershipRepository,
      notifications,
    })

    expect(membershipRepository.findActiveByOrganizationId).toHaveBeenCalledWith('master-1')
    expect(notifications.notify).toHaveBeenCalledTimes(1)
    expect(notifications.notify).toHaveBeenCalledWith({
      organizationId: 'master-1',
      userId: 'adm-1',
      actorUserId: null,
      type: 'lead.backoffice_arrived',
      taskId: null,
      title: 'Maria — Cota 1/2',
      metadata: {
        leadId: 'lead-1',
        funnelId: 'funnel-adm',
        representationId: 'rep-1',
        representationName: 'Filial Recife',
      },
    })
  })

  it('also notifies the backoffice of the Diretoria above the Master', async () => {
    const { organizationRepository, membershipRepository, notifications } = setup(
      'master-1',
      'dir-1',
    )

    await notifyNetworkBackoffice(CARD, organizationRepository, {
      membershipRepository,
      notifications,
    })

    expect(membershipRepository.findActiveByOrganizationId).toHaveBeenCalledWith('dir-1')
    expect(notifications.notify).toHaveBeenCalledTimes(2)
    expect(notifications.notify).toHaveBeenLastCalledWith(
      expect.objectContaining({ organizationId: 'dir-1', userId: 'adm-1' }),
    )
  })

  it('does nothing for an independent representação', async () => {
    const { organizationRepository, membershipRepository, notifications } = setup(null)

    await notifyNetworkBackoffice(CARD, organizationRepository, {
      membershipRepository,
      notifications,
    })

    expect(membershipRepository.findActiveByOrganizationId).not.toHaveBeenCalled()
    expect(notifications.notify).not.toHaveBeenCalled()
  })
})
