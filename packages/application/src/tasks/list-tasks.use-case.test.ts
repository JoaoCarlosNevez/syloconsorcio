// Tests: ListTasksUseCase — resolução de escopo (DataScope.OWN restringe por
// assignedUserId) e paginação.

import { DataScope, OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { MembershipContext } from '../auth/auth-context'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { ITaskRepository, TaskListPage } from '../ports/task.repository'
import { ListTasksUseCase } from './list-tasks.use-case'

const ORG_ID = 'org-01'
const USER_ID = 'user-01'

const EMPTY_PAGE: TaskListPage = { items: [], total: 0, page: 1, pageSize: 25 }

function buildOrganizationRepository(): IOrganizationRepository {
  return {
    findChildOrganizationIds: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    list: vi.fn().mockResolvedValue([]),
    findById: vi.fn().mockResolvedValue(null),
    update: vi.fn(),
  }
}

function buildTaskRepository(overrides: Partial<ITaskRepository> = {}): ITaskRepository {
  return {
    list: vi.fn().mockResolvedValue(EMPTY_PAGE),
    findById: vi.fn().mockResolvedValue(null),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    ...overrides,
  }
}

describe('ListTasksUseCase', () => {
  it('restricts to the own tasks and sector queue for DataScope.OWN (Vendedor)', async () => {
    const membership: MembershipContext = {
      organizationId: ORG_ID,
      organizationType: OrganizationType.REPRESENTACAO,
      organizationName: 'Representação Teste',
      organizationIconUrl: null,
      organizationSecondaryColor: null,
      tier: 'bronze',
      sectors: ['vendas'],
      role: Role.SELLER,
      dataScope: DataScope.OWN,
      permissions: [],
    }
    const taskRepository = buildTaskRepository()
    const useCase = new ListTasksUseCase(taskRepository, buildOrganizationRepository())

    await useCase.execute({ userId: USER_ID, membership })

    expect(taskRepository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationIds: [ORG_ID],
        ownUserId: USER_ID,
        ownSectors: ['vendas'],
      }),
      1,
      25,
    )
  })

  it('does not restrict by assignedUserId for DataScope.REPRESENTATION (Supervisor)', async () => {
    const membership: MembershipContext = {
      organizationId: ORG_ID,
      organizationType: OrganizationType.REPRESENTACAO,
      organizationName: 'Representação Teste',
      organizationIconUrl: null,
      organizationSecondaryColor: null,
      tier: 'bronze',
      role: Role.MANAGER,
      dataScope: DataScope.REPRESENTATION,
      permissions: [],
    }
    const taskRepository = buildTaskRepository()
    const useCase = new ListTasksUseCase(taskRepository, buildOrganizationRepository())

    await useCase.execute({ userId: USER_ID, membership })

    const callArgs = (taskRepository.list as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(callArgs[0].assignedUserId).toBeUndefined()
  })

  it('restricts to the user own tasks with onlyMine even for DataScope.REPRESENTATION', async () => {
    const membership: MembershipContext = {
      organizationId: ORG_ID,
      organizationType: OrganizationType.REPRESENTACAO,
      organizationName: 'Representação Teste',
      organizationIconUrl: null,
      organizationSecondaryColor: null,
      tier: 'bronze',
      role: Role.MANAGER,
      dataScope: DataScope.REPRESENTATION,
      permissions: [],
    }
    const taskRepository = buildTaskRepository()
    const useCase = new ListTasksUseCase(taskRepository, buildOrganizationRepository())

    await useCase.execute({ userId: USER_ID, membership, onlyMine: true, status: 'abertas' })

    expect(taskRepository.list).toHaveBeenCalledWith(
      expect.objectContaining({ assignedUserId: USER_ID, status: 'abertas' }),
      1,
      25,
    )
  })

  it('clamps page and pageSize to sane bounds', async () => {
    const membership: MembershipContext = {
      organizationId: ORG_ID,
      organizationType: OrganizationType.REPRESENTACAO,
      organizationName: 'Representação Teste',
      organizationIconUrl: null,
      organizationSecondaryColor: null,
      tier: 'bronze',
      role: Role.MANAGER,
      dataScope: DataScope.REPRESENTATION,
      permissions: [],
    }
    const taskRepository = buildTaskRepository()
    const useCase = new ListTasksUseCase(taskRepository, buildOrganizationRepository())

    await useCase.execute({ userId: USER_ID, membership, page: 0, pageSize: 9999 })

    expect(taskRepository.list).toHaveBeenCalledWith(expect.anything(), 1, 100)
  })

  it('keeps the Diretoria and the Master to their own organization, not the network', async () => {
    for (const [organizationType, dataScope] of [
      [OrganizationType.MASTER, DataScope.MASTER],
      [OrganizationType.INCORPORADORA, DataScope.INCORPORADORA],
    ] as const) {
      const membership: MembershipContext = {
        organizationId: ORG_ID,
        organizationType,
        organizationName: 'Rede Teste',
        organizationIconUrl: null,
        organizationSecondaryColor: null,
        tier: 'bronze',
        role: Role.BACKOFFICE,
        dataScope,
        permissions: [],
      }
      const organizationRepository = buildOrganizationRepository()
      vi.mocked(organizationRepository.findChildOrganizationIds).mockResolvedValue(['rep-01'])
      const taskRepository = buildTaskRepository()
      const useCase = new ListTasksUseCase(taskRepository, organizationRepository)

      await useCase.execute({ userId: USER_ID, membership })

      expect(taskRepository.list).toHaveBeenCalledWith({ organizationIds: [ORG_ID] }, 1, 25)
    }
  })
})
