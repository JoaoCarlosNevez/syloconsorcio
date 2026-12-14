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
  createdAt: Date
  /** Primeiro contato (tarefa concluída, comentário ou saída da primeira
   * etapa); null = nunca contatado. */
  firstContactAt: Date | null
  /** Lead de origem, nas cópias (ADM, Pós-venda, cotas extras); null = é a origem. */
  clientId: string | null
}

/** Números do período por responsável (null = sem responsável). */
export interface AssigneePeriodStats {
  /** Pra quem a linha conta: entradas e perdas vão pro responsável atual do
   * lead; vendas (wonCount/wonValueCents) vão pra quem era o responsável no
   * momento do Ganho, pelo valor daquele momento (leads.won_by_user_id /
   * won_value_cents) — reatribuir o lead depois não move a venda. */
  assignedUserId: string | null
  /** Leads que entraram nos funis de VENDAS no período. Cópias (client_id
   * preenchido — ADM, Pós-venda, cotas extras, cópias manuais) não contam. */
  created: number
  /** Vendas no período: Ganho no funil padrão (mesmo recorte das metas). */
  wonCount: number
  wonValueCents: number
  /** Perdidos no período (data da perda), no mesmo funil das vendas — com
   * wonCount dá a conversão: ganhos ÷ (ganhos + perdidos). */
  lostCount: number
}

/** Primeira resposta dos leads que entraram no período (mesmo recorte de
 * `created`), por responsável atual. */
export interface FirstResponseRow {
  assignedUserId: string | null
  /** Leads que entraram no período. */
  created: number
  /** Desses, quantos já têm primeiro contato. */
  contacted: number
  /** Soma de (primeiro contato − entrada), em segundos, dos contatados. */
  totalResponseSeconds: number
}

/** Ciclo das vendas do período (mesmo recorte de wonCount), por quem ganhou. */
export interface SalesCycleRow {
  assignedUserId: string | null
  wonCount: number
  /** Soma de (Ganho − entrada), em segundos. */
  totalCycleSeconds: number
}

/** Perdas do período por motivo (mesmo recorte de lostCount), por
 * responsável atual. `reason` já vem agrupado: "Outro: …" → "Outro"; sem
 * motivo → null. */
export interface LostReasonRow {
  assignedUserId: string | null
  reason: string | null
  count: number
  valueCents: number
}

/** Tarefas concluídas no período por tipo, por responsável da tarefa. */
export interface ActivityRow {
  assignedUserId: string | null
  type: string
  count: number
}

/** Propostas criadas no período, por quem criou. */
export interface ProposalRow {
  assignedUserId: string | null
  count: number
}

export interface PeriodDiagnosticsRows {
  firstResponse: FirstResponseRow[]
  salesCycle: SalesCycleRow[]
  lostReasons: LostReasonRow[]
  activities: ActivityRow[]
  proposals: ProposalRow[]
}

/** Tarefas em aberto (não concluídas) com prazo, por responsável. Tarefas na
 * fila de um setor, sem ninguém, ficam de fora. */
export interface PendingTasksRow {
  assignedUserId: string
  /** Prazo antes do início de hoje. */
  overdue: number
  /** Prazo hoje. */
  dueToday: number
}

export interface IManagementDashboardRepository {
  listOpenLeads(organizationId: string): Promise<OpenLeadSnapshot[]>

  statsByAssignee(organizationId: string, from: Date, to: Date): Promise<AssigneePeriodStats[]>

  /** Diagnóstico do período [from, to): primeira resposta, ciclo de venda,
   * motivos de perda, atividades e propostas — tudo agregado no banco. */
  periodDiagnostics(organizationId: string, from: Date, to: Date): Promise<PeriodDiagnosticsRows>

  /** Tarefas em aberto atrasadas (prazo < todayStart) e de hoje
   * ([todayStart, tomorrowStart)). */
  pendingTasksByAssignee(
    organizationId: string,
    todayStart: Date,
    tomorrowStart: Date,
  ): Promise<PendingTasksRow[]>

  /** Leads da fila do webhook esperando alguém aceitar. */
  countPendingQueueOffers(organizationId: string): Promise<number>

  /** Leads já ganhos no funil (desde sempre), por quem ganhou (responsável no
   * momento do Ganho) — fecham a conta de conversão da última etapa. */
  wonInFunnelByAssignee(
    organizationId: string,
    funnelId: string,
  ): Promise<{ assignedUserId: string | null; count: number }[]>
}
