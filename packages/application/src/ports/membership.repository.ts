// IMembershipRepository — port para resolução e escrita de memberships.
//
// Definido na camada Application (o consumidor define o contrato).
// Implementação concreta: packages/infrastructure/src/database/repositories/
//
// Usado pelo tenantMiddleware para resolver o contexto organizacional
// a partir do userId autenticado e do X-Organization-Id header, e pelos
// fluxos de criação de Representação / convite de equipe.

import type { MemberSector, MemberTier, OrganizationType, Role } from '@sylocrm/domain'

/**
 * Dados de membership retornados pelo repositório.
 * Inclui apenas o que é necessário para construir o AuthenticatedContext.
 */
export interface UserMembership {
  organizationId: string
  organizationType: OrganizationType
  organizationName: string
  /** Ícone da organização (branding.iconUrl), null quando não definido. */
  organizationIconUrl: string | null
  /** Cor secundária (branding.secondaryColor), null quando não definida ou
   * quando a organização não é White Label. */
  organizationSecondaryColor: string | null
  /** Plano base (só o ADM). Ausente = plano completo. */
  organizationBasePlan?: boolean
  role: Role
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED'
  /** Patente do usuário nesta organização. */
  tier: MemberTier | null
  /** Setores do usuário nesta organização (Configurações → Equipe). */
  sectors: MemberSector[]
}

/** Membership com os dados do usuário — usado na listagem de equipe. */
export interface TeamMember {
  userId: string
  name: string | null
  email: string
  avatarUrl: string | null
  role: Role
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED'
  /** Meta de vendas na organização, em centavos de crédito. null = sem meta. */
  salesGoalCents: number | null
  /** Patente do membro na organização. */
  tier: MemberTier | null
  /** Supervisor do Vendedor (Configurações → Equipe); null = sem supervisor. */
  supervisorUserId: string | null
  /** Setores do membro na organização (Configurações → Equipe). */
  sectors: MemberSector[]
}

/** TeamMember com os dados da organização — usado na listagem cross-org do Super Admin. */
export interface PlatformTeamMember extends TeamMember {
  organizationId: string
  organizationName: string
}

export interface NewMembershipInput {
  userId: string
  organizationId: string
  role: Role
}

/**
 * Contrato de acesso a memberships — injetado no tenantMiddleware via DI.
 *
 * Queries devem ser eficientes: o tenantMiddleware executa em cada requisição
 * autenticada que requer contexto organizacional.
 */
export interface IMembershipRepository {
  /**
   * Retorna todas as memberships de um usuário.
   * Inclui apenas memberships com status ACTIVE.
   */
  findActiveByUserId(userId: string): Promise<UserMembership[]>

  /**
   * Retorna uma membership específica (usuário + organização).
   * Retorna null se não existir ou se não estiver ACTIVE.
   */
  findActiveByUserAndOrganization(
    userId: string,
    organizationId: string,
  ): Promise<UserMembership | null>

  /**
   * Retorna uma membership específica (usuário + organização), qualquer
   * status. Retorna null se o vínculo nunca existiu.
   */
  findByUserAndOrganization(userId: string, organizationId: string): Promise<UserMembership | null>

  /** Lista os membros ativos de uma organização, com dados do usuário. */
  findActiveByOrganizationId(organizationId: string): Promise<TeamMember[]>

  /** Lista todos os membros de uma organização (qualquer status), com dados do usuário. */
  findByOrganizationId(organizationId: string): Promise<TeamMember[]>

  /** Lista os membros ativos de toda a plataforma, com dados da organização. Uso: Super Admin. */
  findAllActive(): Promise<PlatformTeamMember[]>

  /** Lista todos os membros de toda a plataforma (qualquer status). Uso: Super Admin. */
  findAll(): Promise<PlatformTeamMember[]>

  create(input: NewMembershipInput): Promise<void>

  /**
   * Desativa (status = SUSPENDED) o vínculo de um membro com uma organização.
   * Não apaga a linha — permite reativar depois sem violar a constraint
   * UNIQUE(user_id, organization_id).
   */
  deactivate(userId: string, organizationId: string): Promise<void>

  /** Reativa (status = ACTIVE) um vínculo previamente desativado. */
  reactivate(userId: string, organizationId: string): Promise<void>

  /** Define (ou limpa, com null) a meta de vendas do membro na organização —
   * a definida pelo gestor em Configurações → Equipe. */
  updateSalesGoal(
    userId: string,
    organizationId: string,
    salesGoalCents: number | null,
  ): Promise<void>

  /** Define a patente do membro na organização — Configurações → Equipe. */
  /** tier null = "Sem nível". */
  updateTier(userId: string, organizationId: string, tier: MemberTier | null): Promise<void>

  /** Define os setores do membro na organização — Configurações → Equipe. */
  updateSectors(userId: string, organizationId: string, sectors: MemberSector[]): Promise<void>

  /** Membros ativos da organização que estão no setor. */
  findActiveUserIdsBySector(organizationId: string, sector: MemberSector): Promise<string[]>

  /** Muda o papel do membro na organização. */
  updateRole(userId: string, organizationId: string, role: Role): Promise<void>

  /** Define (ou limpa, com null) o supervisor do Vendedor na organização. */
  updateSupervisor(
    userId: string,
    organizationId: string,
    supervisorUserId: string | null,
  ): Promise<void>

  /** Vendedores ativos que têm este supervisor na organização (o time dele). */
  findTeamUserIds(organizationId: string, supervisorUserId: string): Promise<string[]>

  /** Desfaz as ligações de supervisão do membro nos dois sentidos — o
   * supervisor dele e os vendedores que apontam pra ele. Usado quando o
   * membro muda de papel ou sai da organização. */
  clearSupervisorLinks(userId: string, organizationId: string): Promise<void>

  /** Meta pessoal do membro na organização (definida por ele no Perfil).
   * null quando não definida ou quando o vínculo não existe. Não faz parte de
   * TeamMember de propósito: não é exposta na listagem da equipe. */
  findPersonalGoal(userId: string, organizationId: string): Promise<number | null>

  /** Define (ou limpa, com null) a meta pessoal do membro na organização. */
  updatePersonalGoal(
    userId: string,
    organizationId: string,
    personalGoalCents: number | null,
  ): Promise<void>

  /**
   * Apaga (hard delete) todos os vínculos de um usuário com qualquer
   * organização. Uso: exclusão completa de conta pelo Super Admin.
   */
  removeAllForUser(userId: string): Promise<void>
}
