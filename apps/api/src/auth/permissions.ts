// Mapeamento de Role → Permission[]
//
// ADR-05: Permissions são derivadas do Role no contexto do Membership ativo.
// Nunca verificar Role diretamente — verificar Permission.
//
// Esta lógica é calculada a cada requisição no tenantMiddleware.
// Se a tabela de permissões crescer, migrar para uma tabela no banco.

import { OrganizationType, Permission, Role } from '@sylocrm/domain'

// Dono recebe toda Permission nova automaticamente — menos as da rede, que só
// fazem sentido numa organização MASTER (ver MASTER_PERMISSIONS).
const NETWORK_ONLY: ReadonlySet<Permission> = new Set([
  Permission.NETWORK_READ,
  Permission.NETWORK_BACKOFFICE,
])
const ADMIN_PERMISSIONS: readonly Permission[] = (Object.values(Permission) as Permission[]).filter(
  (permission) => !NETWORK_ONLY.has(permission),
)

const MANAGER_PERMISSIONS: readonly Permission[] = [
  Permission.LEAD_READ,
  Permission.LEAD_CREATE,
  Permission.LEAD_UPDATE,
  Permission.LEAD_ASSIGN,
  Permission.LEAD_DELETE,
  Permission.LEAD_MANAGE_LOST,
  Permission.REPORTS_READ,
  Permission.ACTIVITY_READ,
  // Supervisor pode convidar Vendedores — a hierarquia fina (não pode
  // conceder ADMIN/MANAGER) é aplicada em InviteTeamMemberUseCase.
  Permission.USER_INVITE,
  // Supervisor pode remover só Vendedores — a hierarquia fina é aplicada
  // em RemoveTeamMemberUseCase.
  Permission.USER_REMOVE,
  // Supervisor define a meta só de Vendedores — hierarquia fina em
  // UpdateTeamMemberSalesGoalUseCase.
  Permission.TEAM_GOAL_UPDATE,
  // Supervisor define a patente só de Vendedores — hierarquia fina em
  // UpdateTeamMemberTierUseCase.
  Permission.TEAM_TIER_UPDATE,
  // Supervisor também distribui leads — configura a fila do webhook.
  Permission.LEAD_QUEUE_MANAGE,
  // Supervisor confirma o % e marca as comissões do time como pagas.
  Permission.COMMISSION_MANAGE,
  Permission.TASK_READ,
  Permission.TASK_CREATE,
  Permission.TASK_UPDATE,
  Permission.TASK_DELETE,
  Permission.TASK_ASSIGN,
]

// Administrativo (backoffice): opera os leads de toda a representação
// (distribui, cria e edita, cria tarefas pro time), mas não gerencia equipe,
// metas, configurações, integrações nem a fila; não reabre nem apaga leads.
const BACKOFFICE_PERMISSIONS: readonly Permission[] = [
  Permission.LEAD_READ,
  Permission.LEAD_CREATE,
  Permission.LEAD_UPDATE,
  Permission.LEAD_ASSIGN,
  Permission.TASK_READ,
  Permission.TASK_CREATE,
  Permission.TASK_UPDATE,
  Permission.TASK_DELETE,
  Permission.TASK_ASSIGN,
]

const SELLER_PERMISSIONS: readonly Permission[] = [
  Permission.LEAD_READ,
  Permission.LEAD_CREATE,
  Permission.LEAD_UPDATE,
  Permission.TASK_READ,
  Permission.TASK_CREATE,
  Permission.TASK_UPDATE,
  Permission.TASK_DELETE,
]

// Master: só monitora as Representações ligadas a ele — vê os painéis, não
// opera leads, equipe nem configurações de ninguém. Vale pra qualquer papel
// numa organização MASTER (o tipo da organização define o teto, como no
// DataScope).
// Tarefas e Chat valem pra todos da rede, dentro da própria organização
// (tarefas pessoais e da equipe da Diretoria/Master; o Chat não pede permissão).
const NETWORK_TASK_PERMISSIONS: readonly Permission[] = [
  Permission.TASK_READ,
  Permission.TASK_CREATE,
  Permission.TASK_UPDATE,
  Permission.TASK_DELETE,
]

const MASTER_PERMISSIONS: readonly Permission[] = [
  Permission.REPORTS_READ,
  Permission.NETWORK_READ,
  ...NETWORK_TASK_PERMISSIONS,
]

// Dono do Master: o mesmo acompanhamento da rede e, além disso, a equipe do
// próprio Master — convida, desativa e reativa (ex.: o Administrativo do
// Master). Metas, patentes e papéis não existem no Master.
const MASTER_OWNER_PERMISSIONS: readonly Permission[] = [
  ...MASTER_PERMISSIONS,
  Permission.USER_INVITE,
  Permission.USER_REMOVE,
  Permission.TASK_ASSIGN,
]

// Administrativo do Master: os painéis da rede e os funis da rede (os cards de
// todas as Representações ligadas num board só). Dentro de cada Representação
// ele age como Dono (synthetic-membership.ts); a equipe do Master continua só
// com o Dono do Master.
const MASTER_BACKOFFICE_PERMISSIONS: readonly Permission[] = [
  ...MASTER_PERMISSIONS,
  Permission.NETWORK_BACKOFFICE,
  Permission.TASK_ASSIGN,
]

// Dono da Diretoria: o do Dono do Master e, além disso, os funis da rede
// (como o Administrativo) — com o Master e a Representação em cada card.
const DIRETORIA_OWNER_PERMISSIONS: readonly Permission[] = [
  ...MASTER_OWNER_PERMISSIONS,
  Permission.NETWORK_BACKOFFICE,
]

const ROLE_PERMISSION_MAP: Record<Role, readonly Permission[]> = {
  [Role.ADMIN]: ADMIN_PERMISSIONS,
  [Role.MANAGER]: MANAGER_PERMISSIONS,
  [Role.BACKOFFICE]: BACKOFFICE_PERMISSIONS,
  [Role.SELLER]: SELLER_PERMISSIONS,
}

/**
 * Retorna as permissions para um dado Role.
 * O resultado é imutável — não modificar o array retornado.
 */
export function getPermissionsForRole(role: Role): readonly Permission[] {
  return ROLE_PERMISSION_MAP[role]
}

/**
 * Permissions de uma membership: numa organização MASTER ou Diretoria, o tipo prevalece
 * sobre o papel (só leitura; o Administrativo só o kanban ADM da rede); nas
 * demais, vale o papel.
 */
export function getPermissionsForMembership(
  organizationType: OrganizationType,
  role: Role,
): readonly Permission[] {
  // A Diretoria (INCORPORADORA) acompanha a rede como o Master, um nível acima.
  if (
    organizationType === OrganizationType.MASTER ||
    organizationType === OrganizationType.INCORPORADORA
  ) {
    if (role === Role.BACKOFFICE) return MASTER_BACKOFFICE_PERMISSIONS
    if (role === Role.ADMIN && organizationType === OrganizationType.INCORPORADORA) {
      return DIRETORIA_OWNER_PERMISSIONS
    }
    return role === Role.ADMIN ? MASTER_OWNER_PERMISSIONS : MASTER_PERMISSIONS
  }
  return getPermissionsForRole(role)
}
