// Tests: respostas da API saem com Cache-Control: no-store (dados de clientes
// fora do cache do navegador, e GETs iguais não ficam enfileirados).

import { describe, expect, it } from 'vitest'
import { buildApp } from './app'

describe('Cache-Control', () => {
  it('marks API responses as no-store', async () => {
    const app = buildApp()
    const response = await app.inject({ method: 'GET', url: '/health' })
    expect(response.headers['cache-control']).toBe('no-store')
    await app.close()
  })

  it('lets the browser reuse the CORS preflight', async () => {
    const app = buildApp()
    const response = await app.inject({
      method: 'OPTIONS',
      url: '/funnels',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization,x-organization-id',
      },
    })
    expect(response.headers['access-control-max-age']).toBe('600')
    await app.close()
  })
})
