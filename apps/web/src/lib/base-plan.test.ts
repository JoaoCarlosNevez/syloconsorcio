import { describe, expect, it } from 'vitest'
import { isBasePlan, isPathOnBasePlan } from './base-plan'

describe('base plan', () => {
  it('is on only when the organization says so', () => {
    expect(isBasePlan({ organizationBasePlan: true })).toBe(true)
    expect(isBasePlan({ organizationBasePlan: false })).toBe(false)
    expect(isBasePlan({})).toBe(false)
    expect(isBasePlan(null)).toBe(false)
  })

  it('keeps ADM, Configurações, Ajuda, Perfil and Administração', () => {
    expect(isPathOnBasePlan('/app/adm')).toBe(true)
    expect(isPathOnBasePlan('/app/config')).toBe(true)
    expect(isPathOnBasePlan('/app/admin/123')).toBe(true)
    expect(isPathOnBasePlan('/app/home')).toBe(false)
    expect(isPathOnBasePlan('/app/comercial')).toBe(false)
    expect(isPathOnBasePlan('/app/administrativo')).toBe(false)
    expect(isPathOnBasePlan('/app/chat/abc')).toBe(false)
  })
})
