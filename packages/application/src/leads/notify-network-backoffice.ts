// Avisa o Administrativo do Master ('lead.backoffice_arrived') que um card
// chegou no funil ADM de uma Representação ligada a ele — é o que ele trabalha
// no kanban ADM da rede.
//
// A notificação fica na organização do Master (é onde ele está logado e onde
// o sininho dele olha) e leva a Representação e o lead no metadata, pra abrir
// o card certo. Representação independente (sem Master) não avisa ninguém.

import { Role } from '@sylocrm/domain'
import type { LeadRecord } from '../ports/lead.repository'
import type { IMembershipRepository } from '../ports/membership.repository'
import type { INotificationRepository } from '../ports/notification.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'

export interface NetworkBackofficeNotifier {
  membershipRepository: IMembershipRepository
  notifications: INotificationRepository
}

export async function notifyNetworkBackoffice(
  card: LeadRecord,
  organizationRepository: IOrganizationRepository,
  notifier: NetworkBackofficeNotifier,
): Promise<void> {
  const representation = await organizationRepository.findById(card.organizationId)
  const masterId = representation?.parentOrganizationId
  if (!representation || !masterId) return

  const members = await notifier.membershipRepository.findActiveByOrganizationId(masterId)
  const backoffice = members.filter((m) => m.status === 'ACTIVE' && m.role === Role.BACKOFFICE)
  for (const member of backoffice) {
    await notifier.notifications.notify({
      organizationId: masterId,
      userId: member.userId,
      actorUserId: null,
      type: 'lead.backoffice_arrived',
      taskId: null,
      title: card.name,
      metadata: {
        leadId: card.id,
        funnelId: card.funnelId,
        representationId: representation.id,
        representationName: representation.name,
      },
    })
  }
}
