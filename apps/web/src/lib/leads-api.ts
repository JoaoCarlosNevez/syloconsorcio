// Tipos e chamadas HTTP do módulo de Leads.
// Espelha o contrato de apps/api/src/routes/leads.route.ts — mantenha em sincronia.

import { apiClient } from './api-client'

/** aberto: pipeline ativo (nem ganho, nem perdido) — padrão. ganho: wonAt setado.
 * perdido: lostAt setado — exige a permission lead.manage_lost (Vendedor não tem).
 * todos: sem filtro (aberto+ganho+perdido juntos) — exige lead.manage_lost também,
 * já que inclui perdidos. Ganho/Perdido são independentes do estágio do funil. */
export type OutcomeFilter = 'aberto' | 'ganho' | 'perdido' | 'todos'

export interface Lead {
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
  stageChangedAt: string
  lostAt: string | null
  /** Motivo da perda (texto livre); null se não está perdido ou é antigo. */
  lostReason: string | null
  wonAt: string | null
  /** Dono e valor da venda no momento do Ganho (null se não está ganho).
   * Opcionais enquanto a API antiga (sem os campos) ainda responde. */
  wonByUserId?: string | null
  wonValueCents?: number | null
  /** ISO — primeiro contato (tarefa concluída, comentário ou saída da 1ª
   * etapa); null = nunca contatado. */
  firstContactAt?: string | null
  tags: string[]
  notes: string | null
  /** Dados de qualificação do cliente — compartilhados por todas as propostas
   * desse lead (ver LeadProposal para entrada/prazo, que são por-proposta).
   * Null até o vendedor preencher a ficha. */
  profession: string | null
  incomeCents: number | null
  maritalStatus: string | null
  cpf: string | null
  createdAt: string
  updatedAt: string
}

export interface LeadListPage {
  items: Lead[]
  total: number
  page: number
  pageSize: number
}

export interface ListLeadsParams {
  funnelId?: string
  stageId?: string
  search?: string
  page?: number
  pageSize?: number
  outcome?: OutcomeFilter
  /** Retorna leads que tenham QUALQUER uma destas tags (overlap, não AND). */
  tags?: string[]
  /** Só leads deste responsável — exige lead.assign (acima de Vendedor). */
  assignedTo?: string
}

export interface CreateLeadPayload {
  name: string
  phone: string
  email?: string | null
  segment: string
  valueCents: number
  quotaCount?: number
  source: string
  funnelId: string
  assignedUserId?: string | null
  notes?: string | null
  profession?: string | null
  incomeCents?: number | null
  maritalStatus?: string | null
  cpf?: string | null
}

export interface UpdateLeadPayload {
  name?: string
  phone?: string
  email?: string | null
  segment?: string
  valueCents?: number
  quotaCount?: number
  source?: string
  stageId?: string
  assignedUserId?: string | null
  /** true marca como Perdido; false reabre um lead perdido. */
  lost?: boolean
  /** Motivo da perda — obrigatório junto com lost: true: um item da lista da
   * organização (organization.lostReasons) ou "Outro" (ver lib/lost-reasons.ts). */
  lostReason?: string
  /** Texto livre quando lostReason é "Outro". */
  lostReasonOther?: string
  /** true marca como Ganho; false reabre um lead ganho. */
  won?: boolean
  tags?: string[]
  notes?: string | null
  profession?: string | null
  incomeCents?: number | null
  maritalStatus?: string | null
  cpf?: string | null
}

function toQueryString(params: ListLeadsParams): string {
  const search = new URLSearchParams()
  if (params.funnelId) search.set('funnelId', params.funnelId)
  if (params.stageId) search.set('stageId', params.stageId)
  if (params.search) search.set('search', params.search)
  if (params.page) search.set('page', String(params.page))
  if (params.pageSize) search.set('pageSize', String(params.pageSize))
  if (params.outcome) search.set('outcome', params.outcome)
  if (params.tags && params.tags.length > 0) search.set('tags', params.tags.join(','))
  if (params.assignedTo) search.set('assignedTo', params.assignedTo)
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

export function listLeads(
  organizationId: string,
  params: ListLeadsParams = {},
): Promise<LeadListPage> {
  return apiClient.get<LeadListPage>(`/leads${toQueryString(params)}`, { organizationId })
}

export function getLead(organizationId: string, id: string): Promise<Lead> {
  return apiClient.get<Lead>(`/leads/${id}`, { organizationId })
}

export function createLead(organizationId: string, payload: CreateLeadPayload): Promise<Lead> {
  return apiClient.post<Lead>('/leads', payload, { organizationId })
}

export function updateLead(
  organizationId: string,
  id: string,
  payload: UpdateLeadPayload,
): Promise<Lead> {
  return apiClient.patch<Lead>(`/leads/${id}`, payload, { organizationId })
}

export function deleteLead(organizationId: string, id: string): Promise<void> {
  return apiClient.delete<void>(`/leads/${id}`, { organizationId })
}

/** Cria uma cópia do lead no primeiro estágio de outro funil ("passar o bastão"). */
export function duplicateLead(
  organizationId: string,
  id: string,
  targetFunnelId: string,
): Promise<Lead> {
  return apiClient.post<Lead>(`/leads/${id}/duplicate`, { targetFunnelId }, { organizationId })
}

export interface AssignmentHistoryEntry {
  id: string
  fromUserId: string | null
  toUserId: string | null
  changedByUserId: string
  changedAt: string
}

export interface LeadComment {
  id: string
  leadId: string
  userId: string
  text: string
  createdAt: string
}

/** Lead movido de etapa — nomes como eram na hora da mudança. */
export interface LeadStageChange {
  id: string
  changedAt: string
  /** null se quem moveu foi removido da plataforma. */
  changedByUserId: string | null
  fromStage: string | null
  toStage: string | null
}

export interface LeadHistory {
  assignmentHistory: AssignmentHistoryEntry[]
  comments: LeadComment[]
  /** Mais recente primeiro; só desde que o log de atividades existe. */
  stageChanges: LeadStageChange[]
  /** Ganho/perdido/reaberto — mais recente primeiro; só desde o log. */
  outcomeChanges: LeadOutcomeChange[]
}

export interface LeadOutcomeChange {
  id: string
  changedAt: string
  changedByUserId: string | null
  outcome: 'won' | 'lost' | 'reopened'
  /** Valor do lead na hora (ganho/perdido). */
  valueCents: number | null
  reopenedFrom: 'won' | 'lost' | null
  /** Motivo da perda — só no 'lost' (null nos antigos). */
  reason: string | null
}

/** Ficha (checklist) de adesão do lead — dados da venda/plano e os pessoais
 * que o lead não tem. Nome, telefone, e-mail, profissão, renda e estado civil
 * ficam no próprio lead. Ver lead-adhesion.repository.ts no backend. */
/** Dados do plano de UMA cota — uma venda pode ter várias. */
/** Da parcela `from` até a `to`, cada uma de `valueCents` (ex: 1–12 a R$ 800). */
export interface InstallmentTier {
  from: number
  to: number
  valueCents: number
}

export interface AdhesionQuotaFields {
  administrator: string | null
  assetValueCents: number | null
  assetCode: string | null
  planTable: string | null
  assetType: string | null
  groupCode: string | null
  /** Número da cota dentro do grupo. */
  quotaNumber: string | null
  downPaymentCents: number | null
  prepaidInstallments: number | null
  paymentMethod: string | null
  /** Dia do mês do vencimento do boleto (1–31). */
  installmentDueDay: number | null
  /** Prazo do plano em meses. */
  termMonths: number | null
  /** Parcelas em faixas, em ordem (vazio = não informado). */
  installments: InstallmentTier[]
  /** Nº do contrato/proposta na administradora. */
  contractNumber: string | null
  /** "AAAA-MM-DD". */
  contractDate: string | null
  /** "AAAA-MM-DD". */
  paymentDate: string | null
  paidAmountCents: number | null
  bidCents: number | null
  /** Lance embutido, em % do crédito (30 = 30%). */
  embeddedPercent: number | null
  ownResourcesCents: number | null
  /** Comissão do vendedor nesta cota, em % (1.5 = 1,5%). null = não informada. */
  commissionPercent: number | null
}

/** Cota como vem da API — inclui quando a comissão foi confirmada (só leitura). */
export interface AdhesionQuota extends AdhesionQuotaFields {
  /** Confirmada pelo Dono/Supervisor: o vendedor não altera mais o %. */
  commissionConfirmedAt?: string | null
}

/** Ficha de adesão: dados da venda e pessoais (uma vez) + as cotas. */
export interface LeadAdhesionFields {
  sellerUserId: string | null
  birthplace: string | null
  spouseName: string | null
  phone2: string | null
  address: string | null
  zipCode: string | null
  preferredAdministrator: string | null
  contactHours: string | null
  notes: string | null
  quotas: AdhesionQuotaFields[]
}

export interface LeadAdhesion extends Omit<LeadAdhesionFields, 'quotas'> {
  quotas: AdhesionQuota[]
  leadId: string
  organizationId: string
  updatedByUserId: string | null
  createdAt: string
  updatedAt: string
}

export function getLeadAdhesion(
  organizationId: string,
  leadId: string,
): Promise<{ adhesion: LeadAdhesion | null }> {
  return apiClient.get<{ adhesion: LeadAdhesion | null }>(`/leads/${leadId}/adhesion`, {
    organizationId,
  })
}

/** Anexo da ficha: livre, com o nome que a pessoa deu (ex: "RG do cônjuge").
 * Quantos quiser por lead. */
export interface AdhesionDocument {
  id: string
  leadId: string
  /** Sempre preenchido (nos antigos, o rótulo do tipo). É o que a tela mostra. */
  name: string
  /** 'other' nos novos; os antigos guardam o tipo fixo de antes
   * (identity_document, email_print…). A tela não usa. */
  kind: string
  fileName: string
  contentType: string
  sizeBytes: number
  uploadedByUserId: string | null
  createdAt: string
  /** Link de leitura temporário (alguns minutos) — o bucket é privado. */
  url?: string
}

export function listAdhesionDocuments(
  organizationId: string,
  leadId: string,
): Promise<{ documents: AdhesionDocument[] }> {
  return apiClient.get<{ documents: AdhesionDocument[] }>(`/leads/${leadId}/adhesion/documents`, {
    organizationId,
  })
}

/** Acrescenta um anexo (não substitui). Nome vazio → a API usa o nome do
 * arquivo sem extensão. */
export function uploadAdhesionDocument(
  organizationId: string,
  leadId: string,
  name: string,
  file: File,
): Promise<{ document: AdhesionDocument }> {
  // "name" antes do arquivo: a API lê os campos que chegam antes dele.
  const formData = new FormData()
  formData.append('name', name.trim())
  formData.append('file', file)
  return apiClient.post<{ document: AdhesionDocument }>(
    `/leads/${leadId}/adhesion/documents`,
    formData,
    { organizationId },
  )
}

/** Renomeia um anexo. Nome vazio → 400; a API corta em 120 caracteres. */
export function renameAdhesionDocument(
  organizationId: string,
  leadId: string,
  documentId: string,
  name: string,
): Promise<{ document: AdhesionDocument }> {
  return apiClient.patch<{ document: AdhesionDocument }>(
    `/leads/${leadId}/adhesion/documents/${documentId}`,
    { name: name.trim() },
    { organizationId },
  )
}

export function deleteAdhesionDocument(
  organizationId: string,
  leadId: string,
  documentId: string,
): Promise<void> {
  return apiClient.delete<void>(`/leads/${leadId}/adhesion/documents/${documentId}`, {
    organizationId,
  })
}

export function saveLeadAdhesion(
  organizationId: string,
  leadId: string,
  fields: LeadAdhesionFields,
): Promise<{ adhesion: LeadAdhesion }> {
  return apiClient.put<{ adhesion: LeadAdhesion }>(`/leads/${leadId}/adhesion`, fields, {
    organizationId,
  })
}

export function getLeadHistory(organizationId: string, leadId: string): Promise<LeadHistory> {
  return apiClient.get<LeadHistory>(`/leads/${leadId}/history`, { organizationId })
}

export function createLeadComment(
  organizationId: string,
  leadId: string,
  text: string,
): Promise<LeadComment> {
  return apiClient.post<LeadComment>(`/leads/${leadId}/comments`, { text }, { organizationId })
}

/** Proposta/simulação de crédito aprovada — entrada, prazo e parcelas são
 * por-proposta (o mesmo lead pode ter várias, com valores diferentes). As
 * parcelas são digitadas pelo vendedor, não calculadas. */
export interface LeadProposal {
  id: string
  leadId: string
  downPaymentCents: number
  termMonths: number
  /** Nome da tabela da administradora usada na simulação; null nas antigas. */
  tableName: string | null
  /** Faixas de parcelas em ordem, cobrindo 1..termMonths; null nas antigas. */
  installments: ProposalInstallmentRange[] | null
  /** Quem gerou a simulação; null nas propostas antigas sem autor conhecido. */
  createdByUserId: string | null
  /** Token do link público (/p/:token); null até alguém gerar o link. */
  shareToken: string | null
  /** Quantas vezes o cliente abriu o link. */
  viewCount: number
  lastViewedAt: string | null
  createdAt: string
}

/** Da parcela `from` até a `to` (inclusive), todas com o mesmo valor. */
export interface ProposalInstallmentRange {
  from: number
  to: number
  amountCents: number
}

export function listLeadProposals(
  organizationId: string,
  leadId: string,
): Promise<{ proposals: LeadProposal[] }> {
  return apiClient.get<{ proposals: LeadProposal[] }>(`/leads/${leadId}/proposals`, {
    organizationId,
  })
}

export interface CreateLeadProposalPayload {
  downPaymentCents: number
  termMonths: number
  tableName?: string | null
  installments?: ProposalInstallmentRange[] | null
}

export function createLeadProposal(
  organizationId: string,
  leadId: string,
  payload: CreateLeadProposalPayload,
): Promise<LeadProposal> {
  return apiClient.post<LeadProposal>(`/leads/${leadId}/proposals`, payload, { organizationId })
}

/** Gera (ou devolve o já existente) token do link público da proposta. */
export function shareLeadProposal(
  organizationId: string,
  leadId: string,
  proposalId: string,
): Promise<{ shareToken: string }> {
  return apiClient.post<{ shareToken: string }>(
    `/leads/${leadId}/proposals/${proposalId}/share`,
    undefined,
    { organizationId },
  )
}

/** URL que o vendedor manda pro cliente. */
export function proposalShareUrl(shareToken: string): string {
  return `${window.location.origin}/p/${shareToken}`
}

/** Proposta como o cliente vê pelo link — sem dados pessoais além do nome. */
export interface PublicProposal {
  organization: { name: string; iconUrl: string | null }
  consultantName: string | null
  client: { name: string }
  segment: string
  quotaCount: number
  valueCents: number
  tableName: string | null
  downPaymentCents: number
  termMonths: number
  installments: ProposalInstallmentRange[] | null
  createdAt: string
}

/** Sem login — abrir conta como uma visualização e avisa o vendedor. */
export function getPublicProposal(token: string): Promise<PublicProposal> {
  return apiClient.get<PublicProposal>(`/public/proposals/${encodeURIComponent(token)}`)
}

// ── Checklist do funil (ADM / Pós-venda) ────────────────────────────────────

export interface LeadChecklist {
  funnelKind: 'COMMERCIAL' | 'SALES' | 'BACKOFFICE' | 'POST_SALE'
  /** Pós-venda: parcela esperando "pagou / não pagou". */
  pendingPayment?: { title: string; dueAt: string } | null
  items: {
    key: string
    label: string
    checked: boolean
    checkedAt: string | null
    checkedByUserId: string | null
  }[]
}

export function getLeadChecklist(organizationId: string, leadId: string): Promise<LeadChecklist> {
  return apiClient.get<LeadChecklist>(`/leads/${leadId}/checklist`, { organizationId })
}

export function setLeadChecklistItem(
  organizationId: string,
  leadId: string,
  itemKey: string,
  checked: boolean,
): Promise<LeadChecklist> {
  return apiClient.put<LeadChecklist>(
    `/leads/${leadId}/checklist/${itemKey}`,
    { checked },
    { organizationId },
  )
}

/** Pós-venda: responde a parcela do mês (pagou / não pagou). */
export function answerInstallmentPayment(
  organizationId: string,
  leadId: string,
  paid: boolean,
): Promise<{ completedTasks: number }> {
  return apiClient.post<{ completedTasks: number }>(
    `/leads/${leadId}/installment-payment`,
    { paid },
    { organizationId },
  )
}
