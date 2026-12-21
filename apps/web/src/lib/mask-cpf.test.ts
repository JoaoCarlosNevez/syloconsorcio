import { describe, expect, it } from 'vitest'
import { maskCPF } from './lead-adapters'

describe('maskCPF', () => {
  it('keeps only the six middle digits', () => {
    expect(maskCPF('123.456.789-09')).toBe('***.456.789-**')
    expect(maskCPF('12345678909')).toBe('***.456.789-**')
  })

  it('hides everything when it is not a full CPF', () => {
    expect(maskCPF('123')).toBe('***.***.***-**')
  })
})
