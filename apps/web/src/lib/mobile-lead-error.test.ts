import { describe, expect, it } from 'vitest'
import { ApiError } from './api-client'
import { leadLoadProblem } from './mobile-lead-error'

const ID = '579b1694-7696-443a-b89d-700ee6331e56'

describe('leadLoadProblem', () => {
  it('trata id que não é UUID como link inválido', () => {
    expect(leadLoadProblem('abc', new ApiError(500, '22P02', 'x'))).toBe('link_invalido')
    expect(leadLoadProblem('579b1694-7696', undefined)).toBe('link_invalido')
  })

  it('trata 404 (inexistente ou fora do escopo) como não encontrado', () => {
    expect(leadLoadProblem(ID, new ApiError(404, 'LEAD_NOT_FOUND', 'Lead não encontrado.'))).toBe(
      'nao_encontrado',
    )
  })

  it('trata rede e servidor como falha', () => {
    expect(leadLoadProblem(ID, new ApiError(500, 'X', 'x'))).toBe('falha')
    expect(leadLoadProblem(ID, new TypeError('Failed to fetch'))).toBe('falha')
  })
})
