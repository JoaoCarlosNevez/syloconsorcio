import { describe, expect, it } from 'vitest'
import { isNetworkBackoffice, isPathBlockedForRole } from './role-access'

describe('role access', () => {
  it('keeps the Administrativo out of Comercial, Ranking and Comissões', () => {
    const adm = { role: 'BACKOFFICE' }
    for (const path of ['/app/comercial', '/app/kanban', '/app/ranking']) {
      expect(isPathBlockedForRole(adm, path)).toBe(true)
    }
    expect(isPathBlockedForRole(adm, '/app/comissoes')).toBe(true)
    expect(isPathBlockedForRole(adm, '/app/adm')).toBe(false)
    expect(isPathBlockedForRole(adm, '/app/pos-venda')).toBe(false)
    expect(isPathBlockedForRole(adm, '/app/tarefas')).toBe(false)
  })

  it('leaves every other role alone', () => {
    expect(isPathBlockedForRole({ role: 'SELLER' }, '/app/ranking')).toBe(false)
    expect(isPathBlockedForRole({ role: 'ADMIN' }, '/app/pos-venda')).toBe(false)
    expect(isPathBlockedForRole(null, '/app/comercial')).toBe(false)
  })

  it('the Master backoffice sees the same screens as the Master owner', () => {
    const masterBackoffice = { role: 'BACKOFFICE', organizationType: 'MASTER' }
    for (const path of ['/app/home', '/app/comissoes', '/app/ranking', '/app/adm-rede']) {
      expect(isPathBlockedForRole(masterBackoffice, path)).toBe(false)
    }
  })
})

describe('Diretoria', () => {
  it('the Diretoria backoffice is a network backoffice, with no blocked screen', () => {
    const membership = { role: 'BACKOFFICE', organizationType: 'INCORPORADORA' }
    expect(isNetworkBackoffice(membership)).toBe(true)
    expect(isPathBlockedForRole(membership, '/app/comissoes')).toBe(false)
  })
})
