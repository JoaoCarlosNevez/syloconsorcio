// Tipos do manual de uso (aba Ajuda).
//
// O conteúdo mora em help-content.ts; a filtragem por quem está logado, em
// help-filter.ts. Cada seção, tópico, bloco ou passo pode declarar um
// `audience` — quem precisa ter o quê pra enxergar aquele trecho. Sem
// `audience`, o trecho vale pra todo mundo.

/**
 * Permissões da membership ativa — espelho de `Permission` em
 * @sylocrm/domain (packages/domain/src/auth/permission.ts); mantenha em
 * sincronia. O teste help-filter.test.ts confere que as duas listas batem.
 */
export const HELP_PERMISSIONS = [
  'lead.read',
  'lead.create',
  'lead.update',
  'lead.assign',
  'lead.delete',
  'lead.manage_lost',
  'user.invite',
  'user.remove',
  'team.goal_update',
  'team.tier_update',
  'team.role_update',
  'reports.read',
  'organization.update',
  'activity.read',
  'task.read',
  'task.create',
  'task.update',
  'task.delete',
  'task.assign',
  'integration.manage',
  'lead_queue.manage',
  'network.read',
  'network.backoffice',
  'commission.manage',
] as const

export type HelpPermission = (typeof HELP_PERMISSIONS)[number]

export type HelpRole = 'ADMIN' | 'MANAGER' | 'BACKOFFICE' | 'SELLER'

export type HelpOrganizationType = 'INCORPORADORA' | 'MASTER' | 'REPRESENTACAO'

/** Quem está lendo o manual — derivado da membership ativa. */
export interface HelpViewer {
  permissions: readonly string[]
  role: HelpRole | null
  organizationType: HelpOrganizationType | null
  /** Super admin da plataforma (tela Administração). */
  isPlatformAdmin: boolean
}

/**
 * Regra de visibilidade. Todas as condições informadas precisam valer.
 * - `all`: precisa de todas estas permissões
 * - `any`: precisa de pelo menos uma destas
 * - `none`: não pode ter nenhuma destas (ex: texto só pra quem NÃO gerencia)
 * - `roles`: só estes papéis (use só quando a regra não é de permissão,
 *   ex: patente, que só o Vendedor tem)
 * - `organizationTypes`: só membros destes tipos de organização
 * - `platformAdmin`: só o super admin da plataforma
 * - `anyOf`: basta UMA destas regras valer (o "ou" — ex: comissões, que são
 *   de quem vende numa Representação ou do Master)
 */
export interface HelpAudience {
  all?: readonly HelpPermission[]
  any?: readonly HelpPermission[]
  none?: readonly HelpPermission[]
  roles?: readonly HelpRole[]
  organizationTypes?: readonly HelpOrganizationType[]
  platformAdmin?: true
  anyOf?: readonly HelpAudience[]
}

export interface HelpStep {
  text: string
  audience?: HelpAudience
}

export type HelpBlock =
  | { kind: 'paragraph'; text: string; audience?: HelpAudience }
  | { kind: 'steps'; title?: string; steps: readonly HelpStep[]; audience?: HelpAudience }
  | { kind: 'list'; title?: string; items: readonly HelpStep[]; audience?: HelpAudience }
  | { kind: 'tip'; text: string; audience?: HelpAudience }
  | { kind: 'warning'; text: string; audience?: HelpAudience }

export interface HelpTopic {
  id: string
  title: string
  /** Palavras extras pra busca (sinônimos, termos que o usuário digitaria). */
  keywords?: readonly string[]
  audience?: HelpAudience
  blocks: readonly HelpBlock[]
}

export type HelpIconName =
  | 'start'
  | 'home'
  | 'funnel'
  | 'proposal'
  | 'adhesion'
  | 'won'
  | 'backoffice'
  | 'postSale'
  | 'tasks'
  | 'chat'
  | 'ranking'
  | 'goals'
  | 'tier'
  | 'bell'
  | 'phone'
  | 'settings'
  | 'commission'
  | 'network'
  | 'admin'
  | 'faq'

export interface HelpSection {
  id: string
  title: string
  /** Uma frase dizendo pra que serve a seção. */
  summary: string
  icon: HelpIconName
  audience?: HelpAudience
  topics: readonly HelpTopic[]
}
