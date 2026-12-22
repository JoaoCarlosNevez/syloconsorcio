// createUserAccount — cria o login (Supabase Auth) e o registro em users de
// uma pessoa nova, e roda o passo seguinte (ex: o vínculo com a organização).
//
// Se qualquer coisa depois do login falhar, o login é desfeito: sem isso a
// pessoa ficava com um login solto, sem registro nem organização, e o mesmo
// e-mail não podia ser cadastrado de novo.

import type { AuthIdentity, IAuthProvider } from '../ports/auth.provider'
import type { IUserRepository } from '../ports/user.repository'

export async function createUserAccount(
  deps: { authProvider: IAuthProvider; userRepository: IUserRepository },
  input: { email: string; password: string; name: string },
  afterCreate: (identity: AuthIdentity) => Promise<void> = async () => {},
): Promise<AuthIdentity> {
  const identity = await deps.authProvider.createUser({
    email: input.email,
    password: input.password,
  })
  try {
    await deps.userRepository.upsert({ id: identity.id, email: identity.email, name: input.name })
    await afterCreate(identity)
  } catch (error) {
    try {
      await deps.authProvider.deleteUser(identity.id)
    } catch (cleanupError) {
      throw new Error(
        `Falha ao cadastrar ${identity.email}, e o login criado não pôde ser desfeito: ${String(cleanupError)}`,
        { cause: error },
      )
    }
    throw error
  }
  return identity
}
