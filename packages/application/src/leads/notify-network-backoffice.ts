// Avisa o Administrativo do Master ('lead.backoffice_arrived') que um card
// chegou no funil ADM de uma Representação ligada a ele — é o que ele trabalha
// no kanban ADM da rede.
//
// A notificação fica na organização do Master (é onde ele está logado e onde
// o sininho dele olha) e leva a Representação e o lead no metadata, pra abrir
// o card certo. Representação independente (sem Master) não avisa ninguém.
// Se o Master estiver ligado a uma Diretoria, o ADM da Diretoria também é
// avisado (na organização da Diretoria).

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

  // O ADM do Master e, se o Master estiver ligado a uma Diretoria, o ADM dela.
  const master = await organizationRepository.findById(masterId)
  const networkIds = [masterId]
  if (master?.parentOrganizationId) networkIds.push(master.parentOrganizationId)

  for (const networkId of networkIds) {
    const members = await notifier.membershipRepository.findActiveByOrganizationId(networkId)
    const backoffice = members.filter((m) => m.status === 'ACTIVE' && m.role === Role.BACKOFFICE)
    for (const member of backoffice) {
      await notifier.notifications.notify({
        organizationId: networkId,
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
}
