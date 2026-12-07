// Tests: envio da ficha pelo CRM — a rota com o recurso ligado e desligado.

import type { IAuthProvider, IMailSender } from '@sylocrm/application'
import { describe, expect, it, vi } from 'vitest'
import { buildApp } from '../app'

const authProvider: IAuthProvider = {
  verifyToken: vi.fn().mockResolvedValue({ id: 'user-1', email: 'a@b.com' }),
  signOut: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
}

describe('adhesionEmailRoute', () => {
  it('says the feature is unavailable without a mail sender', async () => {
    const app = buildApp({ authProvider })
    const status = await app.inject({
      method: 'GET',
      url: '/integrations/email',
      headers: { authorization: 'Bearer token' },
    })
    expect(status.statusCode).toBe(200)
    expect(status.json()).toEqual({ available: false, from: null })
  })

  it('shows the sending address when a mail sender is configured', async () => {
    const mailSender: IMailSender = { fromAddress: 'fichas@sylocrm.com.br', send: vi.fn() }
    const app = buildApp({ authProvider, mailSender })
    const status = await app.inject({
      method: 'GET',
      url: '/integrations/email',
      headers: { authorization: 'Bearer token' },
    })
    expect(status.json()).toEqual({ available: true, from: 'fichas@sylocrm.com.br' })
  })

  it('requires login', async () => {
    const app = buildApp({ authProvider })
    const response = await app.inject({ method: 'GET', url: '/integrations/email' })
    expect(response.statusCode).toBe(401)
  })
})
