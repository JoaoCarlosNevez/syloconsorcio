// Tests: networkRole — quem entra como Dono numa organização abaixo dele.

import type { OrganizationRecord, UserMembership } from '@sylocrm/application'
import { OrganizationType, Role } from '@sylocrm/domain'
import { describe, expect, it } from 'vitest'
import { networkRole } from './synthetic-membership'

function org(id: string, type: OrganizationType, parentOrganizationId: string | null) {
  return { id, name: id, type, parentOrganizationId } as OrganizationRecord
}

const DIRETORIA = org('dir', OrganizationType.INCORPORADORA, null)
const MASTER = org('master', OrganizationType.MASTER, 'dir')
const REP = org('rep', OrganizationType.REPRESENTACAO, 'master')
const OTHER_REP = org('other-rep', OrganizationType.REPRESENTACAO, 'other-master')
const ORGS = new Map([DIRETORIA, MASTER, REP, OTHER_REP].map((o) => [o.id, o]))
const find = (id: string) => ORGS.get(id) ?? null

function memberOf(organizationId: string, organizationType: OrganizationType, status = 'ACTIVE') {
  return [{ organizationId, organizationType, status, role: Role.BACKOFFICE }] as UserMembership[]
}

describe('networkRole', () => {
  it('a Master member enters the linked Representações as owner', async () => {
    expect(await networkRole(REP, memberOf('master', OrganizationType.MASTER), find)).toBe(
      Role.ADMIN,
    )
  })

  it('a Diretoria member enters its Masters and their Representações as owner', async () => {
    const memberships = memberOf('dir', OrganizationType.INCORPORADORA)
    expect(await networkRole(MASTER, memberships, find)).toBe(Role.ADMIN)
    expect(await networkRole(REP, memberships, find)).toBe(Role.ADMIN)
  })

  it('nothing outside the network', async () => {
    const memberships = memberOf('dir', OrganizationType.INCORPORADORA)
    expect(await networkRole(OTHER_REP, memberships, find)).toBeNull()
    expect(await networkRole(DIRETORIA, memberships, find)).toBeNull()
  })

  it('an inactive Diretoria membership gives no access', async () => {
    const memberships = memberOf('dir', OrganizationType.INCORPORADORA, 'SUSPENDED')
    expect(await networkRole(MASTER, memberships, find)).toBeNull()
    expect(await networkRole(REP, memberships, find)).toBeNull()
  })
})
