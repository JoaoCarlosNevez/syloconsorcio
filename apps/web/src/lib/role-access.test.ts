import { describe, expect, it } from 'vitest'
import { isPathBlockedForRole } from './role-access'

describe('role access', () => {
  it('keeps the Administrativo out of Comercial, Pós-venda, Ranking and Comissões', () => {
    const adm = { role: 'BACKOFFICE' }
    for (const path of ['/app/comercial', '/app/kanban', '/app/pos-venda', '/app/ranking']) {
      expect(isPathBlockedForRole(adm, path)).toBe(true)
    }
    expect(isPathBlockedForRole(adm, '/app/comissoes')).toBe(true)
    expect(isPathBlockedForRole(adm, '/app/adm')).toBe(false)
    expect(isPathBlockedForRole(adm, '/app/tarefas')).toBe(false)
  })

  it('leaves every other role alone', () => {
    expect(isPathBlockedForRole({ role: 'SELLER' }, '/app/ranking')).toBe(false)
    expect(isPathBlockedForRole({ role: 'ADMIN' }, '/app/pos-venda')).toBe(false)
    expect(isPathBlockedForRole(null, '/app/comercial')).toBe(false)
  })
})
