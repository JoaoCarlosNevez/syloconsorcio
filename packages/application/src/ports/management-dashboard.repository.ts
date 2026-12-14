// IManagementDashboardRepository — leituras do painel de gestão (início do
// Dono e do Supervisor). Só dados crus, agrupados por responsável; as contas
// e o recorte (time, supervisor, vendedor) ficam em
// GetManagementDashboardUseCase, onde são testados.
// Implementação concreta: packages/infrastructure/src/database/repositories/

/** Lead em aberto (sem Ganho e sem Perdido) — base do funil e da saúde. */
export interface OpenLeadSnapshot {
  id: string
  name: string
  funnelId: string
  stageId: string
  assignedUserId: string | null
  valueCents: number
  /** Desde quando está na etapa atual. */
  stageChangedAt: Date
}

/** Números do período por responsável (null = sem responsável). */
export interface AssigneePeriodStats {
  /** Pra quem a linha conta: entradas e perdas vão pro responsável atual do
   * lead; vendas (wonCount/wonValueCents) vão pra quem era o responsável no
   * momento do Ganho, pelo valor daquele momento (leads.won_by_user_id /
   * won_value_cents) — reatribuir o lead depois não move a venda. */
  assignedUserId: string | null
  /** Leads que entraram nos funis de VENDAS no período (cópias do ADM não contam). */
  created: number
  /** Vendas no período: Ganho no funil padrão (mesmo recorte das metas). */
  wonCount: number
  wonValueCents: number
  /** Perdidos no período (data da perda), no mesmo funil das vendas — com
   * wonCount dá a conversão: ganhos ÷ (ganhos + perdidos). */
  lostCount: number
}

export interface IManagementDashboardRepository {
  listOpenLeads(organizationId: string): Promise<OpenLeadSnapshot[]>

  statsByAssignee(organizationId: string, from: Date, to: Date): Promise<AssigneePeriodStats[]>

  /** Leads da fila do webhook esperando alguém aceitar. */
  countPendingQueueOffers(organizationId: string): Promise<number>

  /** Leads já ganhos no funil (desde sempre), por quem ganhou (responsável no
   * momento do Ganho) — fecham a conta de conversão da última etapa. */
  wonInFunnelByAssignee(
    organizationId: string,
    funnelId: string,
  ): Promise<{ assignedUserId: string | null; count: number }[]>
}
