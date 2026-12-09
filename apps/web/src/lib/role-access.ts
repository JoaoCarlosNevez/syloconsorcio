// Áreas que um papel não acessa, além das permissões. Espelha a API:
// o Administrativo (BACKOFFICE) só enxerga leads do ADM (lead-scope.ts) e
// recebe 403 em comissões e ranking — então nem vê Comercial, Pós-venda,
// Ranking e Comissões no app.

type RoleField = { role: string } | null | undefined

const BACKOFFICE_BLOCKED_PATHS = [
  '/app/comercial',
  '/app/kanban',
  '/app/pos-venda',
  '/app/ranking',
  '/app/comissoes',
]

export function isBackoffice(membership: RoleField): boolean {
  return membership?.role === 'BACKOFFICE'
}

/** O papel não entra nesta tela (vai pro ADM). */
export function isPathBlockedForRole(membership: RoleField, pathname: string): boolean {
  if (!isBackoffice(membership)) return false
  return BACKOFFICE_BLOCKED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )
}

/** Pra onde vai quem caiu numa tela bloqueada. */
export const ROLE_BLOCKED_REDIRECT = '/app/adm'
