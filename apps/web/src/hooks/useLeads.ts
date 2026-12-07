// useLeads — server state do módulo de Leads via TanStack Query (ADR-04).
// Nunca guardar leads em useState — o board do Kanban sincroniza a partir daqui.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type CreateLeadPayload,
  type CreateLeadProposalPayload,
  type LeadAdhesionFields,
  type LeadHistory,
  type LeadListPage,
  type LeadProposal,
  type ListLeadsParams,
  type UpdateLeadPayload,
  answerInstallmentPayment,
  createLead,
  createLeadComment,
  createLeadProposal,
  deleteAdhesionDocument,
  deleteLead,
  duplicateLead,
  getLead,
  getLeadAdhesion,
  getLeadChecklist,
  getLeadHistory,
  listAdhesionDocuments,
  listLeadProposals,
  listLeads,
  renameAdhesionDocument,
  saveLeadAdhesion,
  setLeadChecklistItem,
  shareLeadProposal,
  updateLead,
  uploadAdhesionDocument,
} from '../lib/leads-api'

function leadsQueryKey(organizationId: string | null, params: ListLeadsParams) {
  return ['leads', organizationId, params] as const
}

export function useLeadsQuery(
  organizationId: string | null,
  params: ListLeadsParams = {},
  /** Mantém a lista anterior na tela enquanto a nova carrega (busca, troca
   * de filtro) — só no mesmo funil; trocar de funil mostra o carregamento. */
  options: { keepPrevious?: boolean; enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: leadsQueryKey(organizationId, params),
    queryFn: () => listLeads(organizationId as string, params),
    enabled: Boolean(organizationId) && (options.enabled ?? true),
    placeholderData: (previous: LeadListPage | undefined, previousQuery) => {
      if (!options.keepPrevious || !previousQuery) return undefined
      const [, previousOrg, previousParams] = previousQuery.queryKey
      return previousOrg === organizationId && previousParams.funnelId === params.funnelId
        ? keepPreviousData(previous)
        : undefined
    },
  })
}

/** Um lead só (app do celular) — mesmo prefixo de chave da lista, então as
 * mutations que invalidam ['leads', org] atualizam aqui também. */
export function useLeadQuery(organizationId: string | null, leadId: string) {
  return useQuery({
    queryKey: ['leads', organizationId, 'detail', leadId] as const,
    queryFn: () => getLead(organizationId as string, leadId),
    enabled: Boolean(organizationId) && Boolean(leadId),
  })
}

export function useCreateLead(organizationId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateLeadPayload) => createLead(organizationId as string, payload),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'me', 'monthly', organizationId] })
    },
  })
}

export function useUpdateLead(organizationId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateLeadPayload }) =>
      updateLead(organizationId as string, id, payload),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'me', 'monthly', organizationId] })
      // Contagem de leads por etapa — e o Ganho pode criar o funil ADM na
      // hora (organização que ainda não tinha), que precisa aparecer no seletor.
      queryClient.invalidateQueries({ queryKey: ['funnels', organizationId] })
      // Ganho cria as comissões das cotas; reabrir apaga as não pagas.
      queryClient.invalidateQueries({ queryKey: ['commissions'] })
    },
  })
}

export function useDeleteLead(organizationId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteLead(organizationId as string, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'me', 'monthly', organizationId] })
    },
  })
}

export function useDuplicateLead(organizationId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, targetFunnelId }: { id: string; targetFunnelId: string }) =>
      duplicateLead(organizationId as string, id, targetFunnelId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'me', 'monthly', organizationId] })
    },
  })
}

function leadHistoryQueryKey(organizationId: string | null, leadId: string) {
  return ['leads', organizationId, leadId, 'history'] as const
}

export function useLeadHistoryQuery(organizationId: string | null, leadId: string) {
  return useQuery<LeadHistory>({
    queryKey: leadHistoryQueryKey(organizationId, leadId),
    queryFn: () => getLeadHistory(organizationId as string, leadId),
    enabled: Boolean(organizationId) && Boolean(leadId),
  })
}

export function useCreateLeadComment(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (text: string) => createLeadComment(organizationId as string, leadId, text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: leadHistoryQueryKey(organizationId, leadId) })
    },
  })
}

function leadProposalsQueryKey(organizationId: string | null, leadId: string) {
  return ['leads', organizationId, leadId, 'proposals'] as const
}

export function useLeadProposalsQuery(organizationId: string | null, leadId: string) {
  return useQuery<{ proposals: LeadProposal[] }>({
    queryKey: leadProposalsQueryKey(organizationId, leadId),
    queryFn: () => listLeadProposals(organizationId as string, leadId),
    enabled: Boolean(organizationId) && Boolean(leadId),
  })
}

function leadAdhesionQueryKey(organizationId: string | null, leadId: string) {
  return ['leads', organizationId, leadId, 'adhesion'] as const
}

export function useLeadAdhesionQuery(organizationId: string | null, leadId: string) {
  return useQuery({
    queryKey: leadAdhesionQueryKey(organizationId, leadId),
    queryFn: () => getLeadAdhesion(organizationId as string, leadId),
    enabled: Boolean(organizationId) && Boolean(leadId),
  })
}

function adhesionDocumentsQueryKey(organizationId: string | null, leadId: string) {
  return ['leads', organizationId, leadId, 'adhesion-documents'] as const
}

export function useAdhesionDocumentsQuery(organizationId: string | null, leadId: string) {
  return useQuery({
    queryKey: adhesionDocumentsQueryKey(organizationId, leadId),
    queryFn: () => listAdhesionDocuments(organizationId as string, leadId),
    enabled: Boolean(organizationId) && Boolean(leadId),
    // Os links de leitura duram 10 min — renova antes de vencerem.
    staleTime: 5 * 60 * 1000,
    refetchInterval: 8 * 60 * 1000,
  })
}

export function useUploadAdhesionDocument(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, file }: { name: string; file: File }) =>
      uploadAdhesionDocument(organizationId as string, leadId, name, file),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adhesionDocumentsQueryKey(organizationId, leadId),
      })
    },
  })
}

export function useRenameAdhesionDocument(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ documentId, name }: { documentId: string; name: string }) =>
      renameAdhesionDocument(organizationId as string, leadId, documentId, name),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adhesionDocumentsQueryKey(organizationId, leadId),
      })
    },
  })
}

export function useDeleteAdhesionDocument(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (documentId: string) =>
      deleteAdhesionDocument(organizationId as string, leadId, documentId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adhesionDocumentsQueryKey(organizationId, leadId),
      })
    },
  })
}

export function useSaveLeadAdhesion(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (fields: LeadAdhesionFields) =>
      saveLeadAdhesion(organizationId as string, leadId, fields),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: leadAdhesionQueryKey(organizationId, leadId) })
      // O % de comissão da cota atualiza a comissão (depois do Ganho).
      queryClient.invalidateQueries({ queryKey: ['commissions'] })
    },
  })
}

export function useShareLeadProposal(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (proposalId: string) =>
      shareLeadProposal(organizationId as string, leadId, proposalId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: leadProposalsQueryKey(organizationId, leadId) })
    },
  })
}

export function useCreateLeadProposal(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateLeadProposalPayload) =>
      createLeadProposal(organizationId as string, leadId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: leadProposalsQueryKey(organizationId, leadId) })
    },
  })
}

function leadChecklistQueryKey(organizationId: string | null, leadId: string) {
  return ['leads', organizationId, leadId, 'checklist'] as const
}

export function useLeadChecklistQuery(
  organizationId: string | null,
  leadId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: leadChecklistQueryKey(organizationId, leadId),
    queryFn: () => getLeadChecklist(organizationId as string, leadId),
    enabled: enabled && Boolean(organizationId) && Boolean(leadId),
  })
}

export function useSetLeadChecklistItem(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ itemKey, checked }: { itemKey: string; checked: boolean }) =>
      setLeadChecklistItem(organizationId as string, leadId, itemKey, checked),
    onSuccess: (view) => {
      queryClient.setQueryData(leadChecklistQueryKey(organizationId, leadId), view)
      // Marcar pode mover o card de etapa e liberar conquistas.
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['funnels', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useAnswerInstallmentPayment(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (paid: boolean) => answerInstallmentPayment(organizationId as string, leadId, paid),
    onSuccess: () => {
      // Conclui a tarefa, pode marcar parcela e mover o card de etapa.
      queryClient.invalidateQueries({ queryKey: leadChecklistQueryKey(organizationId, leadId) })
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['funnels', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
