// Comissões por cota vendida, em três níveis:
//   - SELLER: a do vendedor — o % mora na cota da ficha;
//   - SUPERVISOR: a do Supervisor do vendedor (memberships.supervisor_user_id
//     no Ganho) — ele mesmo informa o % em Minhas comissões, o Dono confirma
//     e marca paga;
//   - REPRESENTATION: a da Representação — o Dono informa o %, confirma e
//     marca recebida. Só o Dono (e o Master) enxergam.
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

import {
  AuthorizationError,
  OrganizationType,
  Permission,
  Role,
  ValidationError,
} from '@sylocrm/domain'
import type { MembershipContext } from '../auth/auth-context'
import { findNetworkRepresentationIds } from '../organizations/network'
import type {
  CommissionChanges,
  CommissionKind,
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
import type { IOrganizationRepository } from '../ports/organization.repository'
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
  /** Representação da comissão (a API só manda na visão do Master). */
  organizationId: string
  organizationName: string
  leadId: string
  leadName: string
  quotaPosition: number
  quotaLabel: string | null
  kind: CommissionKind
  /** Quem recebe (null = a Representação). */
  beneficiaryUserId: string | null
  beneficiaryName: string | null
  /** Vendedor da venda. */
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
  /** Só na visão do Master: as Representações dele, pro filtro. */
  organizations?: CommissionOrganization[]
}

export interface CommissionOrganization {
  id: string
  name: string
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
    organizationId: record.organizationId,
    organizationName: record.organizationName,
    leadId: record.leadId,
    leadName: record.leadName,
    quotaPosition: record.quotaPosition,
    quotaLabel: quotaLabel(record),
    kind: record.kind,
    beneficiaryUserId: record.beneficiaryUserId,
    beneficiaryName: record.beneficiaryName,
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
  /** Lead do Comercial já ganho (wonAt preenchido) ou card criado direto no
   * ADM (soldAt = a entrada no ADM). */
  lead: LeadRecord
  /** Data da venda de um card criado direto no ADM (quem não usa o Comercial). */
  soldAt?: Date
  /** Cotas da ficha, na ordem (vazio = sem ficha). */
  quotas: readonly AdhesionQuotaFields[]
  /** Vendedor da ficha (null = cai no responsável do lead). */
  adhesionSellerUserId: string | null
  /** Último recurso quando o lead não tem vendedor nem responsável. */
  fallbackSellerUserId: string
  /** 'create' no Ganho; 'update' quando a ficha é salva depois dele. */
  mode: 'create' | 'update'
}

const UPLINE_KINDS = ['SUPERVISOR', 'REPRESENTATION'] as const

/** Card criado direto no ADM: as comissões dele nasceram com a data de
 * entrada (createdAt) no lugar do Ganho — é por ela que a ficha salva depois
 * reconhece a venda. Lead do Comercial reaberto (comissões com a data do
 * Ganho antigo) não entra aqui. */
function admEntrySaleDate(lead: LeadRecord, existing: readonly CommissionRecord[]): Date | null {
  if (lead.clientId !== null) return null
  const sold = existing.some(
    (commission) =>
      commission.kind === 'SELLER' && commission.wonAt.getTime() === lead.createdAt.getTime(),
  )
  return sold ? lead.createdAt : null
}

function commissionKey(kind: CommissionKind, position: number): string {
  return `${kind}:${position}`
}

/** Cria (no Ganho) ou atualiza (ficha salva depois do Ganho) as comissões do
 * lead — por cota, a do vendedor, a do Supervisor dele (se tiver) e a da
 * Representação. As pagas nunca mudam; cota removida da ficha apaga as
 * comissões dela que ainda forem estimativa. O % do Supervisor e da
 * Representação não vem da ficha: a sincronização só mexe no crédito. */
export async function syncLeadCommissions(
  repository: ICommissionRepository,
  input: SyncLeadCommissionsInput,
): Promise<void> {
  const { lead } = input
  if (!lead.wonAt && !input.soldAt && input.mode === 'create') return
  const existing = await repository.listByLead(lead.id)
  const wonAt = lead.wonAt ?? input.soldAt ?? admEntrySaleDate(lead, existing)
  if (!wonAt) return
  // Ficha salva num lead ganho antes da feature (ou num card do ADM): nada.
  if (input.mode === 'update' && !existing.some((commission) => commission.kind === 'SELLER')) {
    return
  }

  const slots: (AdhesionQuotaFields | null)[] = input.quotas.length > 0 ? [...input.quotas] : [null]
  const sellerUserId =
    input.adhesionSellerUserId ?? lead.assignedUserId ?? input.fallbackSellerUserId
  const byKey = new Map(
    existing.map((commission) => [
      commissionKey(commission.kind, commission.quotaPosition),
      commission,
    ]),
  )
  // Supervisor do vendedor — só se for nascer alguma comissão nova.
  let supervisor: string | null | undefined
  const supervisorOf = async (): Promise<string | null> => {
    if (supervisor === undefined) {
      const found = await repository.findSupervisorUserId(sellerUserId, lead.organizationId)
      supervisor = found && found !== sellerUserId ? found : null
    }
    return supervisor
  }

  const toCreate: NewCommission[] = []
  const base = (position: number, creditCents: number) => ({
    organizationId: lead.organizationId,
    leadId: lead.id,
    quotaPosition: position,
    sellerUserId,
    creditCents,
    expectedPayDate: expectedPayDateFor(wonAt),
    wonAt,
  })
  for (const [position, quota] of slots.entries()) {
    const creditCents = quota?.assetValueCents ?? Math.round(lead.valueCents / slots.length)
    const percent = quota?.commissionPercent ?? null
    const current = byKey.get(commissionKey('SELLER', position))
    if (!current) {
      toCreate.push({
        ...base(position, creditCents),
        kind: 'SELLER',
        beneficiaryUserId: sellerUserId,
        percent,
      })
    } else if (current.status !== 'PAID') {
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

    // Supervisor e Representação: nascem no Ganho ou com a cota nova; depois
    // só acompanham o crédito e o vendedor da cota.
    for (const kind of UPLINE_KINDS) {
      const upline = byKey.get(commissionKey(kind, position))
      if (!upline) {
        if (input.mode === 'update' && current) continue
        const beneficiaryUserId = kind === 'SUPERVISOR' ? await supervisorOf() : null
        if (kind === 'SUPERVISOR' && !beneficiaryUserId) continue
        toCreate.push({ ...base(position, creditCents), kind, beneficiaryUserId, percent: null })
        continue
      }
      if (upline.status === 'PAID') continue
      const changes: CommissionChanges = {}
      if (upline.creditCents !== creditCents) changes.creditCents = creditCents
      if (upline.sellerUserId !== sellerUserId) changes.sellerUserId = sellerUserId
      if (Object.keys(changes).length > 0) {
        await repository.update(upline.id, upline.organizationId, changes)
      }
    }
  }
  if (toCreate.length > 0) await repository.createMany(toCreate)

  const removed = [
    ...new Set(
      existing
        .filter((commission) => commission.quotaPosition >= slots.length)
        .map((commission) => commission.quotaPosition),
    ),
  ]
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
  const own = commissions.filter((commission) => commission.kind === 'SELLER')
  if (own.length === 0 || canManageCommissions(membership)) return [...quotas]
  const byPosition = new Map(own.map((commission) => [commission.quotaPosition, commission]))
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
  /** 'mine' = do usuário; 'team' = da organização (commission.manage);
   * 'network' = das Representações do Master (network.read). */
  scope: 'mine' | 'team' | 'network'
  /** 'YYYY-MM' — filtra pela previsão de pagamento. */
  month?: string
  sellerUserId?: string
  status?: CommissionStatus
  /** Só na visão do Master: uma das Representações dele. */
  organizationId?: string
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

/** Dono da Representação — o único que vê a comissão dela. */
function isOwner(membership: MembershipContext): boolean {
  return membership.role === Role.ADMIN && canManageCommissions(membership)
}

/** Mais recentes (previsão, depois Ganho) primeiro. */
function byNewest(a: CommissionRecord, b: CommissionRecord): number {
  if (a.expectedPayDate !== b.expectedPayDate) return a.expectedPayDate < b.expectedPayDate ? 1 : -1
  return b.wonAt.getTime() - a.wonAt.getTime() || a.quotaPosition - b.quotaPosition
}

export function canReadNetworkCommissions(membership: MembershipContext): boolean {
  return membership.permissions.includes(Permission.NETWORK_READ)
}

/** Onde as comissões vivem: a organização ativa ou, pro Master, as
 * Representações ligadas a ele. */
async function networkOrganizationIds(
  membership: MembershipContext,
  organizationRepository: IOrganizationRepository | null,
): Promise<string[]> {
  if (!organizationRepository) return []
  return findNetworkRepresentationIds(organizationRepository, membership.organizationId)
}

export class ListCommissionsUseCase implements UseCase<ListCommissionsInput, CommissionList> {
  constructor(
    private readonly repository: ICommissionRepository,
    /** Pra lista de vendedores da visão da equipe/rede. */
    private readonly membershipRepository: IMembershipRepository | null = null,
    /** Pra achar as Representações do Master (visão da rede). */
    private readonly organizationRepository: IOrganizationRepository | null = null,
  ) {}

  /** Vendedores que dá pra filtrar (membros ativos + quem já tem comissão),
   * por nome; `visible` restringe (Supervisor com time). */
  private async sellersOf(
    organizationIds: readonly string[],
    visible: readonly string[] | undefined,
  ): Promise<CommissionSeller[]> {
    const [memberLists, withCommission] = await Promise.all([
      Promise.all(
        organizationIds.map(
          (id) => this.membershipRepository?.findActiveByOrganizationId(id) ?? [],
        ),
      ),
      this.repository.listSellers(organizationIds),
    ])
    const byId = new Map<string, string>()
    for (const seller of withCommission) byId.set(seller.id, seller.name)
    for (const member of memberLists.flat()) {
      if (member.status === 'ACTIVE') byId.set(member.userId, member.name ?? member.email)
    }
    return [...byId]
      .filter(([id]) => !visible || visible.includes(id))
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }

  private async organizationsOf(ids: readonly string[]): Promise<CommissionOrganization[]> {
    const records = await Promise.all(
      ids.map((id) => this.organizationRepository?.findById(id) ?? null),
    )
    return records
      .filter((record): record is NonNullable<typeof record> => record !== null)
      .map((record) => ({ id: record.id, name: record.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }

  async execute(input: ListCommissionsInput): Promise<CommissionList> {
    const now = input.now ?? new Date()
    if (input.month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) {
      throw new ValidationError([{ field: 'month', message: 'Mês inválido (use AAAA-MM).' }])
    }

    // Onde procurar, quem dá pra filtrar e o que vai junto pros filtros.
    let organizationIds = [input.membership.organizationId]
    let visible: string[] | undefined
    let extras: Pick<CommissionList, 'sellers' | 'organizations'> = {}
    if (input.scope === 'team') {
      if (!canManageCommissions(input.membership)) {
        throw new AuthorizationError('Você não tem permissão para ver as comissões da equipe.')
      }
      visible = teamSellerIds(input.membership, input.userId)
      extras = { sellers: await this.sellersOf(organizationIds, visible) }
    } else if (input.scope === 'network') {
      if (!canReadNetworkCommissions(input.membership)) {
        throw new AuthorizationError('Você não tem permissão para ver as comissões da rede.')
      }
      const network = await networkOrganizationIds(input.membership, this.organizationRepository)
      extras = {
        sellers: await this.sellersOf(network, undefined),
        organizations: await this.organizationsOf(network),
      }
      organizationIds = input.organizationId
        ? network.filter((id) => id === input.organizationId)
        : network
    }

    const range = input.month ? monthRange(input.month) : null
    const period = {
      organizationIds,
      status: input.status,
      payDateFrom: range?.from,
      payDateTo: range?.to,
      unpaidOrPaidSince: range
        ? undefined
        : new Date(now.getTime() - RECENT_PAID_DAYS * 24 * 60 * 60 * 1000),
    }

    let records: CommissionRecord[]
    if (input.scope === 'mine') {
      // As que a pessoa recebe (como vendedora ou Supervisor) e, pro Dono,
      // as da Representação.
      const lists = await Promise.all([
        this.repository.list({
          ...period,
          kinds: ['SELLER', 'SUPERVISOR'],
          beneficiaryUserIds: [input.userId],
        }),
        isOwner(input.membership)
          ? this.repository.list({ ...period, kinds: ['REPRESENTATION'] })
          : Promise.resolve([]),
      ])
      records = lists.flat().sort(byNewest)
    } else {
      let sellerUserIds: string[] | undefined
      if (input.sellerUserId) {
        if (visible && !visible.includes(input.sellerUserId)) {
          return { items: [], totals: summarizeCommissions([], now), ...extras }
        }
        sellerUserIds = [input.sellerUserId]
      } else {
        sellerUserIds = visible
      }
      // O que a organização paga: a do vendedor e, pro Dono e o Master, a do
      // Supervisor. A da Representação (a receber) fica em Minhas comissões.
      const kinds: CommissionKind[] =
        input.scope === 'network' || isOwner(input.membership)
          ? ['SELLER', 'SUPERVISOR']
          : ['SELLER']
      records = await this.repository.list({ ...period, kinds, sellerUserIds })
    }
    const items = records.map(toCommissionView)
    return { items, totals: summarizeCommissions(items, now), ...extras }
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
  constructor(
    private readonly repository: ICommissionRepository,
    /** Pro Master: as Representações ligadas a ele. */
    private readonly organizationRepository: IOrganizationRepository | null = null,
  ) {}

  /** null quando a comissão não existe ou está fora da visão do gestor. */
  async execute(input: UpdateCommissionInput): Promise<CommissionView | null> {
    const manages = canManageCommissions(input.membership)
    if (!manages && !canReadNetworkCommissions(input.membership)) {
      throw new AuthorizationError('Só o Dono, o Supervisor ou o Master podem alterar comissões.')
    }
    if (input.percent !== undefined && !isValidPercent(input.percent)) {
      throw new ValidationError([
        { field: 'percent', message: 'O % precisa ser maior que 0 e até 100, com até 2 casas.' },
      ])
    }
    if (input.expectedPayDate !== undefined && !isValidIsoDate(input.expectedPayDate)) {
      throw new ValidationError([{ field: 'expectedPayDate', message: 'Data inválida.' }])
    }

    // Dono/Supervisor: a organização ativa; Master: as Representações dele
    // (comissão de outra rede = não encontrada).
    const organizationIds = manages
      ? [input.membership.organizationId]
      : await networkOrganizationIds(input.membership, this.organizationRepository)
    const current = await this.repository.findById(input.id, organizationIds)
    if (!current) return null
    const owner = isOwner(input.membership)
    if (manages && !owner) {
      // Supervisor: a do vendedor do time dele e a própria comissão de
      // Supervisor — nesta, só informa o % enquanto não foi confirmada.
      if (current.kind === 'REPRESENTATION') return null
      if (current.kind === 'SUPERVISOR') {
        if (current.beneficiaryUserId !== input.userId) return null
        if (input.status !== undefined || input.expectedPayDate !== undefined) {
          throw new AuthorizationError(
            'Só o Dono confirma, remarca e marca como paga a comissão do Supervisor.',
          )
        }
        if (current.status !== 'ESTIMATED') {
          throw new AuthorizationError(
            'Sua comissão já foi confirmada — só o Dono pode alterar o %.',
          )
        }
      } else {
        const visible = teamSellerIds(input.membership, input.userId)
        if (visible && !visible.includes(current.sellerUserId)) return null
      }
    }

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
    // Só o % do vendedor mora na ficha.
    if (
      current.kind === 'SELLER' &&
      input.percent !== undefined &&
      input.percent !== previousPercent
    ) {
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
 * está previsto pra ele hoje, Dono/Supervisor do total a pagar e o Master do
 * total das Representações dele. Idempotente
 * — a notificação tem chave por usuário/organização/dia, então rodar de novo
 * (ou em várias instâncias) não duplica. */
export class NotifyCommissionsDueUseCase implements UseCase<{ now: Date }, { notified: number }> {
  constructor(
    private readonly repository: ICommissionRepository,
    private readonly membershipRepository: IMembershipRepository,
    private readonly notifications: INotificationRepository,
    /** Pra avisar também o Master (network.read) das Representações dele. */
    private readonly organizationRepository: IOrganizationRepository | null = null,
  ) {}

  /** Master: a organização MASTER pai de cada Representação com comissão
   * pra hoje → as comissões dela, somadas na rede. */
  private async byMaster(
    byOrganization: Map<string, CommissionRecord[]>,
  ): Promise<Map<string, CommissionRecord[]>> {
    const result = new Map<string, CommissionRecord[]>()
    if (!this.organizationRepository) return result
    for (const [organizationId, commissions] of byOrganization) {
      const organization = await this.organizationRepository.findById(organizationId)
      const parentId = organization?.parentOrganizationId
      if (!parentId) continue
      const parent = await this.organizationRepository.findById(parentId)
      if (parent?.type !== OrganizationType.MASTER) continue
      result.set(parentId, [...(result.get(parentId) ?? []), ...commissions])
    }
    return result
  }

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
    // A da Representação é a receber, não a pagar: fica fora dos avisos.
    const due = (await this.repository.listUnpaidDueBy(today)).filter(
      (commission) => commission.percent !== null && commission.kind !== 'REPRESENTATION',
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
      // Quem recebe (vendedor ou Supervisor): o que está previsto pra ele.
      const byBeneficiary = new Map<string, CommissionRecord[]>()
      for (const commission of commissions) {
        if (!commission.beneficiaryUserId) continue
        const list = byBeneficiary.get(commission.beneficiaryUserId) ?? []
        list.push(commission)
        byBeneficiary.set(commission.beneficiaryUserId, list)
      }
      for (const [sellerUserId, own] of byBeneficiary) {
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

      // Dono: o total a pagar (vendedores e Supervisores). Supervisor: só a
      // dos vendedores (com time, só a do time).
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
        const payable =
          manager.role === Role.ADMIN
            ? commissions
            : commissions.filter((commission) => commission.kind === 'SELLER')
        const visible =
          team.length > 0
            ? payable.filter(
                (commission) =>
                  commission.sellerUserId === manager.userId ||
                  team.includes(commission.sellerUserId),
              )
            : payable
        if (visible.length === 0) continue
        const total = visible.reduce((sum, commission) => sum + amount(commission), 0)
        const sellers = new Set(visible.map((commission) => commission.beneficiaryUserId)).size
        await this.notifications.notify({
          organizationId,
          userId: manager.userId,
          actorUserId: null,
          type: 'commission.due',
          taskId: null,
          title: `Comissões a pagar hoje: ${formatBrl(total)} de ${plural(sellers, 'pessoa', 'pessoas')}`,
          metadata: { audience: 'team', totalCents: total, count: visible.length, payDate: today },
          dedupeKey: `${COMMISSION_DUE_DEDUPE_PREFIX}team:${organizationId}:${today}`,
        })
        notified++
      }
    }
    // Master: todo membro ativo da organização MASTER tem network.read (ver
    // apps/api/src/auth/permissions.ts) — recebe o total da rede.
    for (const [masterId, commissions] of await this.byMaster(byOrganization)) {
      const total = commissions.reduce((sum, commission) => sum + amount(commission), 0)
      const sellers = new Set(commissions.map((commission) => commission.beneficiaryUserId)).size
      const members = await this.membershipRepository.findActiveByOrganizationId(masterId)
      for (const member of members.filter((candidate) => candidate.status === 'ACTIVE')) {
        await this.notifications.notify({
          organizationId: masterId,
          userId: member.userId,
          actorUserId: null,
          type: 'commission.due',
          taskId: null,
          title: `Comissões a pagar hoje: ${formatBrl(total)} de ${plural(sellers, 'pessoa', 'pessoas')}`,
          metadata: {
            audience: 'team',
            totalCents: total,
            count: commissions.length,
            payDate: today,
          },
          dedupeKey: `${COMMISSION_DUE_DEDUPE_PREFIX}network:${masterId}:${today}`,
        })
        notified++
      }
    }
    return { notified }
  }
}
