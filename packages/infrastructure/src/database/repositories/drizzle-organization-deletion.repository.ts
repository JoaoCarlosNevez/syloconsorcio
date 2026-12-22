// DrizzleOrganizationDeletionRepository — apaga uma organização inteira numa
// transação (ver IOrganizationDeletionRepository).
//
// Ordem: primeiro o que aponta pra organização sem cascade (histórico, avisos,
// chat, tarefas, leads, chaves, funis, vínculos), depois a organização. Leads
// levam junto, por cascade, fichas, cotas, documentos, propostas, comissões,
// comentários e o histórico de responsáveis. Os registros em users ficam.

import type { DeletedOrganizationData, IOrganizationDeletionRepository } from '@sylocrm/application'
import { and, eq, inArray, notInArray } from 'drizzle-orm'
import type { Database } from '../client'
import {
  activityLog,
  chatConversations,
  funnels,
  leadAdhesionDocuments,
  leads,
  notifications,
  organizationApiKeys,
  organizationMemberships,
  organizations,
  tasks,
  users,
} from '../schema'

export class DrizzleOrganizationDeletionRepository implements IOrganizationDeletionRepository {
  constructor(private readonly db: Database) {}

  async deleteWithData(organizationId: string): Promise<DeletedOrganizationData | null> {
    return this.db.transaction(async (tx) => {
      const [organization] = await tx
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
      if (!organization) return null

      const members = await tx
        .select({ userId: organizationMemberships.userId })
        .from(organizationMemberships)
        .where(eq(organizationMemberships.organizationId, organizationId))
      const documents = await tx
        .select({ path: leadAdhesionDocuments.storagePath })
        .from(leadAdhesionDocuments)
        .where(eq(leadAdhesionDocuments.organizationId, organizationId))

      await tx.delete(activityLog).where(eq(activityLog.organizationId, organizationId))
      await tx.delete(notifications).where(eq(notifications.organizationId, organizationId))
      await tx.delete(chatConversations).where(eq(chatConversations.organizationId, organizationId))
      await tx.delete(tasks).where(eq(tasks.organizationId, organizationId))
      await tx.delete(leads).where(eq(leads.organizationId, organizationId))
      await tx
        .delete(organizationApiKeys)
        .where(eq(organizationApiKeys.organizationId, organizationId))
      await tx.delete(funnels).where(eq(funnels.organizationId, organizationId))
      await tx
        .delete(organizationMemberships)
        .where(eq(organizationMemberships.organizationId, organizationId))
      // Representações de um Master (ou Masters de uma Diretoria) ficam, soltas.
      await tx
        .update(organizations)
        .set({ parentOrganizationId: null })
        .where(eq(organizations.parentOrganizationId, organizationId))
      await tx.delete(organizations).where(eq(organizations.id, organizationId))

      // Quem ficou sem nenhuma organização (Super Admin não depende de uma).
      const memberIds = [...new Set(members.map((member) => member.userId))]
      let orphanUserIds: string[] = []
      if (memberIds.length > 0) {
        const stillMembers = tx
          .select({ userId: organizationMemberships.userId })
          .from(organizationMemberships)
        const orphans = await tx
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              inArray(users.id, memberIds),
              eq(users.isPlatformAdmin, false),
              notInArray(users.id, stillMembers),
            ),
          )
        orphanUserIds = orphans.map((orphan) => orphan.id)
      }

      return { orphanUserIds, documentPaths: documents.map((document) => document.path) }
    })
  }
}
