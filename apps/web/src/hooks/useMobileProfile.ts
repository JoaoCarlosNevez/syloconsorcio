// useMobileProfile — perfil do app do celular na organização ativa (ver
// lib/mobile-profile.ts).

import { canAssignLeads, mobileProfile } from '../lib/mobile-profile'
import { useActiveOrganization } from './useOrganization'

export function useMobileProfile() {
  const { membership, memberships, isLoading } = useActiveOrganization()
  return {
    profile: mobileProfile(membership),
    canAssign: canAssignLeads(membership),
    /** Membership num Master — pra oferecer "voltar pra rede" de dentro de
     * uma Representação. */
    // A Diretoria primeiro: de dentro de um Master dela, "voltar" sobe pra ela.
    masterMembership:
      memberships.find((m) => m.organizationType === 'INCORPORADORA') ??
      memberships.find((m) => m.organizationType === 'MASTER') ??
      null,
    isLoading,
  }
}
