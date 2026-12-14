// Tests: motivos de perda — lista da organização + "Outro" com texto livre.

import { ValidationError } from '@sylocrm/domain'
import { describe, expect, it } from 'vitest'
import { normalizeLostReasonList, resolveLostReason } from './lost-reasons'

describe('normalizeLostReasonList', () => {
  it('trims, drops blanks, case-insensitive repeats and the reserved "Outro"', () => {
    expect(normalizeLostReasonList([' Preço ', '', 'preço', 'outro', 'Outro', 'Desistiu'])).toEqual(
      ['Preço', 'Desistiu'],
    )
  })
})

describe('resolveLostReason', () => {
  const allowed = ['Preço', 'Desistiu']

  it('accepts a reason from the list', () => {
    expect(resolveLostReason(allowed, ' Preço ', undefined)).toBe('Preço')
  })

  it('stores "Outro" with the free text', () => {
    expect(resolveLostReason(allowed, 'Outro', '  Mudou de cidade ')).toBe('Outro: Mudou de cidade')
  })

  it('rejects "Outro" without text and reasons outside the list', () => {
    expect(() => resolveLostReason(allowed, 'Outro', ' ')).toThrow(ValidationError)
    expect(() => resolveLostReason(allowed, 'Outro', undefined)).toThrow(ValidationError)
    expect(() => resolveLostReason(allowed, 'Achou caro', undefined)).toThrow(ValidationError)
  })
})
