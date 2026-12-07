// Regras de exibição das comissões (web e PWA) — lógica pura, sem React.

import type { CommissionItem, CommissionStatus } from './commissions-api'

export interface CommissionActions {
  /** Confirmar o % (só quando já tem %). */
  confirm: boolean
  /** Marcar como paga — ou recebida, na Representação (precisa ter valor). */
  pay: boolean
  /** Voltar uma paga (recebida) para confirmada. */
  undoPay: boolean
  /** Editar % e data prevista. */
  edit: boolean
  /** Informar só o % — o Supervisor, na comissão dele, até o Dono confirmar. */
  editPercent: boolean
}

const NONE: CommissionActions = {
  confirm: false,
  pay: false,
  undoPay: false,
  edit: false,
  editPercent: false,
}

/** Quem está olhando a comissão. */
export interface CommissionViewer {
  /** Visão da equipe (o Dono ou o Supervisor) ou da rede (o Master). */
  canManage: boolean
  /** O Dono: cuida da comissão da Representação. */
  isOwner: boolean
  userId: string | null
}

function fullActions(item: CommissionItem): CommissionActions {
  return {
    confirm: item.status === 'ESTIMATED' && item.percent !== null,
    pay: item.status !== 'PAID' && item.amountCents !== null,
    undoPay: item.status === 'PAID',
    edit: item.status !== 'PAID',
    editPercent: false,
  }
}

/** O que dá pra fazer na comissão:
 * - na visão da equipe ou da rede: tudo;
 * - o Dono, na da Representação: tudo (marca como recebida);
 * - o Supervisor, na comissão dele: só informar o %, enquanto não confirmada
 *   (o Dono confirma, remarca e paga);
 * - o Vendedor só vê. */
export function commissionActions(
  item: CommissionItem,
  viewer: CommissionViewer,
): CommissionActions {
  if (viewer.canManage) return fullActions(item)
  if (item.kind === 'REPRESENTATION' && viewer.isOwner) return fullActions(item)
  if (
    item.kind === 'SUPERVISOR' &&
    viewer.userId !== null &&
    item.beneficiaryUserId === viewer.userId &&
    item.status === 'ESTIMATED'
  ) {
    return { ...NONE, editPercent: true }
  }
  return NONE
}

/** Quem recebe: o Supervisor ou o vendedor; na Representação, null. */
export function commissionRecipient(
  item: Pick<CommissionItem, 'kind' | 'beneficiaryName' | 'sellerName'>,
): string | null {
  if (item.kind === 'REPRESENTATION') return null
  return item.beneficiaryName ?? item.sellerName
}

/** "Porto · Grupo 1234", ou "Cota 2" quando a ficha não tem esses dados. */
export function quotaDescription(
  item: Pick<CommissionItem, 'quotaLabel' | 'quotaPosition'>,
): string {
  return item.quotaLabel ?? `Cota ${item.quotaPosition + 1}`
}

/** 1.5 → "1,5%". */
export function formatPercent(value: number): string {
  return `${String(Math.round(value * 100) / 100).replace('.', ',')}%`
}

const STATUS_ORDER: Record<CommissionStatus, number> = { ESTIMATED: 0, CONFIRMED: 0, PAID: 1 }

/** Não pagas primeiro (pela data prevista), depois as pagas (mais recentes primeiro). */
export function sortCommissions<T extends CommissionItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    if (byStatus !== 0) return byStatus
    const byDate = a.expectedPayDate.localeCompare(b.expectedPayDate)
    if (byDate !== 0) return a.status === 'PAID' ? -byDate : byDate
    return a.leadName.localeCompare(b.leadName, 'pt-BR') || a.quotaPosition - b.quotaPosition
  })
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

/** '2026-11' → 'novembro de 2026'. */
export function monthLabel(month: string): string {
  const [year, index] = month.split('-').map(Number)
  const name = index ? MONTHS[index - 1] : undefined
  return year && name ? `${name} de ${year}` : month
}

/** Meses pro filtro: `ahead` à frente e `back` pra trás do mês de `now`, do
 * mais novo pro mais antigo. */
export function monthOptions(now: Date, back = 6, ahead = 2): string[] {
  const options: string[] = []
  for (let offset = ahead; offset >= -back; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1)
    options.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }
  return options
}
