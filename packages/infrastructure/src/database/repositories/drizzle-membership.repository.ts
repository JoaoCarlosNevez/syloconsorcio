// DrizzleMembershipRepository — implementação concreta de IMembershipRepository.
//
// Acessa organization_memberships com JOIN em organizations/users quando
// necessário para obter o tipo/nome/ícone da organização ou os dados do usuário.
// Usa queries explícitas com seleção de colunas (sem SELECT *).
// ADR-02: Drizzle é o único ORM. Queries passam sempre por este client.

import type {
  IMembershipRepository,
  NewMembershipInput,
  OrganizationBranding,
  PlatformTeamMember,
  TeamMember,
  UserMembership,
} from '@sylocrm/application'
import {
  type MemberSector,
  type MemberTier,
  type OrganizationType,
  type Role,
  defaultSectorsForRole,
  isMemberSector,
} from '@sylocrm/domain'
import { and, arrayContains, eq, isNull, or } from 'drizzle-orm'
import type { Database } from '../client'
import { organizationMemberships, organizations, users } from '../schema'

const MEMBERSHIP_COLUMNS = {
  organizationId: organizationMemberships.organizationId,
  organizationType: organizations.type,
  organizationName: organizations.name,
  organizationBranding: organizations.branding,
  organizationIsWhiteLabel: organizations.isWhiteLabel,
  organizationBasePlan: organizations.isBasePlan,
  role: organizationMemberships.role,
  status: organizationMemberships.status,
  tier: organizationMemberships.tier,
  sectors: organizationMemberships.sectors,
} as const

/** Ignora valores fora de MemberSector que estejam no banco. */
function toSectors(values: string[]): MemberSector[] {
  return values.filter(isMemberSector)
}

function toUserMembership(row: {
  organizationId: string
  organizationType: string
  organizationName: string
  organizationBranding: unknown
  organizationIsWhiteLabel: boolean
  organizationBasePlan: boolean
  role: string
  status: string
  tier: MemberTier | null
  sectors: string[]
}): UserMembership {
  const branding = row.organizationBranding as OrganizationBranding | null
  return {
    organizationId: row.organizationId,
    organizationType: row.organizationType as OrganizationType,
    organizationName: row.organizationName,
    // Ícone só é exibido quando White Label está ativo — o valor continua
    // salvo em branding.iconUrl caso a organização reative depois, mas não
    // deve "vazar" pra fora enquanto White Label estiver desligado.
    organizationIconUrl: row.organizationIsWhiteLabel ? (branding?.iconUrl ?? null) : null,
    organizationSecondaryColor: row.organizationIsWhiteLabel
      ? (branding?.secondaryColor ?? null)
      : null,
    organizationBasePlan: row.organizationBasePlan,
    role: row.role as Role,
    status: row.status as UserMembership['status'],
    tier: row.tier,
    sectors: toSectors(row.sectors),
  }
}

export class DrizzleMembershipRepository implements IMembershipRepository {
  constructor(private readonly db: Database) {}

  async findActiveByUserId(userId: string): Promise<UserMembership[]> {
    const rows = await this.db
      .select(MEMBERSHIP_COLUMNS)
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.status, 'ACTIVE'),
          // Organização arquivada some da troca de empresa e ninguém entra.
          isNull(organizations.archivedAt),
        ),
      )

    return rows.map(toUserMembership)
  }

  async findActiveByUserAndOrganization(
    userId: string,
    organizationId: string,
  ): Promise<UserMembership | null> {
    const rows = await this.db
      .select(MEMBERSHIP_COLUMNS)
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.status, 'ACTIVE'),
          isNull(organizations.archivedAt),
        ),
      )
      .limit(1)

    const row = rows[0]
    return row ? toUserMembership(row) : null
  }

  async findByUserAndOrganization(
    userId: string,
    organizationId: string,
  ): Promise<UserMembership | null> {
    const rows = await this.db
      .select(MEMBERSHIP_COLUMNS)
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
      .limit(1)

    const row = rows[0]
    return row ? toUserMembership(row) : null
  }

  async findActiveByOrganizationId(organizationId: string): Promise<TeamMember[]> {
    const rows = await this.db
      .select({
        userId: organizationMemberships.userId,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
        salesGoalCents: organizationMemberships.salesGoalCents,
        tier: organizationMemberships.tier,
        supervisorUserId: organizationMemberships.supervisorUserId,
        sectors: organizationMemberships.sectors,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.status, 'ACTIVE'),
        ),
      )

    return rows.map((row) => ({ ...row, role: row.role as Role, sectors: toSectors(row.sectors) }))
  }

  async findByOrganizationId(organizationId: string): Promise<TeamMember[]> {
    const rows = await this.db
      .select({
        userId: organizationMemberships.userId,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
        salesGoalCents: organizationMemberships.salesGoalCents,
        tier: organizationMemberships.tier,
        supervisorUserId: organizationMemberships.supervisorUserId,
        sectors: organizationMemberships.sectors,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .where(eq(organizationMemberships.organizationId, organizationId))

    return rows.map((row) => ({ ...row, role: row.role as Role, sectors: toSectors(row.sectors) }))
  }

  async findAllActive(): Promise<PlatformTeamMember[]> {
    const rows = await this.db
      .select({
        userId: organizationMemberships.userId,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
        salesGoalCents: organizationMemberships.salesGoalCents,
        tier: organizationMemberships.tier,
        supervisorUserId: organizationMemberships.supervisorUserId,
        sectors: organizationMemberships.sectors,
        organizationId: organizationMemberships.organizationId,
        organizationName: organizations.name,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(eq(organizationMemberships.status, 'ACTIVE'))

    return rows.map((row) => ({ ...row, role: row.role as Role, sectors: toSectors(row.sectors) }))
  }

  async findAll(): Promise<PlatformTeamMember[]> {
    const rows = await this.db
      .select({
        userId: organizationMemberships.userId,
        name: users.name,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
        salesGoalCents: organizationMemberships.salesGoalCents,
        tier: organizationMemberships.tier,
        supervisorUserId: organizationMemberships.supervisorUserId,
        sectors: organizationMemberships.sectors,
        organizationId: organizationMemberships.organizationId,
        organizationName: organizations.name,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))

    return rows.map((row) => ({ ...row, role: row.role as Role, sectors: toSectors(row.sectors) }))
  }

  async create(input: NewMembershipInput): Promise<void> {
    await this.db.insert(organizationMemberships).values({
      userId: input.userId,
      organizationId: input.organizationId,
      role: input.role,
      sectors: defaultSectorsForRole(input.role),
    })
  }

  async deactivate(userId: string, organizationId: string): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ status: 'SUSPENDED', updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async reactivate(userId: string, organizationId: string): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ status: 'ACTIVE', updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async updateSalesGoal(
    userId: string,
    organizationId: string,
    salesGoalCents: number | null,
  ): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ salesGoalCents, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async updateSupervisor(
    userId: string,
    organizationId: string,
    supervisorUserId: string | null,
  ): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ supervisorUserId, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async findTeamUserIds(organizationId: string, supervisorUserId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: organizationMemberships.userId })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.supervisorUserId, supervisorUserId),
          eq(organizationMemberships.status, 'ACTIVE'),
        ),
      )
    return rows.map((row) => row.userId)
  }

  async clearSupervisorLinks(userId: string, organizationId: string): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ supervisorUserId: null, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          or(
            eq(organizationMemberships.userId, userId),
            eq(organizationMemberships.supervisorUserId, userId),
          ),
        ),
      )
  }

  async updateSectors(
    userId: string,
    organizationId: string,
    sectors: MemberSector[],
  ): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ sectors, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async findActiveUserIdsBySector(organizationId: string, sector: MemberSector): Promise<string[]> {
    const rows = await this.db
      .select({ userId: organizationMemberships.userId })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.status, 'ACTIVE'),
          arrayContains(organizationMemberships.sectors, [sector]),
        ),
      )
    return rows.map((row) => row.userId)
  }

  async updateTier(userId: string, organizationId: string, tier: MemberTier | null): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ tier, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async updateRole(userId: string, organizationId: string, role: Role): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ role, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async findPersonalGoal(userId: string, organizationId: string): Promise<number | null> {
    const rows = await this.db
      .select({ personalGoalCents: organizationMemberships.personalGoalCents })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
      .limit(1)

    return rows[0]?.personalGoalCents ?? null
  }

  async updatePersonalGoal(
    userId: string,
    organizationId: string,
    personalGoalCents: number | null,
  ): Promise<void> {
    await this.db
      .update(organizationMemberships)
      .set({ personalGoalCents, updatedAt: new Date() })
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, organizationId),
        ),
      )
  }

  async removeAllForUser(userId: string): Promise<void> {
    await this.db.delete(organizationMemberships).where(eq(organizationMemberships.userId, userId))
  }
}
