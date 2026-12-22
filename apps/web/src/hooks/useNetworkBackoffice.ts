// useNetworkBackoffice — server state do kanban ADM da rede (ADR-04).
//
// Funis e cards de cada Representação usam as mesmas chaves do Kanban
// (['funnels', org] e ['leads', org, params]): o que o LeadModal invalida ao
// mexer num card (dentro da Representação) já atualiza o board da rede.

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { type Funnel, type FunnelKind, listFunnels } from '../lib/funnels-api'
import {
  type LeadListPage,
  type ListLeadsParams,
  type OutcomeFilter,
  listLeads,
  updateLead,
} from '../lib/leads-api'
import { getMembershipIn, listNetworkRepresentations } from '../lib/network-backoffice-api'
import type { RepresentationBoardData } from '../lib/network-board'

/** Cards em aberto do funil — o board mostra no máximo isto por Representação. */
export const NETWORK_BOARD_PAGE_SIZE = 100

const BOARD_REFETCH_MS = 60_000

export function useNetworkRepresentationsQuery(masterOrganizationId: string | null) {
  return useQuery({
    queryKey: ['network', 'backoffice', 'representations', masterOrganizationId],
    queryFn: () => listNetworkRepresentations(masterOrganizationId as string),
    enabled: Boolean(masterOrganizationId),
    staleTime: 5 * 60_000,
  })
}

export interface NetworkBoardState {
  data: RepresentationBoardData[]
  isLoading: boolean
  /** Representações cujo funil ou cards não carregaram. */
  failedNames: string[]
}

export function useNetworkBoard(
  representations: readonly { id: string; name: string }[],
  kind: FunnelKind = 'BACKOFFICE',
  filters: { outcome?: OutcomeFilter; search?: string } = {},
): NetworkBoardState {
  const funnels = useQueries({
    queries: representations.map((rep) => ({
      queryKey: ['funnels', rep.id] as const,
      queryFn: () => listFunnels(rep.id),
    })),
  })
  const admFunnels = funnels.map(
    (query) => query.data?.funnels.find((f) => f.kind === kind && f.isActive !== false) ?? null,
  )
  const leads = useQueries({
    queries: representations.map((rep, index) => {
      const funnelId = admFunnels[index]?.id
      const params: ListLeadsParams = {
        pageSize: NETWORK_BOARD_PAGE_SIZE,
        funnelId,
        outcome: filters.outcome ?? 'aberto',
        ...(filters.search ? { search: filters.search } : {}),
      }
      return {
        queryKey: ['leads', rep.id, params] as const,
        queryFn: () => listLeads(rep.id, params),
        enabled: Boolean(funnelId),
        refetchInterval: BOARD_REFETCH_MS,
      }
    }),
  })

  const data = representations.map((representation, index) => ({
    representation,
    funnel: admFunnels[index] ?? null,
    leads: leads[index]?.data?.items ?? [],
  }))
  const isLoading =
    funnels.some((q) => q.isLoading) ||
    leads.some((q, index) => Boolean(admFunnels[index]) && q.isLoading)
  const failedNames = representations
    .filter((_, index) => funnels[index]?.isError || leads[index]?.isError)
    .map((rep) => rep.name)
  return { data, isLoading, failedNames }
}

const NETWORK_KINDS: FunnelKind[] = ['COMMERCIAL', 'BACKOFFICE', 'POST_SALE']

/** Depois que o quadro aberto carrega, busca em segundo plano os cards dos
 * outros funis da rede (Comercial/ADM/Pós-venda, filtro padrão) — trocar de
 * aba mostra o quadro na hora em vez de refazer dezenas de pedidos. */
export function usePrefetchOtherNetworkBoards(
  representations: readonly { id: string }[],
  currentKind: FunnelKind,
  ready: boolean,
) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!ready) return
    for (const kind of NETWORK_KINDS) {
      if (kind === currentKind) continue
      for (const rep of representations) {
        const funnels = queryClient.getQueryData<{ funnels: Funnel[] }>(['funnels', rep.id])
        const funnelId = funnels?.funnels.find((f) => f.kind === kind && f.isActive !== false)?.id
        if (!funnelId) continue
        const params: ListLeadsParams = {
          pageSize: NETWORK_BOARD_PAGE_SIZE,
          funnelId,
          outcome: 'aberto',
        }
        void queryClient.prefetchQuery({
          queryKey: ['leads', rep.id, params],
          queryFn: () => listLeads(rep.id, params),
          staleTime: BOARD_REFETCH_MS,
        })
      }
    }
  }, [ready, currentKind, representations, queryClient])
}

/** Papel/permissões dentro da Representação — pra abrir o card nela. */
export function useMembershipInQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['auth', 'context', organizationId],
    queryFn: () => getMembershipIn(organizationId as string),
    enabled: Boolean(organizationId),
    staleTime: 5 * 60_000,
  })
}

/** Move um card de etapa dentro da Representação dele. */
export function useMoveNetworkCard() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      organizationId,
      leadId,
      stageId,
    }: {
      organizationId: string
      leadId: string
      stageId: string
    }) => updateLead(organizationId, leadId, { stageId }),
    // O card muda de coluna na hora; o servidor confirma por trás. Sem isso ele
    // ficava na coluna antiga até o PATCH e o refetch da Representação.
    onMutate: async ({ organizationId, leadId, stageId }) => {
      const key = ['leads', organizationId]
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueriesData<LeadListPage>({ queryKey: key })
      queryClient.setQueriesData<LeadListPage>({ queryKey: key }, (page) =>
        page && Array.isArray(page.items)
          ? {
              ...page,
              items: page.items.map((lead) => (lead.id === leadId ? { ...lead, stageId } : lead)),
            }
          : page,
      )
      return { previous }
    },
    onError: (_error, _variables, context) => {
      for (const [queryKey, data] of context?.previous ?? []) {
        queryClient.setQueryData(queryKey, data)
      }
    },
    onSettled: (_data, _error, { organizationId }) => {
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
      queryClient.invalidateQueries({ queryKey: ['funnels', organizationId] })
    },
  })
}
