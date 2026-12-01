// ICommissionRepository — comissões do vendedor, uma por cota vendida (ver
// commissions/commission.use-cases.ts).
//
// Definido na camada Application (o consumidor define o contrato).
// Implementação concreta: packages/infrastructure/src/database/repositories/

export const COMMISSION_STATUSES = ['ESTIMATED', 'CONFIRMED', 'PAID'] as const
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number]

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
  /** Só destes vendedores (undefined = todos). */
  sellerUserIds?: readonly string[]
  status?: CommissionStatus
  /** expectedPayDate dentro do intervalo, inclusive ('YYYY-MM-DD'). */
  payDateFrom?: string
  payDateTo?: string
  /** Sem mês: as não pagas + as pagas a partir desta data. */
  unpaidOrPaidSince?: Date
}

export interface ICommissionRepository {
  /** Comissões do lead, por posição da cota. */
  listByLead(leadId: string): Promise<CommissionRecord[]>

  /** Cria as que ainda não existem (lead + posição é único). */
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

  /** Grava o % na cota da ficha do lead (se a cota existir). */
  setQuotaPercent(leadId: string, quotaPosition: number, percent: number | null): Promise<void>
}
