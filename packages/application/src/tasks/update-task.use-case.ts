// UpdateTaskUseCase — atualiza campos e/ou status de uma tarefa dentro do
// escopo do usuário (mesmo DataScope de leads).
//
// Notifica o novo responsável quando a tarefa é reatribuída a outra pessoa, e
// quem criou a tarefa quando outra pessoa a conclui.
//
// Concluir uma tarefa do lead conta como contato: grava o primeiro contato do
// lead se ainda não há (ILeadRepository.markFirstContact só grava se null).

import type { MembershipContext } from '../auth/auth-context'
import { type IActivityLogRepository, NO_OP_ACTIVITY_LOG } from '../ports/activity-log.repository'
import type { ILeadRepository } from '../ports/lead.repository'
import { type INotificationRepository, NO_OP_NOTIFICATIONS } from '../ports/notification.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { ITaskRepository, TaskRecord, UpdateTaskInput } from '../ports/task.repository'
import type { UseCase } from '../ports/use-case'
import { resolveTaskScope } from './task-scope'

export interface UpdateTaskUseCaseInput {
  id: string
  userId: string
  membership: MembershipContext
  changes: UpdateTaskInput
}

export class UpdateTaskUseCase implements UseCase<UpdateTaskUseCaseInput, TaskRecord | null> {
  constructor(
    private readonly taskRepository: ITaskRepository,
    private readonly organizationRepository: IOrganizationRepository,
    private readonly activityLog: IActivityLogRepository = NO_OP_ACTIVITY_LOG,
    private readonly notifications: INotificationRepository = NO_OP_NOTIFICATIONS,
    /** Pra gravar o primeiro contato do lead ao concluir a tarefa. */
    private readonly leadContacts: Pick<ILeadRepository, 'markFirstContact'> | null = null,
  ) {}

  async execute(input: UpdateTaskUseCaseInput): Promise<TaskRecord | null> {
    const scope = await resolveTaskScope(
      input.membership,
      input.userId,
      this.organizationRepository,
    )
    const before = await this.taskRepository.findById(input.id, scope)
    const updated = await this.taskRepository.update(input.id, scope, input.changes)
    if (!updated || !before) return updated

    const base = {
      organizationId: updated.organizationId,
      actorUserId: input.userId,
      entityType: 'task' as const,
      entityId: updated.id,
      entityLabel: updated.title,
    }
    if (before.status !== 'concluida' && updated.status === 'concluida') {
      if (updated.leadId && this.leadContacts) {
        await this.leadContacts.markFirstContact(
          updated.leadId,
          updated.completedAt ?? updated.updatedAt,
        )
      }
      await this.activityLog.record({
        ...base,
        action: 'task.completed',
        metadata: { type: updated.type },
      })
    } else if (before.status === 'concluida' && updated.status !== 'concluida') {
      await this.activityLog.record({
        ...base,
        action: 'task.reopened',
        metadata: { type: updated.type },
      })
    }

    const changedFields = (Object.keys(input.changes) as (keyof typeof input.changes)[]).filter(
      (field) =>
        field !== 'status' &&
        input.changes[field] !== undefined &&
        JSON.stringify(before[field]) !== JSON.stringify(updated[field]),
    )
    if (changedFields.length > 0) {
      await this.activityLog.record({
        ...base,
        action: 'task.updated',
        metadata: { type: updated.type, fields: changedFields },
      })
    }

    const notificationBase = {
      organizationId: updated.organizationId,
      actorUserId: input.userId,
      taskId: updated.id,
      title: updated.title,
    }
    if (
      updated.assignedUserId &&
      before.assignedUserId !== updated.assignedUserId &&
      updated.assignedUserId !== input.userId
    ) {
      await this.notifications.notify({
        ...notificationBase,
        userId: updated.assignedUserId,
        type: 'task.assigned',
        metadata: { taskType: updated.type, dueAt: updated.dueAt?.toISOString() ?? null },
      })
    }
    if (
      before.status !== 'concluida' &&
      updated.status === 'concluida' &&
      updated.createdByUserId !== input.userId
    ) {
      await this.notifications.notify({
        ...notificationBase,
        userId: updated.createdByUserId,
        type: 'task.completed',
        metadata: { taskType: updated.type },
      })
    }

    return updated
  }
}
