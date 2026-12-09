// Plano base — marcado pelo Super Admin no detalhe da organização (como o
// White Label). A organização só usa o ADM (o Kanban do administrativo, com
// clientes criados direto nele), Configurações e Ajuda: Início, Comercial,
// Pós-venda, Tarefas, Chat, Comissões, Ranking e o app do celular somem.
//
// É uma restrição de plano, aplicada na navegação: o menu esconde o resto e
// qualquer outro endereço do app leva pro ADM.

/** Onde cai quem está no Plano base. */
export const BASE_PLAN_HOME = '/app/adm'

/** Telas que o Plano base usa (Perfil e Administração continuam: a conta do
 * próprio usuário e o painel do Super Admin). */
const BASE_PLAN_PATHS = ['/app/adm', '/app/config', '/app/ajuda', '/app/perfil', '/app/admin']

export function isBasePlan(
  membership: { organizationBasePlan?: boolean } | null | undefined,
): boolean {
  return membership?.organizationBasePlan === true
}

export function isPathOnBasePlan(pathname: string): boolean {
  return BASE_PLAN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}

/** Seções de Configurações → Organização que só servem ao Comercial. */
export const BASE_PLAN_HIDDEN_CONFIG_VIEWS: readonly string[] = ['fila', 'integracoes']
