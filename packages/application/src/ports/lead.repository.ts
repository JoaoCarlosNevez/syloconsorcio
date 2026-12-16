// ILeadRepository — port para persistência de leads.
//
// Definido na camada Application (o consumidor define o contrato).
// Implementação concreta: packages/infrastructure/src/database/repositories/
//
// Toda query de listagem é paginada e filtrada server-side (regra P0 — ver AGENTS.md).
// `organizationIds` nunca vem do cliente: é resolvido pelo use case a partir do
// DataScope da Membership ativa (ver packages/application/src/leads/lead-scope.ts).

import type { FunnelKind } from './funnel.repository'

/**
 * aberto: pipeline ativo (wonAt e lostAt null) — padrão. ganho: wonAt setado.
 * perdido: lostAt setado (exige Permission.LEAD_MANAGE_LOST, checado na camada
 * HTTP — ver apps/api/src/routes/leads.route.ts). Ganho/Perdido são
 * independentes do estágio do funil — ver plano "Múltiplos funis customizáveis".
 */
export type LeadOutcomeFilter = 'aberto' | 'ganho' | 'perdido' | 'todos'

export interface LeadRecord {
  id: string
  organizationId: string
  name: string
  phone: string
  email: string | null
  segment: string
  valueCents: number
  quotaCount: number
  source: string
  funnelId: string
  stageId: string
  assignedUserId: string | null
  /** Lead de origem do cliente (cópias do Ganho no ADM/Pós-venda); null = o
   * próprio lead é a origem. Chave do cliente: clientId ?? id. */
  clientId: string | null
  stageChangedAt: Date
  /** Null enquanto o lead está ativo no funil; setado ao marcar como Perdido. */
  lostAt: Date | null
  /** Motivo da perda (texto livre); null se não está perdido ou é antigo. */
  lostReason: string | null
  /** Null enquanto o lead não foi ganho; setado ao marcar como Ganho. */
  wonAt: Date | null
  /** Responsável no momento do Ganho — dono da venda no painel, metas e
   * ranking (reatribuir depois não move a venda). Null se não está ganho. */
  wonByUserId: string | null
  /** valueCents no momento do Ganho — valor da venda. Null se não está ganho. */
  wonValueCents: number | null
  /** Primeiro contato: o primeiro de tarefa do lead concluída, comentário no
   * lead ou saída da primeira etapa do funil. Null = nunca contatado. */
  firstContactAt: Date | null
  /** Tags livres (ex: "Quente", "Frio") — um lead pode ter várias ao mesmo tempo. */
  tags: string[]
  notes: string | null
  /** Dados de qualificação do cliente — compartilhados por todas as propostas
   * desse lead (ver lead-proposal.repository.ts para entrada/prazo, que são
   * por-proposta). Null até o vendedor preencher a ficha. */
  profession: string | null
  incomeCents: number | null
  maritalStatus: string | null
  cpf: string | null
  createdAt: Date
  updatedAt: Date
}

export interface NewLeadInput {
  organizationId: string
  name: string
  phone: string
  email?: string | null
  segment: string
  valueCents: number
  quotaCount?: number
  source: string
  funnelId: string
  stageId: string
  assignedUserId?: string | null
  /** Só nas cópias (duplicateLeadRecord): o lead de origem do cliente. */
  clientId?: string | null
  tags?: string[]
  notes?: string | null
  profession?: string | null
  incomeCents?: number | null
  maritalStatus?: string | null
  cpf?: string | null
}

export interface UpdateLeadInput {
  name?: string
  phone?: string
  email?: string | null
  segment?: string
  valueCents?: number
  quotaCount?: number
  source?: string
  stageId?: string
  assignedUserId?: string | null
  /** true marca como Perdido (lostAt = agora); false reabre (lostAt = null). */
  lost?: boolean
  /** Motivo da perda — obrigatório com lost: true (ver UpdateLeadUseCase). */
  lostReason?: string
  /** true marca como Ganho (wonAt = agora); false reabre (wonAt = null). */
  won?: boolean
  tags?: string[]
  notes?: string | null
  profession?: string | null
  incomeCents?: number | null
  maritalStatus?: string | null
  cpf?: string | null
}

export interface LeadScopeFilter {
  /** Organizações visíveis nesta requisição — resolvidas a partir do DataScope. */
  organizationIds: string[]
  /** Presente apenas quando DataScope.OWN — restringe aos leads do próprio usuário. */
  assignedUserId?: string
  /** Supervisor com time — atribuídos a um destes usuários ou sem responsável. */
  teamUserIds?: string[]
  /** Só leads de funis destes tipos (Administrativo: só o ADM). */
  funnelKinds?: FunnelKind[]
}

export interface LeadListFilter extends LeadScopeFilter {
  funnelId?: string
  stageId?: string
  /** Busca livre por nome ou telefone. */
  search?: string
  /** Padrão 'aberto' quando ausente — ver LeadOutcomeFilter. */
  outcome?: LeadOutcomeFilter
  /** Retorna leads que tenham QUALQUER uma destas tags (overlap, não AND). */
  tags?: string[]
  /** Filtro opcional por responsável (filtro do Kanban, acima de Vendedor) —
   * diferente de assignedUserId, que é o escopo obrigatório do DataScope.OWN. */
  assignedTo?: string
}

export interface LeadListPage {
  items: LeadRecord[]
  total: number
  page: number
  pageSize: number
}

export interface AssignmentChange {
  leadId: string
  fromUserId: string | null
  toUserId: string | null
  changedByUserId: string
}

export interface AssignmentHistoryRecord {
  id: string
  leadId: string
  fromUserId: string | null
  toUserId: string | null
  changedByUserId: string
  changedAt: Date
}

export interface LeadCommentRecord {
  id: string
  leadId: string
  userId: string
  text: string
  createdAt: Date
}

export interface NewLeadCommentInput {
  leadId: string
  userId: string
  text: string
}

/** Vendas contam pra quem era o responsável no momento do Ganho
 * (wonByUserId), pelo valor daquele momento (wonValueCents) — reatribuir ou
 * editar o lead depois não move a venda. */
export interface WonValueFilter {
  organizationId: string
  /** Quem ganhou (wonByUserId), não o responsável atual. */
  assignedUserId?: string
  wonFrom: Date
  wonTo: Date
}

export interface ILeadRepository {
  list(filter: LeadListFilter, page: number, pageSize: number): Promise<LeadListPage>

  /** Retorna null se não existir ou se estiver fora do escopo. */
  findById(id: string, scope: LeadScopeFilter): Promise<LeadRecord | null>

  create(input: NewLeadInput): Promise<LeadRecord>

  /** Retorna null se o lead não existir ou estiver fora do escopo. */
  update(id: string, scope: LeadScopeFilter, input: UpdateLeadInput): Promise<LeadRecord | null>

  /** Retorna false se o lead não existir ou estiver fora do escopo. */
  delete(id: string, scope: LeadScopeFilter): Promise<boolean>

  /** Lead existente com este telefone na organização (compara só os dígitos,
   * ignora formatação), ou null se não houver — usado pra impedir 2 leads com
   * o mesmo telefone na mesma org (CreateLeadUseCase/UpdateLeadUseCase).
   * excludeLeadId ignora o próprio lead ao validar uma edição de telefone. */
  findByPhone(
    organizationId: string,
    phone: string,
    excludeLeadId?: string,
  ): Promise<LeadRecord | null>

  /** Registra uma mudança de responsável para auditoria (AGENTS.md §10). */
  recordAssignmentChange(change: AssignmentChange): Promise<void>

  /** Histórico de mudanças de responsável, mais recente primeiro. */
  listAssignmentHistory(leadId: string): Promise<AssignmentHistoryRecord[]>

  /** Comentários/anotações internas do lead, mais recente primeiro. */
  listComments(leadId: string): Promise<LeadCommentRecord[]>

  createComment(input: NewLeadCommentInput): Promise<LeadCommentRecord>

  /** Grava o primeiro contato (firstContactAt = at) só se ainda for null —
   * chamado pelos use cases nos 3 eventos de contato: tarefa do lead
   * concluída, comentário no lead e saída da primeira etapa do funil. */
  markFirstContact(leadId: string, at: Date): Promise<void>

  /** Soma de wonValueCents (valor do crédito no Ganho) dos leads marcados como Ganho em
   * [wonFrom, wonTo) no funil padrão da organização — o funil comercial, base
   * do "realizado" das metas de vendas. Leads de outros funis (ex: cópias do
   * "passar o bastão" no pós-venda) não contam, pra não somar a mesma venda
   * duas vezes. Com assignedUserId, soma só as vendas de quem ganhou. */
  sumWonValueCentsInDefaultFunnel(filter: WonValueFilter): Promise<number>

  /** Quantos leads do funil padrão foram marcados como Ganho em [wonFrom,
   * wonTo) — mesmo recorte de sumWonValueCentsInDefaultFunnel (base do tíquete
   * médio do início). */
  countWonInDefaultFunnel(filter: WonValueFilter): Promise<number>

  /** Valor e quantidade de Ganhos no funil padrão em [wonFrom, wonTo), por
   * quem ganhou (wonByUserId), numa consulta só (rankings: evita uma ida ao banco por
   * vendedor). Quem não ganhou nada não aparece no mapa. */
  wonTotalsByAssigneeInDefaultFunnel(
    filter: Omit<WonValueFilter, 'assignedUserId'>,
  ): Promise<Map<string, WonTotals>>
}

export interface WonTotals {
  cents: number
  count: number
}
