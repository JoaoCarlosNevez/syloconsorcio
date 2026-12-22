// Tests: createUserAccount — desfaz o login quando o registro ou o vínculo falha.

import { describe, expect, it, vi } from 'vitest'
import type { IAuthProvider } from '../ports/auth.provider'
import type { IUserRepository } from '../ports/user.repository'
import { createUserAccount } from './create-user-account'

const IDENTITY = { id: 'user-new', email: 'ana@exemplo.com' }

function deps(upsert: IUserRepository['upsert']) {
  const authProvider = {
    verifyToken: vi.fn(),
    signOut: vi.fn(),
    createUser: vi.fn().mockResolvedValue(IDENTITY),
    deleteUser: vi.fn().mockResolvedValue(undefined),
  } as unknown as IAuthProvider
  const userRepository = { upsert } as unknown as IUserRepository
  return { authProvider, userRepository }
}
const INPUT = { email: 'ana@exemplo.com', password: 'x', name: 'Ana' }

describe('createUserAccount', () => {
  it('creates the login, the record and runs the next step', async () => {
    const d = deps(vi.fn().mockResolvedValue({}))
    const afterCreate = vi.fn().mockResolvedValue(undefined)
    await expect(createUserAccount(d, INPUT, afterCreate)).resolves.toEqual(IDENTITY)
    expect(afterCreate).toHaveBeenCalledWith(IDENTITY)
    expect(d.authProvider.deleteUser).not.toHaveBeenCalled()
  })

  it('undoes the login when saving the record fails', async () => {
    const d = deps(() => Promise.reject(new Error('db down')))
    await expect(createUserAccount(d, INPUT)).rejects.toThrow('db down')
    expect(d.authProvider.deleteUser).toHaveBeenCalledWith('user-new')
  })

  it('undoes the login when the next step fails', async () => {
    const d = deps(vi.fn().mockResolvedValue({}))
    await expect(
      createUserAccount(d, INPUT, () => Promise.reject(new Error('membership'))),
    ).rejects.toThrow('membership')
    expect(d.authProvider.deleteUser).toHaveBeenCalledWith('user-new')
  })
})
