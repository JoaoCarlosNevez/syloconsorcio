// ICommissionRepository — comissões por cota vendida, em três níveis: a do
// vendedor, a do Supervisor dele e a da Representação (ver
// commissions/commission.use-cases.ts).
//
// Definido na camada Application (o consumidor define o contrato).
// Implementação concreta: packages/infrastructure/src/database/repositories/

export const COMMISSION_STATUSES = ['ESTIMATED', 'CONFIRMED', 'PAID'] as const
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number]

/** SELLER = do vendedor (o % mora na ficha); SUPERVISOR = do Supervisor do
 * vendedor; REPRESENTATION = da Representação (do Dono). */
export const COMMISSION_KINDS = ['SELLER', 'SUPERVISOR', 'REPRESENTATION'] as const
export type CommissionKind = (typeof COMMISSION_KINDS)[number]

export interface CommissionRecord {
  id: string
  organizationId: string
  /** Representação da comissão — aparece na visão do Master. */
  organizationName: string
  /** Lead do Comercial que foi ganho. */
  leadId: string
  leadName: string
  /** 0-based — posição da cota na ficha. */
  quotaPosition: number
  /** Administradora e grupo da cota na ficha hoje (null = vazio ou cota removida). */
  quotaAdministrator: string | null
  quotaGroupCode: string | null
  kind: CommissionKind
  /** Quem recebe: o vendedor (SELLER), o Supervisor (SUPERVISOR) ou null
   * (REPRESENTATION — é da organização). */
  beneficiaryUserId: string | null
  beneficiaryName: string | null
  /** Vendedor da venda. */
  sellerUserId: string
  sellerName: string
  creditCents: number
  /** 1.5 = 1,5%; null = falta o %. */
  percent: number | null
  /** 'YYYY-MM-DD' — previsão de pagamento. */
  expectedPayDate: string
  status: CommissionStatus
  wonAt: Date
  confirmedAt: Date | null
  paidAt: Date | null
}

export interface CommissionSeller {
  id: string
  name: string
}

export interface NewCommission {
  organizationId: string
  leadId: string
  quotaPosition: number
  kind: CommissionKind
  /** Ignorado em SELLER (é o próprio vendedor). */
  beneficiaryUserId: string | null
  sellerUserId: string
  creditCents: number
  percent: number | null
  expectedPayDate: string
  wonAt: Date
}

/** Campos alteráveis — undefined = não mexe. */
export interface CommissionChanges {
  sellerUserId?: string
  creditCents?: number
  percent?: number | null
  expectedPayDate?: string
  status?: CommissionStatus
  confirmedAt?: Date | null
  confirmedByUserId?: string | null
  paidAt?: Date | null
  paidByUserId?: string | null
}

export interface CommissionFilter {
  /** A organização ativa ou, na visão do Master, as Representações dele. */
  organizationIds: readonly string[]
  /** Só destes níveis (undefined = todos). */
  kinds?: readonly CommissionKind[]
  /** Só destes vendedores da venda (undefined = todos). */
  sellerUserIds?: readonly string[]
  /** Só de quem recebe (undefined = todos; REPRESENTATION nunca casa). */
  beneficiaryUserIds?: readonly string[]
  status?: CommissionStatus
  /** expectedPayDate dentro do intervalo, inclusive ('YYYY-MM-DD'). */
  payDateFrom?: string
  payDateTo?: string
  /** Sem mês: as não pagas + as pagas a partir desta data. */
  unpaidOrPaidSince?: Date
}

export interface ICommissionRepository {
  /** Comissões do lead (todos os níveis), por posição da cota. */
  listByLead(leadId: string): Promise<CommissionRecord[]>

  /** Cria as que ainda não existem (lead + posição + nível é único). */
  createMany(items: readonly NewCommission[]): Promise<void>

  /** Só se a comissão for de uma destas organizações. */
  findById(id: string, organizationIds: readonly string[]): Promise<CommissionRecord | null>

  update(
    id: string,
    organizationId: string,
    changes: CommissionChanges,
  ): Promise<CommissionRecord | null>

  /** Apaga as comissões do lead que não foram pagas (lead reaberto).
   * `positions` restringe às cotas dessas posições e a status ESTIMATED (cota
   * removida da ficha). Devolve quantas apagou. */
  deleteUnpaid(leadId: string, positions?: readonly number[]): Promise<number>

  /** Mais recentes (por previsão de pagamento) primeiro. */
  list(filter: CommissionFilter): Promise<CommissionRecord[]>

  /** Não pagas com previsão até a data (inclusive), de todas as organizações
   * — base do aviso de sexta. */
  listUnpaidDueBy(payDate: string): Promise<CommissionRecord[]>

  /** Quem já tem comissão na organização (inclusive quem saiu dela). */
  listSellers(organizationIds: readonly string[]): Promise<CommissionSeller[]>

  /** Supervisor do vendedor na organização (null = sem supervisor). */
  findSupervisorUserId(sellerUserId: string, organizationId: string): Promise<string | null>

  /** Grava o % na cota da ficha do lead (se a cota existir) — só o do vendedor. */
  setQuotaPercent(leadId: string, quotaPosition: number, percent: number | null): Promise<void>
}
