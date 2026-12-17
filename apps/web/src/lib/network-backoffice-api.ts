// Kanban ADM da rede — o Administrativo do Master (network.backoffice).
//
// A lista de Representações vem do Master; funis, cards e a ficha de cada
// card vêm de cada Representação, com o X-Organization-Id dela — a API
// deixa o Administrativo do Master entrar nelas como Administrativo.

import type { MembershipSummary } from '../hooks/useOrganization'
import { apiClient } from './api-client'
import type { NetworkRepresentation } from './network-board'

export const NETWORK_BACKOFFICE_PERMISSION = 'network.backoffice'

export function canWorkNetworkBackoffice(
  membership: Pick<MembershipSummary, 'permissions'> | null | undefined,
): boolean {
  return membership?.permissions.includes(NETWORK_BACKOFFICE_PERMISSION) ?? false
}

export async function listNetworkRepresentations(
  masterOrganizationId: string,
): Promise<NetworkRepresentation[]> {
  const { representations } = await apiClient.get<{ representations: NetworkRepresentation[] }>(
    '/dashboard/master/backoffice/representations',
    { organizationId: masterOrganizationId },
  )
  return representations
}

/** Com que papel/permissões o usuário entra nesta organização. */
export async function getMembershipIn(organizationId: string): Promise<MembershipSummary> {
  const { currentMembership } = await apiClient.get<{ currentMembership: MembershipSummary }>(
    '/auth/context',
    { organizationId },
  )
  return currentMembership
}
