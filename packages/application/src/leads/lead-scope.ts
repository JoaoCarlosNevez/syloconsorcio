// resolveLeadScope — traduz o Membership ativo (ADR-05) em filtros concretos
// de organização/responsável para as queries de leads.
//
// Hierarquia (AGENTS.md §8):
//   OWN            → só os leads do próprio usuário, na organização ativa
//   REPRESENTATION → todos os leads da organização ativa — exceto Supervisor
//                    com time: só os do time, os dele e os sem responsável
//   MASTER         → a organização ativa + todas as suas Representações
//   INCORPORADORA  → a organização ativa + todos os Masters + todas as Representações deles
//
// O Administrativo (Role.BACKOFFICE) só enxerga leads do ADM e do Pós-venda —
// nada do Comercial nem dos funis de vendas extras.
//
// A hierarquia tem no máximo 3 níveis (AGENTS.md §6), então a resolução é feita
// com duas buscas diretas — não é necessária uma CTE recursiva genérica.

import { DataScope, Role } from '@sylocrm/domain'
import type { MembershipContext } from '../auth/auth-context'
import type { FunnelKind } from '../ports/funnel.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'

export interface LeadScope {
  organizationIds: string[]
  assignedUserId?: string
  /** Supervisor com time: só leads/tarefas atribuídos a estes usuários (o
   * time + o próprio supervisor) ou sem responsável (a distribuir). */
  teamUserIds?: string[]
  /** Só leads de funis destes tipos (Administrativo: ADM e Pós-venda). */
  funnelKinds?: FunnelKind[]
}

/** Funis que o papel enxerga (ausente = todos). */
export function funnelKindsForRole(role: Role): FunnelKind[] | undefined {
  return role === Role.BACKOFFICE ? ['BACKOFFICE', 'POST_SALE'] : undefined
}

export async function resolveLeadScope(
  membership: MembershipContext,
  userId: string,
  organizationRepository: IOrganizationRepository,
): Promise<LeadScope> {
  const scope = await resolveOrganizationScope(membership, userId, organizationRepository)
  const funnelKinds = funnelKindsForRole(membership.role)
  return funnelKinds ? { ...scope, funnelKinds } : scope
}

async function resolveOrganizationScope(
  membership: MembershipContext,
  userId: string,
  organizationRepository: IOrganizationRepository,
): Promise<LeadScope> {
  switch (membership.dataScope) {
    case DataScope.OWN:
      return { organizationIds: [membership.organizationId], assignedUserId: userId }

    case DataScope.REPRESENTATION:
      // Supervisor com time vê só o time; sem time (ainda não configurado),
      // continua vendo a representação inteira.
      if (membership.teamUserIds && membership.teamUserIds.length > 0) {
        return {
          organizationIds: [membership.organizationId],
          teamUserIds: [...membership.teamUserIds, userId],
        }
      }
      return { organizationIds: [membership.organizationId] }

    case DataScope.MASTER: {
      const representations = await organizationRepository.findChildOrganizationIds(
        membership.organizationId,
      )
      return { organizationIds: [membership.organizationId, ...representations] }
    }

    case DataScope.INCORPORADORA: {
      const masters = await organizationRepository.findChildOrganizationIds(
        membership.organizationId,
      )
      const nestedRepresentations = await Promise.all(
        masters.map((masterId) => organizationRepository.findChildOrganizationIds(masterId)),
      )
      return {
        organizationIds: [membership.organizationId, ...masters, ...nestedRepresentations.flat()],
      }
    }
  }
}
