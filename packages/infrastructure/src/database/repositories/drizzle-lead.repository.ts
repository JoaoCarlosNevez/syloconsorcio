// DrizzleLeadRepository — implementação concreta de ILeadRepository.
//
// ADR-02: Drizzle é o único ORM. Queries passam sempre por este client.
// Seleção explícita de colunas em toda query (nunca SELECT *) — AGENTS.md §10.
// `organizationIds` vazio nunca deve virar "SELECT * FROM leads" — retorna
// vazio imediatamente em vez de emitir um `IN ()` inválido.

import type {
  AssignmentChange,
  AssignmentHistoryRecord,
  ILeadRepository,
  LeadCommentRecord,
  LeadListFilter,
  LeadListPage,
  LeadRecord,
  LeadScopeFilter,
  NewLeadCommentInput,
  NewLeadInput,
  UpdateLeadInput,
  WonTotals,
  WonValueFilter,
} from '@sylocrm/application'
import {
  type SQL,
  and,
  arrayOverlaps,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from 'drizzle-orm'
import type { CpfCipher } from '../../crypto/cpf-cipher'
import type { Database } from '../client'
import { funnels, leadAssignmentHistory, leadComments, leads } from '../schema'

const LEAD_COLUMNS = {
  id: leads.id,
  organizationId: leads.organizationId,
  name: leads.name,
  phone: leads.phone,
  email: leads.email,
  segment: leads.segment,
  valueCents: leads.valueCents,
  quotaCount: leads.quotaCount,
  source: leads.source,
  funnelId: leads.funnelId,
  stageId: leads.stageId,
  assignedUserId: leads.assignedUserId,
  clientId: leads.clientId,
  stageChangedAt: leads.stageChangedAt,
  lostAt: leads.lostAt,
  lostReason: leads.lostReason,
  wonAt: leads.wonAt,
  wonByUserId: leads.wonByUserId,
  wonValueCents: leads.wonValueCents,
  firstContactAt: leads.firstContactAt,
  tags: leads.tags,
  notes: leads.notes,
  profession: leads.profession,
  incomeCents: leads.incomeCents,
  maritalStatus: leads.maritalStatus,
  cpf: leads.cpf,
  cpfEncrypted: leads.cpfEncrypted,
  createdAt: leads.createdAt,
  updatedAt: leads.updatedAt,
} as const

const ASSIGNMENT_HISTORY_COLUMNS = {
  id: leadAssignmentHistory.id,
  leadId: leadAssignmentHistory.leadId,
  fromUserId: leadAssignmentHistory.fromUserId,
  toUserId: leadAssignmentHistory.toUserId,
  changedByUserId: leadAssignmentHistory.changedByUserId,
  changedAt: leadAssignmentHistory.changedAt,
} as const

const COMMENT_COLUMNS = {
  id: leadComments.id,
  leadId: leadComments.leadId,
  userId: leadComments.userId,
  text: leadComments.text,
  createdAt: leadComments.createdAt,
} as const

/** Linha do banco: o CPF vem criptografado (e o texto puro legado). */
type LeadRow = Omit<LeadRecord, 'cpf'> & { cpf: string | null; cpfEncrypted: string | null }

function buildScopeConditions(scope: LeadScopeFilter) {
  const conditions = [inArray(leads.organizationId, scope.organizationIds)]
  if (scope.assignedUserId) {
    conditions.push(eq(leads.assignedUserId, scope.assignedUserId))
  }
  if (scope.teamUserIds) {
    const team = or(inArray(leads.assignedUserId, scope.teamUserIds), isNull(leads.assignedUserId))
    if (team) conditions.push(team)
  }
  // Administrativo: só leads de funis destes tipos (o ADM).
  if (scope.funnelKinds) {
    conditions.push(
      sql`${leads.funnelId} in (select ${funnels.id} from ${funnels} where ${inArray(funnels.kind, scope.funnelKinds)})`,
    )
  }
  return conditions
}

/** Dono da venda: quem era o responsável no momento do Ganho. O coalesce
 * cobre só ganhos sem won_by_user_id (gravados antes da coluna existir e não
 * cobertos pelo backfill) — a regra é sempre won_by_user_id. */
const wonByUserId = sql<string | null>`coalesce(${leads.wonByUserId}, ${leads.assignedUserId})`
/** Valor da venda: o valueCents no momento do Ganho (mesmo fallback). */
const wonValueCents = sql<number>`coalesce(${leads.wonValueCents}, ${leads.valueCents})`

/** Leads do funil padrão marcados como Ganho no intervalo (e de quem ganhou,
 * se informado) — recorte das metas de vendas e dos cards do início. */
function wonInDefaultFunnelConditions(filter: WonValueFilter): SQL[] {
  const conditions = [
    eq(leads.organizationId, filter.organizationId),
    eq(funnels.isDefault, true),
    gte(leads.wonAt, filter.wonFrom),
    lt(leads.wonAt, filter.wonTo),
  ]
  if (filter.assignedUserId) conditions.push(sql`${wonByUserId} = ${filter.assignedUserId}`)
  return conditions
}

export class DrizzleLeadRepository implements ILeadRepository {
  /** Sem cipher (dev sem as chaves), o CPF segue em texto puro como antes. */
  constructor(
    private readonly db: Database,
    private readonly cpfCipher: CpfCipher | null = null,
  ) {}

  /** CPF pro banco: criptografado + HMAC (texto puro só sem as chaves). */
  private cpfColumns(cpf: string | null | undefined) {
    if (cpf === undefined) return {}
    const value = cpf?.trim() || null
    if (!this.cpfCipher) return { cpf: value, cpfEncrypted: null, cpfHash: null }
    return {
      cpf: null,
      cpfEncrypted: value ? this.cpfCipher.encrypt(value) : null,
      cpfHash: value ? this.cpfCipher.hash(value) : null,
    }
  }

  private toLeadRecord(row: LeadRow): LeadRecord {
    const { cpfEncrypted, cpf, ...rest } = row
    return { ...rest, cpf: this.readCpf(cpfEncrypted, cpf) }
  }

  /** Criptografado primeiro; o texto puro antigo só até o backfill. */
  private readCpf(encrypted: string | null, legacy: string | null): string | null {
    if (encrypted && this.cpfCipher) return this.cpfCipher.decrypt(encrypted)
    return legacy
  }

  async list(filter: LeadListFilter, page: number, pageSize: number): Promise<LeadListPage> {
    if (filter.organizationIds.length === 0) {
      return { items: [], total: 0, page, pageSize }
    }

    // outcome particiona o funil em 3 buckets mutuamente exclusivos — aberto é
    // o padrão. 'todos' não filtra por outcome (mostra aberto+ganho+perdido
    // juntos). findById/update/delete não filtram por outcome (alcançam um
    // lead perdido/ganho normalmente, pra permitir reabrir via lost/won: false).
    const conditions = [...buildScopeConditions(filter)]
    const outcome = filter.outcome ?? 'aberto'
    if (outcome === 'perdido') {
      conditions.push(isNotNull(leads.lostAt))
    } else if (outcome !== 'todos') {
      conditions.push(isNull(leads.lostAt))
      conditions.push(outcome === 'ganho' ? isNotNull(leads.wonAt) : isNull(leads.wonAt))
    }
    if (filter.funnelId) {
      conditions.push(eq(leads.funnelId, filter.funnelId))
    }
    if (filter.stageId) {
      conditions.push(eq(leads.stageId, filter.stageId))
    }
    if (filter.assignedTo) {
      conditions.push(eq(leads.assignedUserId, filter.assignedTo))
    }
    if (filter.tags && filter.tags.length > 0) {
      // Overlap (OR): retorna leads que tenham QUALQUER uma das tags pedidas.
      conditions.push(arrayOverlaps(leads.tags, filter.tags))
    }
    if (filter.search) {
      const pattern = `%${filter.search}%`
      // Telefone compara só os dígitos: "11987654321" acha "(11) 98765-4321".
      const digits = filter.search.replace(/\D/g, '')
      const searchCondition = or(
        ilike(leads.name, pattern),
        ilike(leads.phone, pattern),
        digits
          ? sql`regexp_replace(${leads.phone}, '[^0-9]', '', 'g') like ${`%${digits}%`}`
          : undefined,
      )
      if (searchCondition) conditions.push(searchCondition)
    }
    const where = and(...conditions)

    const [rows, countRows] = await Promise.all([
      this.db
        .select(LEAD_COLUMNS)
        .from(leads)
        .where(where)
        .orderBy(desc(leads.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ count: sql<number>`count(*)::int` }).from(leads).where(where),
    ])

    return {
      items: rows.map((row) => this.toLeadRecord(row)),
      total: countRows[0]?.count ?? 0,
      page,
      pageSize,
    }
  }

  async findById(id: string, scope: LeadScopeFilter): Promise<LeadRecord | null> {
    if (scope.organizationIds.length === 0) return null

    const rows = await this.db
      .select(LEAD_COLUMNS)
      .from(leads)
      .where(and(eq(leads.id, id), ...buildScopeConditions(scope)))
      .limit(1)

    const row = rows[0]
    return row ? this.toLeadRecord(row) : null
  }

  async create(input: NewLeadInput): Promise<LeadRecord> {
    const rows = await this.db
      .insert(leads)
      .values({
        organizationId: input.organizationId,
        name: input.name,
        phone: input.phone,
        email: input.email ?? null,
        segment: input.segment,
        valueCents: input.valueCents,
        quotaCount: input.quotaCount ?? 1,
        source: input.source,
        funnelId: input.funnelId,
        stageId: input.stageId,
        assignedUserId: input.assignedUserId ?? null,
        clientId: input.clientId ?? null,
        tags: input.tags ?? [],
        notes: input.notes ?? null,
        profession: input.profession ?? null,
        incomeCents: input.incomeCents ?? null,
        maritalStatus: input.maritalStatus ?? null,
        ...this.cpfColumns(input.cpf ?? null),
      })
      .returning(LEAD_COLUMNS)

    const row = rows[0]
    if (!row) throw new Error('Failed to create lead: no row returned')
    return this.toLeadRecord(row)
  }

  async update(
    id: string,
    scope: LeadScopeFilter,
    input: UpdateLeadInput,
  ): Promise<LeadRecord | null> {
    if (scope.organizationIds.length === 0) return null

    const { lost, won, lostReason, cpf, ...rest } = input

    const rows = await this.db
      .update(leads)
      .set({
        ...rest,
        ...this.cpfColumns(cpf),
        updatedAt: new Date(),
        ...(input.stageId ? { stageChangedAt: new Date() } : {}),
        // Perder grava a data e o motivo; reabrir limpa. Reenviar won/lost: true
        // num lead já fechado mantém a data original (senão a venda pularia de
        // período no painel e nas metas) e o motivo, se não vier outro.
        ...(lost !== undefined
          ? lost
            ? {
                lostAt: sql`coalesce(${leads.lostAt}, now())`,
                lostReason: lostReason ?? sql`${leads.lostReason}`,
              }
            : { lostAt: null, lostReason: null }
          : {}),
        // Ganho grava quem era o responsável e o valor daquele momento (dono e
        // valor da venda) só na transição — reenviar won: true num lead já
        // ganho mantém os originais. Se a mesma chamada troca o responsável ou
        // o valor, vale o novo. Reabrir limpa os três.
        ...(won !== undefined
          ? won
            ? {
                wonAt: sql`coalesce(${leads.wonAt}, now())`,
                wonByUserId: sql`case when ${leads.wonAt} is null then ${
                  rest.assignedUserId !== undefined
                    ? sql`${rest.assignedUserId}::uuid`
                    : leads.assignedUserId
                } else ${leads.wonByUserId} end`,
                wonValueCents: sql`case when ${leads.wonAt} is null then ${
                  rest.valueCents !== undefined ? sql`${rest.valueCents}::bigint` : leads.valueCents
                } else ${leads.wonValueCents} end`,
              }
            : { wonAt: null, wonByUserId: null, wonValueCents: null }
          : {}),
      })
      .where(and(eq(leads.id, id), ...buildScopeConditions(scope)))
      .returning(LEAD_COLUMNS)

    const row = rows[0]
    return row ? this.toLeadRecord(row) : null
  }

  async findByPhone(
    organizationId: string,
    phone: string,
    excludeLeadId?: string,
  ): Promise<LeadRecord | null> {
    const digits = phone.replace(/\D/g, '')
    const conditions = [
      eq(leads.organizationId, organizationId),
      // Nota: '\D' não funciona como classe "não-dígito" no regexp_replace do
      // Postgres nesta instância (confirmado manualmente) — '[^0-9]' funciona.
      sql`regexp_replace(${leads.phone}, '[^0-9]', '', 'g') = ${digits}`,
    ]
    if (excludeLeadId) conditions.push(sql`${leads.id} != ${excludeLeadId}`)

    const rows = await this.db
      .select(LEAD_COLUMNS)
      .from(leads)
      .where(and(...conditions))
      .limit(1)

    const row = rows[0]
    return row ? this.toLeadRecord(row) : null
  }

  async sumWonValueCentsInDefaultFunnel(filter: WonValueFilter): Promise<number> {
    // sum() de integer vira bigint no Postgres, que o driver devolve como string.
    const rows = await this.db
      .select({ total: sql<string>`coalesce(sum(${wonValueCents}), 0)` })
      .from(leads)
      .innerJoin(funnels, eq(leads.funnelId, funnels.id))
      .where(and(...wonInDefaultFunnelConditions(filter)))

    return Number(rows[0]?.total ?? 0)
  }

  async countWonInDefaultFunnel(filter: WonValueFilter): Promise<number> {
    const rows = await this.db
      .select({ total: count() })
      .from(leads)
      .innerJoin(funnels, eq(leads.funnelId, funnels.id))
      .where(and(...wonInDefaultFunnelConditions(filter)))

    return rows[0]?.total ?? 0
  }

  async wonTotalsByAssigneeInDefaultFunnel(
    filter: Omit<WonValueFilter, 'assignedUserId'>,
  ): Promise<Map<string, WonTotals>> {
    const rows = await this.db
      .select({
        userId: wonByUserId,
        total: sql<string>`coalesce(sum(${wonValueCents}), 0)`,
        won: count(),
      })
      .from(leads)
      .innerJoin(funnels, eq(leads.funnelId, funnels.id))
      .where(and(...wonInDefaultFunnelConditions(filter), sql`${wonByUserId} is not null`))
      .groupBy(wonByUserId)

    const totals = new Map<string, WonTotals>()
    for (const row of rows) {
      if (row.userId) totals.set(row.userId, { cents: Number(row.total), count: row.won })
    }
    return totals
  }

  async delete(id: string, scope: LeadScopeFilter): Promise<boolean> {
    if (scope.organizationIds.length === 0) return false

    const rows = await this.db
      .delete(leads)
      .where(and(eq(leads.id, id), ...buildScopeConditions(scope)))
      .returning({ id: leads.id })

    return rows.length > 0
  }

  async recordAssignmentChange(change: AssignmentChange): Promise<void> {
    await this.db.insert(leadAssignmentHistory).values({
      leadId: change.leadId,
      fromUserId: change.fromUserId,
      toUserId: change.toUserId,
      changedByUserId: change.changedByUserId,
    })
  }

  async listAssignmentHistory(leadId: string): Promise<AssignmentHistoryRecord[]> {
    return this.db
      .select(ASSIGNMENT_HISTORY_COLUMNS)
      .from(leadAssignmentHistory)
      .where(eq(leadAssignmentHistory.leadId, leadId))
      .orderBy(desc(leadAssignmentHistory.changedAt))
  }

  async listComments(leadId: string): Promise<LeadCommentRecord[]> {
    return this.db
      .select(COMMENT_COLUMNS)
      .from(leadComments)
      .where(eq(leadComments.leadId, leadId))
      .orderBy(desc(leadComments.createdAt))
  }

  async markFirstContact(leadId: string, at: Date): Promise<void> {
    // Só o primeiro contato vale: o filtro is null deixa a chamada idempotente.
    await this.db
      .update(leads)
      .set({ firstContactAt: at })
      .where(and(eq(leads.id, leadId), isNull(leads.firstContactAt)))
  }

  /**
   * Criptografa os CPFs ainda em texto puro (gravados antes das chaves) e
   * apaga o texto puro. Idempotente: roda na subida da API até não sobrar
   * nenhum. Devolve quantos criptografou.
   */
  async encryptLegacyCpfs(batchSize = 200): Promise<number> {
    const cipher = this.cpfCipher
    if (!cipher) return 0
    let total = 0
    for (;;) {
      const rows = await this.db
        .select({ id: leads.id, cpf: leads.cpf })
        .from(leads)
        .where(isNotNull(leads.cpf))
        .limit(batchSize)
      if (rows.length === 0) return total
      for (const row of rows) {
        const value = row.cpf?.trim() || null
        await this.db
          .update(leads)
          .set({
            cpf: null,
            cpfEncrypted: value ? cipher.encrypt(value) : null,
            cpfHash: value ? cipher.hash(value) : null,
          })
          .where(eq(leads.id, row.id))
      }
      total += rows.length
      // Linha com CPF vazio ("  ") vira null e sai do filtro — sem loop infinito.
    }
  }

  async createComment(input: NewLeadCommentInput): Promise<LeadCommentRecord> {
    const rows = await this.db
      .insert(leadComments)
      .values({ leadId: input.leadId, userId: input.userId, text: input.text })
      .returning(COMMENT_COLUMNS)

    const row = rows[0]
    if (!row) throw new Error('Failed to create comment: no row returned')
    return row
  }
}
