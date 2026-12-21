// Áreas que um papel não acessa, além das permissões. Espelha a API:
// o Administrativo (BACKOFFICE) só enxerga leads do ADM e do Pós-venda
// (lead-scope.ts) e recebe 403 em comissões e ranking — então nem vê
// Comercial, Ranking e Comissões no app.
//
// O Administrativo do Master vê o mesmo que o Dono do Master (e ainda os
// Funis da rede) — nenhuma tela bloqueada.

import { isNetworkOrganization } from './network-level'

type RoleField = { role: string; organizationType?: string } | null | undefined

/** Administrativo de um Master ou de uma Diretoria (kanban ADM da rede). */
export function isNetworkBackoffice(membership: RoleField): boolean {
  return isNetworkOrganization(membership?.organizationType) && membership?.role === 'BACKOFFICE'
}

const BACKOFFICE_BLOCKED_PATHS = ['/app/comercial', '/app/kanban', '/app/ranking', '/app/comissoes']

export function isBackoffice(membership: RoleField): boolean {
  return membership?.role === 'BACKOFFICE'
}

/** O papel não entra nesta tela (vai pro ADM). */
export function isPathBlockedForRole(membership: RoleField, pathname: string): boolean {
  if (isNetworkBackoffice(membership)) return false
  if (!isBackoffice(membership)) return false
  return BACKOFFICE_BLOCKED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )
}

/** Pra onde vai quem caiu numa tela bloqueada. */
export const ROLE_BLOCKED_REDIRECT = '/app/adm'

export function roleBlockedRedirect(membership: RoleField): string {
  return isNetworkBackoffice(membership) ? '/app/home' : ROLE_BLOCKED_REDIRECT
}
