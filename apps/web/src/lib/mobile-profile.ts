// Perfil do app do celular (/m) — decide as abas e o início de cada um a
// partir da membership ativa (tipo da organização + permissions, nunca só o
// role, igual ao backend):
//
//   master   Diretoria e Master (network.read): Rede, Tarefas, Comissões (da rede), Chat
//   gestao   Dono e Supervisor (reports.read): Painel, Leads, Tarefas, Comissões, Chat
//   adm      Administrativo (backoffice): ADM/Pós-venda, Funis, Tarefas, Chat
//   vendedor o resto: Hoje, Leads, Tarefas, Comissões, Chat
//
// Todos terminam com a aba Perfil (meta, dados, foto, senha e sair). Avisos
// não é aba: é o sino no topo do início, e a contagem de não lidos aparece
// também na aba de início (ver MobileLayout).

import type { MembershipSummary } from '../hooks/useOrganization'

export type MobileProfile = 'master' | 'gestao' | 'adm' | 'vendedor'

export function mobileProfile(
  membership: Pick<MembershipSummary, 'organizationType' | 'role' | 'permissions'> | null,
): MobileProfile {
  if (!membership) return 'vendedor'
  if (
    membership.organizationType === 'MASTER' ||
    membership.organizationType === 'INCORPORADORA' ||
    membership.permissions.includes('network.read')
  ) {
    return 'master'
  }
  if (membership.permissions.includes('reports.read')) return 'gestao'
  if (membership.role === 'BACKOFFICE') return 'adm'
  return 'vendedor'
}

/** Pode trocar o responsável do lead (Dono, Supervisor, ADM). */
export function canAssignLeads(membership: Pick<MembershipSummary, 'permissions'> | null): boolean {
  return membership?.permissions.includes('lead.assign') ?? false
}

export type MobileTabKey = 'inicio' | 'leads' | 'tarefas' | 'comissoes' | 'chat' | 'perfil'

export interface MobileTab {
  key: MobileTabKey
  to: string
  label: string
}

const TABS: Record<MobileProfile, MobileTab[]> = {
  vendedor: [
    { key: 'inicio', to: '/m', label: 'Hoje' },
    { key: 'leads', to: '/m/leads', label: 'Leads' },
    { key: 'tarefas', to: '/m/tarefas', label: 'Tarefas' },
    { key: 'comissoes', to: '/m/comissoes', label: 'Comissões' },
    { key: 'chat', to: '/m/chat', label: 'Chat' },
  ],
  gestao: [
    { key: 'inicio', to: '/m', label: 'Painel' },
    { key: 'leads', to: '/m/leads', label: 'Leads' },
    { key: 'tarefas', to: '/m/tarefas', label: 'Tarefas' },
    { key: 'comissoes', to: '/m/comissoes', label: 'Comissões' },
    { key: 'chat', to: '/m/chat', label: 'Chat' },
  ],
  adm: [
    { key: 'inicio', to: '/m', label: 'Hoje' },
    { key: 'leads', to: '/m/leads', label: 'Funis' },
    { key: 'tarefas', to: '/m/tarefas', label: 'Tarefas' },
    { key: 'chat', to: '/m/chat', label: 'Chat' },
  ],
  master: [
    { key: 'inicio', to: '/m', label: 'Rede' },
    { key: 'tarefas', to: '/m/tarefas', label: 'Tarefas' },
    { key: 'comissoes', to: '/m/comissoes', label: 'Comissões' },
    { key: 'chat', to: '/m/chat', label: 'Chat' },
  ],
}

const PROFILE_TAB: MobileTab = { key: 'perfil', to: '/m/perfil', label: 'Perfil' }

export function mobileTabs(profile: MobileProfile): MobileTab[] {
  return [...TABS[profile], PROFILE_TAB]
}

/** Mostra a meta de vendas no perfil: o Administrativo não vende e a Master
 * acompanha a rede, não uma meta própria. */
export function showsSalesGoal(profile: MobileProfile): boolean {
  return profile === 'vendedor' || profile === 'gestao'
}

/** Dias inteiros desde `iso` (0 = hoje). */
export function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000))
}

/** Percentual com no máximo uma casa ("—" sem valor). */
export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}
