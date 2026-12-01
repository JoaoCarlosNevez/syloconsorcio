// Comissões do vendedor — uma por cota vendida.
//
// Ciclo de vida:
//   - nascem no Ganho do lead do Comercial (ou de um funil de vendas extra),
//     uma por cota da ficha de adesão — sem ficha, uma só com o valor do lead
//     (syncLeadCommissions, chamado pelo UpdateLeadUseCase). Leads ganhos
//     antes desta feature não ganham comissão retroativa: a ficha só
//     sincroniza comissões que já existem;
//   - o % mora na cota da ficha: o vendedor preenche, e salvar a ficha depois
//     do Ganho atualiza as comissões que não foram pagas. Depois de
//     confirmada, só quem tem commission.manage (Dono/Supervisor) muda o %;
//   - Dono/Supervisor confirmam, remarcam a previsão e marcam como paga
//     (UpdateCommissionUseCase) — mudar o % ali também grava na ficha;
//   - reabrir o lead (tirar o Ganho) apaga as não pagas.
//
// Valor = % × crédito da cota (assetValueCents; vazio = valor do lead ÷
// número de cotas). A data de pagamento é sempre uma PREVISÃO: a primeira
// sexta depois do Ganho (ver commission-dates.ts).

import { AuthorizationError, Permission, Role, ValidationError } from '@sylocrm/domain'
import type { MembershipContext } from '../auth/auth-context'
import type {
  CommissionChanges,
  CommissionRecord,
  CommissionSeller,
  CommissionStatus,
  ICommissionRepository,
  NewCommission,
} from '../ports/commission.repository'
import type { AdhesionQuotaFields } from '../ports/lead-adhesion.repository'
import type { LeadRecord } from '../ports/lead.repository'
import type { IMembershipRepository } from '../ports/membership.repository'
import type { INotificationRepository } from '../ports/notification.repository'
import type { UseCase } from '../ports/use-case'
import {
  brasiliaClock,
  brasiliaToday,
  expectedPayDateFor,
  monthRange,
  nextPayDate,
} from './commission-dates'

/** Comissão como a API devolve (CommissionItem do contrato). */
export interface CommissionView {
  id: string
  leadId: string
  leadName: string
  quotaPosition: number
  quotaLabel: string | null
  sellerUserId: string
  sellerName: string
  creditCents: number
  percent: number | null
  amountCents: number | null
  expectedPayDate: string
  status: CommissionStatus
  wonAt: Date
  confirmedAt: Date | null
  paidAt: Date | null
}

export interface CommissionTotals {
  estimatedCents: number
  confirmedCents: number
  paidCents: number
  nextPayDate: string
  nextPayDateCents: number
  missingPercentCount: number
}

export interface CommissionList {
  items: CommissionView[]
  totals: CommissionTotals
  /** Só na visão da equipe: os vendedores que o usuário pode filtrar — Dono
   * (ou Supervisor sem time): membros ativos + quem já tem comissão na org;
   * Supervisor com time: o time e ele mesmo. Não depende dos filtros. */
  sellers?: CommissionSeller[]
}

/** Sem mês, a lista mostra as pagas destes últimos dias. */
export const RECENT_PAID_DAYS = 60

export function commissionAmountCents(creditCents: number, percent: number | null): number | null {
  return percent === null ? null : Math.round((creditCents * percent) / 100)
}

export function canManageCommissions(membership: MembershipContext): boolean {
  return membership.permissions.includes(Permission.COMMISSION_MANAGE)
}

/** "Porto · Grupo 1234" — null se a cota não tem administradora nem grupo. */
function quotaLabel(record: CommissionRecord): string | null {
  const parts = [
    record.quotaAdministrator,
    record.quotaGroupCode ? `Grupo ${record.quotaGroupCode}` : null,
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : null
}

export function toCommissionView(record: CommissionRecord): CommissionView {
  return {
    id: record.id,
    leadId: record.leadId,
    leadName: record.leadName,
    quotaPosition: record.quotaPosition,
    quotaLabel: quotaLabel(record),
    sellerUserId: record.sellerUserId,
    sellerName: record.sellerName,
    creditCents: record.creditCents,
    percent: record.percent,
    amountCents: commissionAmountCents(record.creditCents, record.percent),
    expectedPayDate: record.expectedPayDate,
    status: record.status,
    wonAt: record.wonAt,
    confirmedAt: record.confirmedAt,
    paidAt: record.paidAt,
  }
}

export function summarizeCommissions(
  items: readonly CommissionView[],
  now: Date,
): CommissionTotals {
  const payDate = nextPayDate(now)
  const totals: CommissionTotals = {
    estimatedCents: 0,
    confirmedCents: 0,
    paidCents: 0,
    nextPayDate: payDate,
    nextPayDateCents: 0,
    missingPercentCount: 0,
  }
  for (const item of items) {
    if (item.amountCents === null) {
      totals.missingPercentCount++
      continue
    }
    if (item.status === 'ESTIMATED') totals.estimatedCents += item.amountCents
    if (item.status === 'CONFIRMED') totals.confirmedCents += item.amountCents
    if (item.status === 'PAID') totals.paidCents += item.amountCents
    if (item.status !== 'PAID' && item.expectedPayDate <= payDate) {
      totals.nextPayDateCents += item.amountCents
    }
  }
  return totals
}

// ── Nascimento e sincronização com a ficha ──────────────────────────────────

export interface SyncLeadCommissionsInput {
  /** Lead do Comercial, já ganho (wonAt preenchido). */
  lead: LeadRecord
  /** Cotas da ficha, na ordem (vazio = sem ficha). */
  quotas: readonly AdhesionQuotaFields[]
  /** Vendedor da ficha (null = cai no responsável do lead). */
  adhesionSellerUserId: string | null
  /** Último recurso quando o lead não tem vendedor nem responsável. */
  fallbackSellerUserId: string
  /** 'create' no Ganho; 'update' quando a ficha é salva depois dele. */
  mode: 'create' | 'update'
}

/** Cria (no Ganho) ou atualiza (ficha salva depois do Ganho) as comissões do
 * lead — uma por cota. As pagas nunca mudam; cota removida da ficha apaga a
 * comissão só se ainda for estimativa. */
export async function syncLeadCommissions(
  repository: ICommissionRepository,
  input: SyncLeadCommissionsInput,
): Promise<void> {
  const { lead } = input
  if (!lead.wonAt) return
  const existing = await repository.listByLead(lead.id)
  // Ficha salva num lead ganho antes da feature (ou num card do ADM): nada.
  if (input.mode === 'update' && existing.length === 0) return

  const slots: (AdhesionQuotaFields | null)[] = input.quotas.length > 0 ? [...input.quotas] : [null]
  const sellerUserId =
    input.adhesionSellerUserId ?? lead.assignedUserId ?? input.fallbackSellerUserId
  const byPosition = new Map(existing.map((commission) => [commission.quotaPosition, commission]))

  const toCreate: NewCommission[] = []
  for (const [position, quota] of slots.entries()) {
    const creditCents = quota?.assetValueCents ?? Math.round(lead.valueCents / slots.length)
    const percent = quota?.commissionPercent ?? null
    const current = byPosition.get(position)
    if (!current) {
      toCreate.push({
        organizationId: lead.organizationId,
        leadId: lead.id,
        quotaPosition: position,
        sellerUserId,
        creditCents,
        percent,
        expectedPayDate: expectedPayDateFor(lead.wonAt),
        wonAt: lead.wonAt,
      })
      continue
    }
    if (current.status === 'PAID') continue
    const changes: CommissionChanges = {}
    if (current.creditCents !== creditCents) changes.creditCents = creditCents
    if (current.percent !== percent) changes.percent = percent
    if (current.sellerUserId !== sellerUserId) changes.sellerUserId = sellerUserId
    // Confirmada sem % não existe: apagar o % volta pra estimativa.
    if (percent === null && current.status === 'CONFIRMED') {
      changes.status = 'ESTIMATED'
      changes.confirmedAt = null
      changes.confirmedByUserId = null
    }
    if (Object.keys(changes).length > 0) {
      await repository.update(current.id, current.organizationId, changes)
    }
  }
  if (toCreate.length > 0) await repository.createMany(toCreate)

  const removed = existing
    .filter((commission) => commission.quotaPosition >= slots.length)
    .map((commission) => commission.quotaPosition)
  if (removed.length > 0) await repository.deleteUnpaid(lead.id, removed)
}

/** Regra do vendedor na ficha: depois que a comissão da cota foi confirmada
 * (ou paga), só Dono/Supervisor mudam o %. Quem não pode e reenviou o mesmo
 * valor que estava na ficha fica com o % da comissão (é o que vale). */
export function applyCommissionPercentRule(
  quotas: readonly AdhesionQuotaFields[],
  previousQuotas: readonly AdhesionQuotaFields[],
  commissions: readonly CommissionRecord[],
  membership: MembershipContext,
): AdhesionQuotaFields[] {
  if (commissions.length === 0 || canManageCommissions(membership)) return [...quotas]
  const byPosition = new Map(
    commissions.map((commission) => [commission.quotaPosition, commission]),
  )
  return quotas.map((quota, position) => {
    const commission = byPosition.get(position)
    if (!commission || commission.status === 'ESTIMATED') return quota
    const previous = previousQuotas[position]?.commissionPercent ?? null
    if (quota.commissionPercent !== previous && quota.commissionPercent !== commission.percent) {
      throw new AuthorizationError(
        `A comissão da cota ${position + 1} já foi confirmada — só o Dono ou o Supervisor podem alterar o %.`,
      )
    }
    return { ...quota, commissionPercent: commission.percent }
  })
}

// ── Listagem ────────────────────────────────────────────────────────────────

export interface ListCommissionsInput {
  userId: string
  membership: MembershipContext
  /** 'mine' = do usuário; 'team' = da organização (commission.manage). */
  scope: 'mine' | 'team'
  /** 'YYYY-MM' — filtra pela previsão de pagamento. */
  month?: string
  sellerUserId?: string
  status?: CommissionStatus
  now?: Date
}

/** Vendedores que o gestor enxerga: Supervisor com time vê o time e as
 * dele (mesma regra de lead-scope.ts); sem time, a organização toda. */
function teamSellerIds(membership: MembershipContext, userId: string): string[] | undefined {
  if (membership.teamUserIds && membership.teamUserIds.length > 0) {
    return [...membership.teamUserIds, userId]
  }
  return undefined
}

export class ListCommissionsUseCase implements UseCase<ListCommissionsInput, CommissionList> {
  constructor(
    private readonly repository: ICommissionRepository,
    /** Pra lista de vendedores da visão da equipe. */
    private readonly membershipRepository: IMembershipRepository | null = null,
  ) {}

  /** Vendedores que o gestor pode filtrar, por nome. */
  private async visibleSellers(
    membership: MembershipContext,
    userId: string,
  ): Promise<CommissionSeller[]> {
    const [members, withCommission] = await Promise.all([
      this.membershipRepository?.findActiveByOrganizationId(membership.organizationId) ?? [],
      this.repository.listSellers(membership.organizationId),
    ])
    const byId = new Map<string, string>()
    for (const seller of withCommission) byId.set(seller.id, seller.name)
    for (const member of members) {
      if (member.status === 'ACTIVE') byId.set(member.userId, member.name ?? member.email)
    }
    const visible = teamSellerIds(membership, userId)
    return [...byId]
      .filter(([id]) => !visible || visible.includes(id))
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }

  async execute(input: ListCommissionsInput): Promise<CommissionList> {
    const now = input.now ?? new Date()
    if (input.month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) {
      throw new ValidationError([{ field: 'month', message: 'Mês inválido (use AAAA-MM).' }])
    }

    let sellerUserIds: string[] | undefined
    if (input.scope === 'mine') {
      sellerUserIds = [input.userId]
    } else {
      if (!canManageCommissions(input.membership)) {
        throw new AuthorizationError('Você não tem permissão para ver as comissões da equipe.')
      }
      const visible = teamSellerIds(input.membership, input.userId)
      if (input.sellerUserId) {
        if (visible && !visible.includes(input.sellerUserId)) {
          return {
            items: [],
            totals: summarizeCommissions([], now),
            sellers: await this.visibleSellers(input.membership, input.userId),
          }
        }
        sellerUserIds = [input.sellerUserId]
      } else {
        sellerUserIds = visible
      }
    }

    const range = input.month ? monthRange(input.month) : null
    const records = await this.repository.list({
      organizationId: input.membership.organizationId,
      sellerUserIds,
      status: input.status,
      payDateFrom: range?.from,
      payDateTo: range?.to,
      unpaidOrPaidSince: range
        ? undefined
        : new Date(now.getTime() - RECENT_PAID_DAYS * 24 * 60 * 60 * 1000),
    })
    const items = records.map(toCommissionView)
    const list: CommissionList = { items, totals: summarizeCommissions(items, now) }
    if (input.scope === 'team') {
      list.sellers = await this.visibleSellers(input.membership, input.userId)
    }
    return list
  }
}

// ── Gestão (confirmar, remarcar, pagar) ─────────────────────────────────────

export interface UpdateCommissionInput {
  id: string
  userId: string
  membership: MembershipContext
  percent?: number
  expectedPayDate?: string
  status?: CommissionStatus
  now?: Date
}

function isValidPercent(value: number): boolean {
  return value > 0 && value <= 100 && Math.round(value * 100) === value * 100
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export class UpdateCommissionUseCase
  implements UseCase<UpdateCommissionInput, CommissionView | null>
{
  constructor(private readonly repository: ICommissionRepository) {}

  /** null quando a comissão não existe ou está fora da visão do gestor. */
  async execute(input: UpdateCommissionInput): Promise<CommissionView | null> {
    if (!canManageCommissions(input.membership)) {
      throw new AuthorizationError('Só o Dono ou o Supervisor podem alterar comissões.')
    }
    if (input.percent !== undefined && !isValidPercent(input.percent)) {
      throw new ValidationError([
        { field: 'percent', message: 'O % precisa ser maior que 0 e até 100, com até 2 casas.' },
      ])
    }
    if (input.expectedPayDate !== undefined && !isValidIsoDate(input.expectedPayDate)) {
      throw new ValidationError([{ field: 'expectedPayDate', message: 'Data inválida.' }])
    }

    const current = await this.repository.findById(input.id, input.membership.organizationId)
    if (!current) return null
    const visible = teamSellerIds(input.membership, input.userId)
    if (visible && !visible.includes(current.sellerUserId)) return null

    const now = input.now ?? new Date()
    const previousPercent = current.percent
    const percent = input.percent ?? current.percent
    const status = input.status ?? current.status
    if (status !== 'ESTIMATED' && percent === null) {
      throw new ValidationError([
        { field: 'percent', message: 'Informe o % da comissão antes de confirmar.' },
      ])
    }

    const changes: CommissionChanges = {}
    if (input.percent !== undefined) changes.percent = input.percent
    if (input.expectedPayDate !== undefined) changes.expectedPayDate = input.expectedPayDate
    if (input.status !== undefined && input.status !== current.status) {
      changes.status = input.status
      if (input.status === 'ESTIMATED') {
        Object.assign(changes, {
          confirmedAt: null,
          confirmedByUserId: null,
          paidAt: null,
          paidByUserId: null,
        })
      } else {
        // Paga sem ter passado por "confirmada" conta como confirmada agora.
        if (!current.confirmedAt) {
          Object.assign(changes, { confirmedAt: now, confirmedByUserId: input.userId })
        }
        if (input.status === 'PAID') {
          Object.assign(changes, { paidAt: now, paidByUserId: input.userId })
        } else {
          Object.assign(changes, { paidAt: null, paidByUserId: null })
        }
      }
    }

    const updated =
      Object.keys(changes).length > 0
        ? await this.repository.update(current.id, current.organizationId, changes)
        : current
    if (!updated) return null
    if (input.percent !== undefined && input.percent !== previousPercent) {
      await this.repository.setQuotaPercent(current.leadId, current.quotaPosition, input.percent)
    }
    return toCommissionView(updated)
  }
}

// ── Aviso de sexta ──────────────────────────────────────────────────────────

/** Janela (Brasília) da sexta em que o aviso sai: das 08:00 até antes do
 * meio-dia — se a API estava fora às 8h, ainda avisa de manhã; um deploy de
 * tarde não manda "comissão de hoje" no fim do dia. */
export const COMMISSION_NOTICE_HOUR = 8
export const COMMISSION_NOTICE_UNTIL_HOUR = 12
export const COMMISSION_DUE_DEDUPE_PREFIX = 'commission.due:'

export function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/** Sexta de manhã (08:00 de Brasília): avisa (push) cada vendedor do que
 * está previsto pra ele hoje e Dono/Supervisor do total a pagar. Idempotente
 * — a notificação tem chave por usuário/organização/dia, então rodar de novo
 * (ou em várias instâncias) não duplica. */
export class NotifyCommissionsDueUseCase implements UseCase<{ now: Date }, { notified: number }> {
  constructor(
    private readonly repository: ICommissionRepository,
    private readonly membershipRepository: IMembershipRepository,
    private readonly notifications: INotificationRepository,
  ) {}

  async execute(input: { now: Date }): Promise<{ notified: number }> {
    const clock = brasiliaClock(input.now)
    if (
      clock.weekday !== 5 ||
      clock.hour < COMMISSION_NOTICE_HOUR ||
      clock.hour >= COMMISSION_NOTICE_UNTIL_HOUR
    ) {
      return { notified: 0 }
    }

    const today = brasiliaToday(input.now)
    const due = (await this.repository.listUnpaidDueBy(today)).filter(
      (commission) => commission.percent !== null,
    )
    const byOrganization = new Map<string, CommissionRecord[]>()
    for (const commission of due) {
      const list = byOrganization.get(commission.organizationId) ?? []
      list.push(commission)
      byOrganization.set(commission.organizationId, list)
    }

    let notified = 0
    const amount = (commission: CommissionRecord) =>
      commissionAmountCents(commission.creditCents, commission.percent) ?? 0

    for (const [organizationId, commissions] of byOrganization) {
      // Vendedor: o que está previsto pra ele.
      const bySeller = new Map<string, CommissionRecord[]>()
      for (const commission of commissions) {
        const list = bySeller.get(commission.sellerUserId) ?? []
        list.push(commission)
        bySeller.set(commission.sellerUserId, list)
      }
      for (const [sellerUserId, own] of bySeller) {
        const total = own.reduce((sum, commission) => sum + amount(commission), 0)
        await this.notifications.notify({
          organizationId,
          userId: sellerUserId,
          actorUserId: null,
          type: 'commission.due',
          taskId: null,
          title: `Previsão de comissão pra hoje: ${formatBrl(total)} (${plural(own.length, 'cota', 'cotas')})`,
          metadata: { audience: 'seller', totalCents: total, count: own.length, payDate: today },
          dedupeKey: `${COMMISSION_DUE_DEDUPE_PREFIX}seller:${organizationId}:${today}`,
        })
        notified++
      }

      // Dono/Supervisor: o total a pagar (Supervisor com time, só o do time).
      const members = await this.membershipRepository.findActiveByOrganizationId(organizationId)
      const managers = members.filter(
        (member) =>
          member.status === 'ACTIVE' &&
          (member.role === Role.ADMIN || member.role === Role.MANAGER),
      )
      for (const manager of managers) {
        const team =
          manager.role === Role.MANAGER
            ? members
                .filter((member) => member.supervisorUserId === manager.userId)
                .map((member) => member.userId)
            : []
        const visible =
          team.length > 0
            ? commissions.filter(
                (commission) =>
                  commission.sellerUserId === manager.userId ||
                  team.includes(commission.sellerUserId),
              )
            : commissions
        if (visible.length === 0) continue
        const total = visible.reduce((sum, commission) => sum + amount(commission), 0)
        const sellers = new Set(visible.map((commission) => commission.sellerUserId)).size
        await this.notifications.notify({
          organizationId,
          userId: manager.userId,
          actorUserId: null,
          type: 'commission.due',
          taskId: null,
          title: `Comissões a pagar hoje: ${formatBrl(total)} de ${plural(sellers, 'vendedor', 'vendedores')}`,
          metadata: { audience: 'team', totalCents: total, count: visible.length, payDate: today },
          dedupeKey: `${COMMISSION_DUE_DEDUPE_PREFIX}team:${organizationId}:${today}`,
        })
        notified++
      }
    }
    return { notified }
  }
}
