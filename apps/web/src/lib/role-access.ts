// Áreas que um papel não acessa, além das permissões. Espelha a API:
// o Administrativo (BACKOFFICE) só enxerga leads do ADM e do Pós-venda
// (lead-scope.ts) e recebe 403 em comissões e ranking — então nem vê
// Comercial, Ranking e Comissões no app.
//
// O Administrativo do Master só trabalha o kanban ADM da rede: fora dele, só
// Configurações (a conta dele: foto, senha, notificações) e Ajuda.

type RoleField = { role: string; organizationType?: string } | null | undefined

const NETWORK_BACKOFFICE_PATHS = [
  '/app/adm-rede',
  '/app/home',
  '/app/comissoes',
  '/app/ranking',
  '/app/config',
  '/app/ajuda',
]
const NETWORK_BACKOFFICE_HOME = '/app/adm-rede'

/** Administrativo de uma organização MASTER (kanban ADM da rede). */
export function isNetworkBackoffice(membership: RoleField): boolean {
  return membership?.organizationType === 'MASTER' && membership.role === 'BACKOFFICE'
}

const BACKOFFICE_BLOCKED_PATHS = ['/app/comercial', '/app/kanban', '/app/ranking', '/app/comissoes']

export function isBackoffice(membership: RoleField): boolean {
  return membership?.role === 'BACKOFFICE'
}

/** O papel não entra nesta tela (vai pro ADM). */
export function isPathBlockedForRole(membership: RoleField, pathname: string): boolean {
  if (isNetworkBackoffice(membership)) {
    return !NETWORK_BACKOFFICE_PATHS.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  }
  if (!isBackoffice(membership)) return false
  return BACKOFFICE_BLOCKED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )
}

/** Pra onde vai quem caiu numa tela bloqueada. */
export const ROLE_BLOCKED_REDIRECT = '/app/adm'

export function roleBlockedRedirect(membership: RoleField): string {
  return isNetworkBackoffice(membership) ? NETWORK_BACKOFFICE_HOME : ROLE_BLOCKED_REDIRECT
}
