// Memberships sintéticas — acesso a uma organização sem vínculo real nela.
//
// Duas origens (nunca persistidas; calculadas a cada requisição):
//   - Super Admin da plataforma (users.isPlatformAdmin): qualquer organização.
//   - Membro de um MASTER: as Representações ligadas a ele
//     (parent_organization_id), como Dono — vê e opera tudo nelas (o ADM do
//     Master inclusive).
//   - Membro de uma Diretoria (INCORPORADORA): os Masters ligados a ela e as
//     Representações desses Masters, também como Dono.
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

/** Busca uma organização pelo id (repositório ou lista já carregada). */
export type FindOrganization = (
  id: string,
) => Promise<OrganizationRecord | null> | OrganizationRecord | null

function isActiveMemberOf(
  memberships: readonly UserMembership[],
  organizationId: string,
  type: OrganizationType,
): boolean {
  return memberships.some(
    (membership) =>
      membership.organizationType === type &&
      membership.status === 'ACTIVE' &&
      membership.organizationId === organizationId,
  )
}

/**
 * Com que papel o usuário entra nesta organização por estar acima dela na
 * hierarquia: Dono (o ADM inclusive — ele faz abaixo tudo que o Dono faz).
 *   - Representação ligada a um Master do qual ele é membro;
 *   - Representação de um Master ligado a uma Diretoria da qual ele é membro;
 *   - Master ligado a uma Diretoria da qual ele é membro.
 * null se nada disso vale.
 */
export async function networkRole(
  organization: OrganizationRecord,
  memberships: readonly UserMembership[],
  findOrganization: FindOrganization,
): Promise<Role | null> {
  const parentId = organization.parentOrganizationId
  if (!parentId) return null

  if (organization.type === OrganizationType.MASTER) {
    return isActiveMemberOf(memberships, parentId, OrganizationType.INCORPORADORA)
      ? Role.ADMIN
      : null
  }
  if (organization.type !== OrganizationType.REPRESENTACAO) return null

  if (isActiveMemberOf(memberships, parentId, OrganizationType.MASTER)) return Role.ADMIN
  const isDiretoriaMember = memberships.some(
    (membership) =>
      membership.organizationType === OrganizationType.INCORPORADORA &&
      membership.status === 'ACTIVE',
  )
  if (!isDiretoriaMember) return null
  const master = await findOrganization(parentId)
  if (master?.type !== OrganizationType.MASTER || !master.parentOrganizationId) return null
  return isActiveMemberOf(memberships, master.parentOrganizationId, OrganizationType.INCORPORADORA)
    ? Role.ADMIN
    : null
}
