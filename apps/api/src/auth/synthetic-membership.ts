// Memberships sintéticas — acesso a uma organização sem vínculo real nela.
//
// Duas origens (nunca persistidas; calculadas a cada requisição):
//   - Super Admin da plataforma (users.isPlatformAdmin): qualquer organização.
//   - Membro de um MASTER: as Representações ligadas a ele
//     (parent_organization_id), como Dono — vê e opera tudo nelas. O
//     Administrativo do Master entra como Administrativo (só ADM e Pós-venda,
//     nada de comissões, equipe ou configurações) — é por aí que ele trabalha
//     os cards do kanban ADM da rede.
//
// Quando há membership real na organização, o Role real prevalece — a
// sintética é só o fallback pra quando não há vínculo algum.

import type { OrganizationRecord, UserMembership } from '@sylocrm/application'
import { DEFAULT_MEMBER_TIER, OrganizationType, Role } from '@sylocrm/domain'

/** Membership sintética na organização informada — Dono, salvo outro papel. */
export function synthesizeMembership(
  organization: OrganizationRecord,
  role: Role = Role.ADMIN,
): UserMembership {
  return {
    organizationId: organization.id,
    organizationType: organization.type,
    organizationName: organization.name,
    organizationIconUrl: organization.isWhiteLabel
      ? (organization.branding?.iconUrl ?? null)
      : null,
    organizationSecondaryColor: organization.isWhiteLabel
      ? (organization.branding?.secondaryColor ?? null)
      : null,
    organizationBasePlan: organization.isBasePlan,
    role,
    status: 'ACTIVE',
    tier: DEFAULT_MEMBER_TIER,
    sectors: [],
  }
}

/** Membership ADMIN (Dono) sintética — Super Admin e membros do Master. */
export function synthesizeOwnerMembership(organization: OrganizationRecord): UserMembership {
  return synthesizeMembership(organization, Role.ADMIN)
}

/**
 * Com que papel o usuário entra nesta organização por ser membro do Master
 * dela: Administrativo se ele é o Administrativo do Master, Dono nos demais
 * casos; null se ela não é uma Representação ligada a um Master dele.
 */
export function masterNetworkRole(
  organization: OrganizationRecord,
  memberships: readonly UserMembership[],
): Role | null {
  if (organization.type !== OrganizationType.REPRESENTACAO) return null
  if (!organization.parentOrganizationId) return null
  const master = memberships.find(
    (membership) =>
      membership.organizationType === OrganizationType.MASTER &&
      membership.status === 'ACTIVE' &&
      membership.organizationId === organization.parentOrganizationId,
  )
  if (!master) return null
  return master.role === Role.BACKOFFICE ? Role.BACKOFFICE : Role.ADMIN
}

/** A organização é uma Representação ligada a um Master do qual o usuário é membro? */
export function isInMasterNetwork(
  organization: OrganizationRecord,
  memberships: readonly UserMembership[],
): boolean {
  return masterNetworkRole(organization, memberships) !== null
}
