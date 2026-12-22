// Tests: o que cada papel pode fazer — foco no Administrativo (BACKOFFICE).

import { DataScope, OrganizationType, Permission, Role, canGrantRole } from '@sylocrm/domain'
import { describe, expect, it } from 'vitest'
import { calculateDataScope } from './data-scope'
import { getPermissionsForMembership, getPermissionsForRole } from './permissions'

describe('Administrativo (BACKOFFICE)', () => {
  const permissions = getPermissionsForRole(Role.BACKOFFICE)

  it('works the leads of the whole representação: create, edit, distribute, tasks for the team', () => {
    expect(permissions).toEqual(
      expect.arrayContaining([
        Permission.LEAD_READ,
        Permission.LEAD_CREATE,
        Permission.LEAD_UPDATE,
        Permission.LEAD_ASSIGN,
        Permission.TASK_ASSIGN,
      ]),
    )
    expect(calculateDataScope(OrganizationType.REPRESENTACAO, Role.BACKOFFICE)).toBe(
      DataScope.REPRESENTATION,
    )
  })

  it('does not manage team, settings, integrations, queue, activity, nor reopen/delete leads', () => {
    for (const permission of [
      Permission.USER_INVITE,
      Permission.USER_REMOVE,
      Permission.TEAM_GOAL_UPDATE,
      Permission.TEAM_TIER_UPDATE,
      Permission.TEAM_ROLE_UPDATE,
      Permission.ORGANIZATION_UPDATE,
      Permission.INTEGRATION_MANAGE,
      Permission.LEAD_QUEUE_MANAGE,
      Permission.ACTIVITY_READ,
      Permission.LEAD_DELETE,
      Permission.LEAD_MANAGE_LOST,
    ]) {
      expect(permissions).not.toContain(permission)
    }
  })

  it('is created only by the owner, and neither it nor the supervisor manages the other', () => {
    expect(canGrantRole(Role.ADMIN, Role.BACKOFFICE)).toBe(true)
    expect(canGrantRole(Role.MANAGER, Role.BACKOFFICE)).toBe(false)
    expect(canGrantRole(Role.BACKOFFICE, Role.MANAGER)).toBe(false)
    expect(canGrantRole(Role.BACKOFFICE, Role.SELLER)).toBe(true)
  })
})

describe('Master', () => {
  it('the Master owner also manages the Master team (invite, deactivate, reactivate)', () => {
    expect(getPermissionsForMembership(OrganizationType.MASTER, Role.ADMIN)).toEqual([
      Permission.REPORTS_READ,
      Permission.NETWORK_READ,
      Permission.TASK_READ,
      Permission.TASK_CREATE,
      Permission.TASK_UPDATE,
      Permission.TASK_DELETE,
      Permission.USER_INVITE,
      Permission.USER_REMOVE,
      Permission.TASK_ASSIGN,
    ])
  })

  it('only monitors the network: reads its reports, plus own tasks and chat', () => {
    for (const role of [Role.MANAGER, Role.SELLER]) {
      expect(getPermissionsForMembership(OrganizationType.MASTER, role)).toEqual([
        Permission.REPORTS_READ,
        Permission.NETWORK_READ,
        Permission.TASK_READ,
        Permission.TASK_CREATE,
        Permission.TASK_UPDATE,
        Permission.TASK_DELETE,
      ])
    }
  })

  it('the Master backoffice sees the network reports and works the network board', () => {
    expect(getPermissionsForMembership(OrganizationType.MASTER, Role.BACKOFFICE)).toEqual([
      Permission.REPORTS_READ,
      Permission.NETWORK_READ,
      Permission.TASK_READ,
      Permission.TASK_CREATE,
      Permission.TASK_UPDATE,
      Permission.TASK_DELETE,
      Permission.NETWORK_BACKOFFICE,
      Permission.TASK_ASSIGN,
    ])
  })

  it('network ADM board is exclusive to Master organizations', () => {
    for (const role of [Role.ADMIN, Role.MANAGER, Role.BACKOFFICE, Role.SELLER]) {
      expect(getPermissionsForMembership(OrganizationType.REPRESENTACAO, role)).not.toContain(
        Permission.NETWORK_BACKOFFICE,
      )
    }
  })

  it('network view is exclusive to Master organizations — not even the owner of a representação has it', () => {
    expect(getPermissionsForMembership(OrganizationType.REPRESENTACAO, Role.ADMIN)).not.toContain(
      Permission.NETWORK_READ,
    )
  })
})

describe('Diretoria owner', () => {
  it('the Diretoria owner also works the network funnels', () => {
    expect(getPermissionsForMembership(OrganizationType.INCORPORADORA, Role.ADMIN)).toEqual([
      Permission.REPORTS_READ,
      Permission.NETWORK_READ,
      Permission.TASK_READ,
      Permission.TASK_CREATE,
      Permission.TASK_UPDATE,
      Permission.TASK_DELETE,
      Permission.USER_INVITE,
      Permission.USER_REMOVE,
      Permission.TASK_ASSIGN,
      Permission.NETWORK_BACKOFFICE,
    ])
  })

  it('the Master owner still does not work the network funnels', () => {
    expect(getPermissionsForMembership(OrganizationType.MASTER, Role.ADMIN)).not.toContain(
      Permission.NETWORK_BACKOFFICE,
    )
  })

  it('whoever only follows the Diretoria network reads it, plus own tasks and chat', () => {
    for (const role of [Role.MANAGER, Role.SELLER]) {
      expect(getPermissionsForMembership(OrganizationType.INCORPORADORA, role)).toEqual([
        Permission.REPORTS_READ,
        Permission.NETWORK_READ,
        Permission.TASK_READ,
        Permission.TASK_CREATE,
        Permission.TASK_UPDATE,
        Permission.TASK_DELETE,
      ])
    }
  })
})

describe('Comissões (commission.manage)', () => {
  it('owner and supervisor manage commissions; seller and backoffice do not', () => {
    expect(getPermissionsForRole(Role.ADMIN)).toContain(Permission.COMMISSION_MANAGE)
    expect(getPermissionsForRole(Role.MANAGER)).toContain(Permission.COMMISSION_MANAGE)
    expect(getPermissionsForRole(Role.SELLER)).not.toContain(Permission.COMMISSION_MANAGE)
    expect(getPermissionsForRole(Role.BACKOFFICE)).not.toContain(Permission.COMMISSION_MANAGE)
  })
})

describe('Rede: Tarefas', () => {
  it('everyone in the Diretoria and the Master works tasks; owner and ADM also assign', () => {
    for (const type of [OrganizationType.MASTER, OrganizationType.INCORPORADORA]) {
      for (const role of [Role.ADMIN, Role.MANAGER, Role.BACKOFFICE, Role.SELLER]) {
        const permissions = getPermissionsForMembership(type, role)
        expect(permissions).toContain(Permission.TASK_READ)
        expect(permissions).toContain(Permission.TASK_CREATE)
        expect(permissions.includes(Permission.TASK_ASSIGN)).toBe(
          role === Role.ADMIN || role === Role.BACKOFFICE,
        )
        expect(permissions).not.toContain(Permission.LEAD_READ)
      }
    }
  })
})

describe('Diretoria', () => {
  it('works like the Master, one level up (the owner also works the network funnels)', () => {
    for (const role of [Role.MANAGER, Role.BACKOFFICE, Role.SELLER]) {
      expect(getPermissionsForMembership(OrganizationType.INCORPORADORA, role)).toEqual(
        getPermissionsForMembership(OrganizationType.MASTER, role),
      )
    }
  })
})
