// DrizzleUserRepository — implementação concreta de IUserRepository.
//
// ADR-02: Drizzle é o único ORM. Queries passam sempre por este client.

import type {
  IUserRepository,
  UpdateProfileInput,
  UpsertUserInput,
  UserRecord,
} from '@sylocrm/application'
import { type SQL, and, asc, eq, ne, sql } from 'drizzle-orm'
import type { Database } from '../client'
import { users } from '../schema'

/** E-mail de um registro antigo depois de liberado: único por id e num domínio
 * que nunca recebe e-mail (.invalid), pra deixar claro que é de alguém apagado. */
function releasedEmail(id: SQL): SQL {
  return sql`'apagado+' || ${id} || '@sylocrm.invalid'`
}

const USER_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  instagramHandle: users.instagramHandle,
  location: users.location,
  avatarUrl: users.avatarUrl,
  isPlatformAdmin: users.isPlatformAdmin,
  notificationPreferences: users.notificationPreferences,
  createdAt: users.createdAt,
} as const

export class DrizzleUserRepository implements IUserRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<UserRecord | null> {
    const rows = await this.db.select(USER_COLUMNS).from(users).where(eq(users.id, id)).limit(1)
    return rows[0] ?? null
  }

  async listPlatformAdmins(): Promise<UserRecord[]> {
    return this.db
      .select(USER_COLUMNS)
      .from(users)
      .where(eq(users.isPlatformAdmin, true))
      .orderBy(asc(sql`coalesce(${users.name}, ${users.email})`))
  }

  async upsert(input: UpsertUserInput): Promise<UserRecord> {
    // E-mail preso num registro antigo (pessoa apagada da plataforma: o
    // registro fica pelo histórico, sem login) é liberado pro registro novo.
    // Seguro porque upsert só roda com um e-mail que o Supabase Auth acabou
    // de validar pra este id — nenhum outro login usa esse e-mail.
    await this.db
      .update(users)
      .set({ email: releasedEmail(sql`${users.id}`), updatedAt: new Date() })
      .where(and(eq(users.email, input.email), ne(users.id, input.id)))

    const rows = await this.db
      .insert(users)
      .values({ id: input.id, email: input.email, name: input.name ?? null })
      .onConflictDoUpdate({
        target: users.id,
        set: { email: input.email, name: input.name ?? null, updatedAt: new Date() },
      })
      .returning(USER_COLUMNS)

    const row = rows[0]
    if (!row) throw new Error('Failed to upsert user: no row returned')
    return row
  }

  async updateProfile(id: string, input: UpdateProfileInput): Promise<UserRecord> {
    const rows = await this.db
      .update(users)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.instagramHandle !== undefined ? { instagramHandle: input.instagramHandle } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.notificationPreferences !== undefined
          ? { notificationPreferences: input.notificationPreferences }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning(USER_COLUMNS)

    const row = rows[0]
    if (!row) throw new Error('Failed to update profile: no row returned')
    return row
  }
}
