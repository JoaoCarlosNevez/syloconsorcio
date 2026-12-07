// Comissões no celular (/m/comissoes): o período escolhido nas fichas,
// o agrupamento por sexta prevista e os textos de cada linha. Tudo aqui é
// previsão. Cada cota ganha gera até três níveis (ver lib/commissions-api.ts):
// a do vendedor (o Dono ou o Supervisor confirma), a do Supervisor (ele informa
// o %, o Dono confirma) e a da Representação (do Dono, a receber).

import type { MembershipSummary } from '../hooks/useOrganization'
import type { CommissionItem, CommissionStatus, NetworkCommissionItem } from './commissions-api'
import { formatMoney } from './mobile'

const TIME_ZONE = 'America/Sao_Paulo'

/** minhas: as do usuário · equipe: a Representação (Dono e Supervisor) ·
 * rede: todas as Representações do Master. */
export type CommissionView = 'minhas' | 'equipe' | 'rede'

/** Visão da aba. O Master só tem a da rede (a organização Master não vende).
 * O Dono e o Supervisor (commission.manage): a escolhida na tela; sem
 * escolha, a do link — o push de sexta abre com ?visao=equipe. O resto, as
 * próprias. */
export function resolveCommissionView(
  chosen: CommissionView | null,
  linkParam: string | null,
  access: { canManage: boolean; isMaster: boolean },
): CommissionView {
  if (access.isMaster) return 'rede'
  if (!access.canManage) return 'minhas'
  const view = chosen ?? (linkParam === 'equipe' ? 'equipe' : 'minhas')
  return view === 'rede' ? 'minhas' : view
}

/** Período da lista: "em aberto" (não pagas + pagas recentes) ou um mês. */
export type CommissionPeriod = 'aberto' | 'mes' | 'mesPassado'

/** 'YYYY-MM' do dia `now` no fuso de Brasília. */
export function monthKey(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  return `${year}-${month}`
}

/** '2026-01' → '2025-12'. */
export function previousMonthKey(key: string): string {
  const [year = 1970, month = 1] = key.split('-').map(Number)
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`
}

/** '2026-11' → 'Novembro'. */
export function monthName(key: string): string {
  const [year = 1970, month = 1] = key.split('-').map(Number)
  const name = new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString('pt-BR', {
    month: 'long',
    timeZone: 'UTC',
  })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** O `month` da API pro período (undefined = em aberto). */
export function periodMonth(period: CommissionPeriod, now: Date): string | undefined {
  if (period === 'aberto') return undefined
  const current = monthKey(now)
  return period === 'mes' ? current : previousMonthKey(current)
}

export interface CommissionDay {
  date: string
  items: CommissionItem[]
  /** Soma das que já têm valor (as sem % ficam de fora). */
  totalCents: number
}

/** Não pagas agrupadas pela sexta prevista (mais cedo primeiro) e as pagas
 * por último, mais recentes primeiro. */
export function groupCommissions(items: CommissionItem[]): {
  open: CommissionDay[]
  paid: CommissionItem[]
} {
  const byDate = new Map<string, CommissionItem[]>()
  const paid: CommissionItem[] = []
  for (const item of items) {
    if (item.status === 'PAID') {
      paid.push(item)
      continue
    }
    const list = byDate.get(item.expectedPayDate) ?? []
    list.push(item)
    byDate.set(item.expectedPayDate, list)
  }
  const open = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({
      date,
      items: list,
      totalCents: list.reduce((sum, item) => sum + (item.amountCents ?? 0), 0),
    }))
  paid.sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
  return { open, paid }
}

/** "1,5%" — até duas casas. */
export function formatCommissionPercent(percent: number): string {
  return `${percent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
}

/** Comissão da rede do Master (traz a Representação). */
export function isNetworkItem(
  item: CommissionItem | NetworkCommissionItem,
): item is NetworkCommissionItem {
  return 'organizationName' in item
}

/** Linha de baixo de cada comissão: (Representação), cota, crédito e %. */
export function commissionDetail(item: CommissionItem | NetworkCommissionItem): string {
  const parts = [
    ...(isNetworkItem(item) ? [item.organizationName] : []),
    item.quotaLabel ?? `Cota ${item.quotaPosition + 1}`,
    `crédito ${formatMoney(item.creditCents)}`,
  ]
  if (item.percent !== null) parts.push(formatCommissionPercent(item.percent))
  return parts.join(' · ')
}

/** Valor da comissão ("Falta o %" quando ainda não tem; "Falta o seu %"
 * quando quem tem de informar é quem está vendo — o Supervisor). */
export function commissionAmount(
  item: Pick<CommissionItem, 'amountCents'>,
  ownPercent = false,
): string {
  if (item.amountCents !== null) return formatMoney(item.amountCents)
  return ownPercent ? 'Falta o seu %' : 'Falta o %'
}

/** Quem recebe e de qual venda: o vendedor na dele; o Supervisor e a
 * Representação dizem de quem foi a venda. */
export function commissionPeople(
  item: Pick<CommissionItem, 'kind' | 'sellerName' | 'beneficiaryName'>,
  showBeneficiary: boolean,
): string | null {
  if (item.kind === 'SELLER') return showBeneficiary ? item.sellerName : null
  const sale = `venda de ${item.sellerName}`
  if (item.kind === 'SUPERVISOR' && showBeneficiary && item.beneficiaryName) {
    return `${item.beneficiaryName} · ${sale}`
  }
  return sale
}

/** O que quem está vendo faz numa comissão:
 *  full     o Dono e o Master: %, data, confirmar e pagar/receber
 *           (o Supervisor também, nas de vendedor do time dele);
 *  percent  o Supervisor na própria comissão de Supervisor, ainda estimativa:
 *           só o %;
 *  locked   a do Supervisor já confirmada: só o Dono muda;
 *  form     o vendedor: o % fica na ficha de adesão. */
export type CommissionAccess = 'full' | 'percent' | 'locked' | 'form'

export function commissionAccess(
  item: Pick<CommissionItem, 'kind' | 'status'>,
  viewer: {
    role: MembershipSummary['role'] | null
    canManage: boolean
    isMaster: boolean
  },
): CommissionAccess {
  if (viewer.isMaster || viewer.role === 'ADMIN') return 'full'
  if (item.kind === 'SUPERVISOR') return item.status === 'ESTIMATED' ? 'percent' : 'locked'
  if (item.kind === 'SELLER' && viewer.canManage) return 'full'
  return 'form'
}

/** Próximo passo pra cada status. Na Representação o PAID é "Recebida"
 * (dinheiro a receber da administradora). */
export function nextStatusActions(
  status: CommissionStatus,
  kind: CommissionItem['kind'] = 'SELLER',
): { status: CommissionStatus; label: string; done: string; primary: boolean }[] {
  const received = kind === 'REPRESENTATION'
  if (status === 'ESTIMATED') {
    return [{ status: 'CONFIRMED', label: 'Confirmar', done: 'Comissão confirmada', primary: true }]
  }
  if (status === 'CONFIRMED') {
    return [
      received
        ? {
            status: 'PAID',
            label: 'Marcar como recebida',
            done: 'Comissão recebida',
            primary: true,
          }
        : { status: 'PAID', label: 'Marcar como paga', done: 'Comissão paga', primary: true },
      {
        status: 'ESTIMATED',
        label: 'Voltar pra prevista',
        done: 'Comissão voltou pra prevista',
        primary: false,
      },
    ]
  }
  return [
    {
      status: 'CONFIRMED',
      label: received ? 'Desfazer recebimento' : 'Desfazer pagamento',
      done: received ? 'Recebimento desfeito' : 'Pagamento desfeito',
      primary: false,
    },
  ]
}

/** Título da seção das pagas: "Recebidas" se só tiver da Representação. */
export function paidSectionTitle(items: Pick<CommissionItem, 'kind'>[]): string {
  const representation = items.filter((item) => item.kind === 'REPRESENTATION').length
  if (representation === 0) return 'Pagas'
  return representation === items.length ? 'Recebidas' : 'Pagas e recebidas'
}

/** Aviso das comissões sem %: diz onde cada uma se preenche. */
export function missingPercentNote(
  items: Pick<CommissionItem, 'kind' | 'percent' | 'status'>[],
  access: (item: Pick<CommissionItem, 'kind' | 'status'>) => CommissionAccess,
): string | null {
  const missing = items.filter((item) => item.percent === null)
  if (missing.length === 0) return null
  const own = missing.filter((item) => access(item) === 'percent').length
  const onForm = missing.filter((item) => item.kind === 'SELLER').length
  const count = (n: number) => (n === 1 ? '1 comissão' : `${n} comissões`)
  if (own === missing.length) {
    return own === 1
      ? 'Falta o seu % em 1 comissão de Supervisor — toque nela pra informar.'
      : `Falta o seu % em ${own} comissões de Supervisor — toque nelas pra informar.`
  }
  if (onForm === missing.length) {
    return `${count(missing.length)} sem o % — o do vendedor se preenche na ficha de adesão.`
  }
  return `${count(missing.length)} sem o % — o do vendedor se preenche na ficha de adesão; o do Supervisor e o da Representação, tocando na comissão.`
}

/** Crédito da cota pra estimar a comissão: o valor do bem da cota na ficha;
 * vazio, o crédito do lead dividido pelas cotas (igual ao backend). */
export function quotaCreditCents(
  assetValueCents: number,
  leadValueCents: number | null,
  quotaCount: number,
): number {
  if (assetValueCents > 0) return assetValueCents
  if (!leadValueCents || quotaCount < 1) return 0
  return Math.round(leadValueCents / quotaCount)
}

/** Comissão estimada em centavos (null sem % ou sem crédito). */
export function estimateCommissionCents(
  percent: number | null,
  creditCents: number,
): number | null {
  if (percent === null || creditCents <= 0) return null
  return Math.round((creditCents * percent) / 100)
}
