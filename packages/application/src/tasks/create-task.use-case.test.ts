// Tests: CreateTaskUseCase

import { DataScope, OrganizationType, Role, ValidationError } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { INotificationRepository } from '../ports/notification.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { ITaskRepository, TaskRecord } from '../ports/task.repository'
import { CreateTaskUseCase } from './create-task.use-case'

const ORG_ID = 'org-01'
const USER_ID = 'user-01'

const MEMBERSHIP: MembershipContext = {
  organizationId: ORG_ID,
  organizationType: OrganizationType.REPRESENTACAO,
  organizationName: 'Representação Teste',
  organizationIconUrl: null,
  organizationSecondaryColor: null,
  tier: 'bronze',
  role: Role.SELLER,
  dataScope: DataScope.OWN,
  permissions: [],
}

const SAMPLE_LEAD: LeadRecord = {
  id: 'lead-01',
  organizationId: ORG_ID,
  name: 'Fulano',
  phone: '(11) 90000-0000',
  email: null,
  segment: 'Imobiliário',
  valueCents: 100_000_00,
  quotaCount: 1,
  source: 'SITE',
  funnelId: 'funnel-01',
  stageId: 'stage-01',
  assignedUserId: USER_ID,
  stageChangedAt: new Date('2026-01-01T00:00:00Z'),
  lostAt: null,
  lostReason: null,
  wonByUserId: null,
  wonValueCents: null,
  firstContactAt: null,
  wonAt: null,
  tags: [],
  notes: null,
  profession: null,
  incomeCents: null,
  maritalStatus: null,
  cpf: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
}

function buildOrganizationRepository(): IOrganizationRepository {
  return {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    list: vi.fn().mockResolvedValue([]),
    findById: vi.fn().mockResolvedValue(null),
    update: vi.fn(),
  }
}

function buildLeadRepository(overrides: Partial<ILeadRepository> = {}): ILeadRepository {
  return {
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(SAMPLE_LEAD),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    recordAssignmentChange: vi.fn(),
    listAssignmentHistory: vi.fn(),
    listComments: vi.fn(),
    createComment: vi.fn(),
    markFirstContact: vi.fn(),
    sumWonValueCentsInDefaultFunnel: vi.fn().mockResolvedValue(0),
    findByPhone: vi.fn().mockResolvedValue(null),
    ...overrides,
  }
}

function buildTaskRepository(overrides: Partial<ITaskRepository> = {}): ITaskRepository {
  return {
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(null),
    create: vi.fn(
      (input): Promise<TaskRecord> =>
        Promise.resolve({
          id: 'task-01',
          status: 'pendente',
          createdAt: new Date('2026-01-05T00:00:00Z'),
          updatedAt: new Date('2026-01-05T00:00:00Z'),
          leadId: null,
          notes: null,
          ...input,
        }),
    ),
    update: vi.fn(),
    delete: vi.fn(),
    ...overrides,
  }
}

const DUE_AT = new Date('2026-02-01T12:00:00Z')

function buildNotificationRepository(): INotificationRepository {
  return {
    notify: vi.fn(),
    syncTaskReminders: vi.fn(),
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  }
}

describe('CreateTaskUseCase', () => {
  it('creates pending tasks by default', async () => {
    const taskRepository = buildTaskRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      buildLeadRepository(),
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      type: 'Ligação',
      title: 'Ligar pro cliente',
      dueAt: DUE_AT,
    })

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pendente' }),
    )
  })

  it('registers something already done as a completed task', async () => {
    const taskRepository = buildTaskRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      buildLeadRepository(),
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      type: 'Visita',
      title: 'Visita do cliente',
      dueAt: DUE_AT,
      status: 'concluida',
    })

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'Visita', status: 'concluida', dueAt: DUE_AT }),
    )
  })

  it('defaults assignedUserId to the creator when not provided', async () => {
    const taskRepository = buildTaskRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      buildLeadRepository(),
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      type: 'Tarefa',
      title: 'Ligar pro cliente',
      dueAt: DUE_AT,
    })

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        assignedUserId: USER_ID,
        createdByUserId: USER_ID,
        leadId: null,
      }),
    )
  })

  it('validates the lead exists within scope when leadId is provided', async () => {
    const leadRepository = buildLeadRepository({ findById: vi.fn().mockResolvedValue(null) })
    const taskRepository = buildTaskRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      leadRepository,
      buildOrganizationRepository(),
    )

    await expect(
      useCase.execute({
        userId: USER_ID,
        membership: MEMBERSHIP,
        leadId: 'lead-outside-scope',
        type: 'Tarefa',
        title: 'Ligar pro cliente',
        dueAt: DUE_AT,
      }),
    ).rejects.toThrow(ValidationError)
    expect(taskRepository.create).not.toHaveBeenCalled()
  })

  it('creates the task linked to the lead when it exists within scope', async () => {
    const taskRepository = buildTaskRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      buildLeadRepository(),
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      leadId: 'lead-01',
      type: 'Follow-up',
      title: 'Follow-up da proposta',
      dueAt: DUE_AT,
    })

    expect(taskRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ leadId: 'lead-01', type: 'Follow-up' }),
    )
  })

  it('records the first contact when a lead task is registered as done', async () => {
    const taskRepository = buildTaskRepository()
    vi.mocked(taskRepository.create).mockImplementation(async (input) => ({
      ...input,
      id: 'task-01',
      completedAt: new Date('2026-02-02T10:00:00Z'),
      createdAt: new Date('2026-02-02T10:00:00Z'),
      updatedAt: new Date('2026-02-02T10:00:00Z'),
    }))
    const leadRepository = buildLeadRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      leadRepository,
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      leadId: 'lead-01',
      type: 'Ligação',
      title: 'Ligação feita',
      dueAt: DUE_AT,
      status: 'concluida',
    })

    expect(leadRepository.markFirstContact).toHaveBeenCalledWith(
      'lead-01',
      new Date('2026-02-02T10:00:00Z'),
    )
  })

  it('does not record a contact for a pending lead task', async () => {
    const leadRepository = buildLeadRepository()
    const useCase = new CreateTaskUseCase(
      buildTaskRepository(),
      leadRepository,
      buildOrganizationRepository(),
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      leadId: 'lead-01',
      type: 'Ligação',
      title: 'Ligar',
      dueAt: DUE_AT,
    })

    expect(leadRepository.markFirstContact).not.toHaveBeenCalled()
  })

  it('notifies the assignee when the task is created for someone else', async () => {
    const notifications = buildNotificationRepository()
    const useCase = new CreateTaskUseCase(
      buildTaskRepository(),
      buildLeadRepository(),
      buildOrganizationRepository(),
      undefined,
      notifications,
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      assignedUserId: 'user-02',
      type: 'Ligação',
      title: 'Ligar pro cliente',
      dueAt: DUE_AT,
    })

    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        userId: 'user-02',
        actorUserId: USER_ID,
        type: 'task.assigned',
        taskId: 'task-01',
        title: 'Ligar pro cliente',
      }),
    )
  })

  it('does not notify when the creator assigns the task to themselves', async () => {
    const notifications = buildNotificationRepository()
    const useCase = new CreateTaskUseCase(
      buildTaskRepository(),
      buildLeadRepository(),
      buildOrganizationRepository(),
      undefined,
      notifications,
    )

    await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      type: 'Tarefa',
      title: 'Organizar agenda',
      dueAt: DUE_AT,
    })

    expect(notifications.notify).not.toHaveBeenCalled()
  })
})

describe('CreateTaskUseCase — fila de setor e sem prazo', () => {
  const sectorMembers = {
    findActiveUserIdsBySector: vi.fn().mockResolvedValue([USER_ID, 'adm-1', 'adm-2']),
  }

  it('sends the task to the sector queue and notifies every member but the creator', async () => {
    const taskRepository = buildTaskRepository()
    const notifications = buildNotificationRepository()
    const useCase = new CreateTaskUseCase(
      taskRepository,
      buildLeadRepository(),
      buildOrganizationRepository(),
      undefined,
      notifications,
      sectorMembers,
    )

    const task = await useCase.execute({
      userId: USER_ID,
      membership: MEMBERSHIP,
      assignedSector: 'adm',
      type: 'Pendência',
      title: 'Conferir RG',
      dueAt: null,
    })

    expect(task.assignedUserId).toBeNull()
    expect(task.assignedSector).toBe('adm')
    expect(task.dueAt).toBeNull()
    expect(sectorMembers.findActiveUserIdsBySector).toHaveBeenCalledWith(ORG_ID, 'adm')
    const recipients = vi.mocked(notifications.notify).mock.calls.map(([n]) => n.userId)
    expect(recipients).toEqual(['adm-1', 'adm-2'])
    expect(vi.mocked(notifications.notify).mock.calls[0]?.[0].metadata).toMatchObject({
      sector: 'adm',
      dueAt: null,
    })
  })

  it('rejects a task sent to a person and a sector at the same time', async () => {
    const useCase = new CreateTaskUseCase(
      buildTaskRepository(),
      buildLeadRepository(),
      buildOrganizationRepository(),
    )

    await expect(
      useCase.execute({
        userId: USER_ID,
        membership: MEMBERSHIP,
        assignedUserId: 'adm-1',
        assignedSector: 'adm',
        type: 'Pendência',
        title: 'Conferir RG',
        dueAt: null,
      }),
    ).rejects.toThrow(ValidationError)
  })
})
