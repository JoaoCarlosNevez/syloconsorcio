// Tests: tier-art — todos menos o Dono têm patente; sem patente, fundo neutro.

import { describe, expect, it } from 'vitest'
import { tierBackground, visibleTier } from './tier-art'

describe('visibleTier', () => {
  it('returns the tier for sellers, back office and managers', () => {
    expect(visibleTier({ role: 'SELLER', tier: 'ouro' })).toBe('ouro')
    expect(visibleTier({ role: 'BACKOFFICE', tier: 'prata' })).toBe('prata')
    expect(visibleTier({ role: 'MANAGER', tier: 'diamante' })).toBe('diamante')
  })

  it('returns null for the owner', () => {
    expect(visibleTier({ role: 'ADMIN', tier: 'ouro' })).toBeNull()
  })
})

describe('tierBackground', () => {
  it('uses the tier art when there is one', () => {
    expect(tierBackground('diamante')).toContain('/tier-bg-diamante.webp')
  })

  it('falls back to a neutral gradient without a tier', () => {
    expect(tierBackground(null)).toContain('linear-gradient')
  })
})
