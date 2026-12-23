// Chamadas HTTP de comissões — espelha apps/api/src/routes/commissions.route.ts.
//
// Uma comissão por cota da ficha de adesão, criada quando o lead é marcado
// como Ganho. A data de pagamento é uma PREVISÃO (normalmente a sexta-feira
// seguinte ao Ganho) e o valor é estimado (% × crédito da cota) — a UI deve
// deixar isso claro. O Dono e o Supervisor (`commission.manage`) confirmam
// o %, ajustam a data e marcam como paga.

import type { MembershipSummary } from '../hooks/useOrganization'
import { apiClient } from './api-client'
import { mobileProfile } from './mobile-profile'

export type CommissionStatus = 'ESTIMATED' | 'CONFIRMED' | 'PAID'

/** Nível da comissão de uma cota ganha:
 * - SELLER: do vendedor (o % mora na ficha de adesão);
 * - SUPERVISOR: do Supervisor do vendedor (ele informa o %, o Dono confirma e paga);
 * - REPRESENTATION: da Representação, do Dono — dinheiro A RECEBER da
 *   administradora (PAID = "Recebida"). */
export type CommissionKind = 'SELLER' | 'SUPERVISOR' | 'REPRESENTATION'

export interface CommissionItem {
  id: string
  kind: CommissionKind
  /** Quem recebe; null na REPRESENTATION. */
  beneficiaryUserId: string | null
  beneficiaryName: string | null
  /** Lead do Comercial que foi ganho. */
  leadId: string
  leadName: string
  /** Posição da cota na ficha (0-based). */
  quotaPosition: number
  /** Ex: "Porto · Grupo 1234"; null quando a ficha não tem esses dados. */
  quotaLabel: string | null
  /** O vendedor DA VENDA (em todos os níveis). */
  sellerUserId: string
  sellerName: string
  creditCents: number
  /** null = o vendedor ainda não informou o %. */
  percent: number | null
  /** null quando falta o %. */
  amountCents: number | null
  /** Sexta prevista para o pagamento, 'YYYY-MM-DD'. */
  expectedPayDate: string
  status: CommissionStatus
  wonAt: string
  confirmedAt: string | null
  paidAt: string | null
}

export interface CommissionTotals {
  /** Soma das ESTIMATED que têm valor. */
  estimatedCents: number
  /** Soma das CONFIRMED. */
  confirmedCents: number
  /** Soma das PAID no período. */
  paidCents: number
  /** Próxima sexta (YYYY-MM-DD), a partir de hoje inclusive. */
  nextPayDate: string
  /** Não pagas com expectedPayDate ≤ nextPayDate. */
  nextPayDateCents: number
  /** Comissões sem %. */
  missingPercentCount: number
}

export interface CommissionList {
  items: CommissionItem[]
  totals: CommissionTotals
}

/** Vendedor que o usuário pode ver (o Supervisor, só o time dele). */
export interface CommissionSeller {
  id: string
  name: string
}

/** Resposta de GET /commissions (visão da equipe): traz também os vendedores
 * pro filtro (independem dos filtros). */
export interface TeamCommissionList extends CommissionList {
  sellers: CommissionSeller[]
}

/** Representação da rede do Master. */
export interface CommissionOrganization {
  id: string
  name: string
}

/** Comissão vista pelo Master: diz de qual Representação é. */
export interface NetworkCommissionItem extends CommissionItem {
  organizationId: string
  organizationName: string
}

/** Resposta de GET /commissions/network (Master). `sellers` e `organizations`
 * pros filtros, independem dos filtros. */
export interface NetworkCommissionList {
  items: NetworkCommissionItem[]
  totals: CommissionTotals
  sellers: CommissionSeller[]
  organizations: CommissionOrganization[]
}

export interface CommissionFilters {
  /** 'YYYY-MM' — filtra pela data prevista de pagamento. */
  month?: string
  sellerUserId?: string
  status?: CommissionStatus
}

export interface NetworkCommissionFilters extends CommissionFilters {
  /** Representação da rede (não confundir com a org MASTER ativa do header). */
  organizationId?: string
}

export interface UpdateCommissionPayload {
  percent?: number
  expectedPayDate?: string
  status?: CommissionStatus
}

export const COMMISSION_MANAGE_PERMISSION = 'commission.manage'

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  ESTIMATED: 'Prevista',
  CONFIRMED: 'Confirmada',
  PAID: 'Paga',
}

export const COMMISSION_KIND_LABELS: Record<CommissionKind, string> = {
  SELLER: 'Vendedor',
  SUPERVISOR: 'Supervisor',
  REPRESENTATION: 'Representação',
}

/** Rótulo do status: na REPRESENTATION o PAID é "Recebida" (é a receber). */
export function commissionStatusLabel(item: Pick<CommissionItem, 'kind' | 'status'>): string {
  if (item.kind === 'REPRESENTATION' && item.status === 'PAID') return 'Recebida'
  return COMMISSION_STATUS_LABELS[item.status]
}

type ProfileFields = Pick<MembershipSummary, 'organizationType' | 'role' | 'permissions'>

/** Quem tem a aba de comissões (web e /m), pelo perfil do app do celular:
 * Vendedor, Dono e Supervisor sim; Administrativo, Master e Diretoria não.
 * Sem membership (carregando) mostra, pra o menu não piscar. */
export function showsCommissionsTab(membership: ProfileFields | null | undefined): boolean {
  const profile = mobileProfile(membership ?? null)
  return profile !== 'adm' && profile !== 'master'
}

/** Master (organização MASTER / network.read): vê e gerencia as comissões das
 * Representações da rede (GET /commissions/network + PATCH com o header da
 * org MASTER). Não tem "minhas comissões". */
export function canManageNetworkCommissions(membership: ProfileFields | null | undefined): boolean {
  return membership ? mobileProfile(membership) === 'master' : false
}

/** Dono e Supervisor: veem a equipe, confirmam o %, marcam como paga. */
export function canManageCommissions(
  membership: Pick<MembershipSummary, 'permissions'> | null | undefined,
): boolean {
  return membership?.permissions.includes(COMMISSION_MANAGE_PERMISSION) ?? false
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const

/** '2026-12-04' → 'sex, 04/12'. Data pura (sem fuso). */
export function formatPayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${weekday}, ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
}

/** Mês corrente em 'YYYY-MM' (fuso do navegador). */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

/** Comissões do usuário logado. Sem mês: não pagas + pagas dos últimos 60 dias. */
export function listMyCommissions(organizationId: string, month?: string): Promise<CommissionList> {
  return apiClient.get<CommissionList>(`/commissions/mine${query({ month })}`, { organizationId })
}

/** Comissões da organização (exige `commission.manage`). */
export function listCommissions(
  organizationId: string,
  filters: CommissionFilters = {},
): Promise<TeamCommissionList> {
  return apiClient.get<TeamCommissionList>(
    `/commissions${query({ month: filters.month, sellerUserId: filters.sellerUserId, status: filters.status })}`,
    { organizationId },
  )
}

/** Comissões das Representações da rede (Master; `organizationId` do 1º
 * argumento é a org MASTER ativa). Representação fora da rede → items []. */
export function listNetworkCommissions(
  organizationId: string,
  filters: NetworkCommissionFilters = {},
): Promise<NetworkCommissionList> {
  return apiClient.get<NetworkCommissionList>(
    `/commissions/network${query({
      month: filters.month,
      organizationId: filters.organizationId,
      sellerUserId: filters.sellerUserId,
      status: filters.status,
    })}`,
    { organizationId },
  )
}

/** Confirma/paga/ajusta. Dono e Supervisor mandam a org da comissão; o Master,
 * a org MASTER ativa. Mudar o % aqui também muda o da cota na ficha. */
export function updateCommission(
  organizationId: string,
  id: string,
  payload: UpdateCommissionPayload,
): Promise<CommissionItem> {
  return apiClient.patch<CommissionItem>(`/commissions/${id}`, payload, { organizationId })
}
