// useCommissions — server state das comissões (web e PWA).

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type CommissionFilters,
  type NetworkCommissionFilters,
  type UpdateCommissionPayload,
  listCommissions,
  listMyCommissions,
  listNetworkCommissions,
  updateCommission,
} from '../lib/commissions-api'

export const COMMISSIONS_QUERY_KEY = ['commissions'] as const

/** Comissões do usuário logado. `month` 'YYYY-MM' (opcional). */
export function useMyCommissionsQuery(organizationId: string | null, month?: string) {
  return useQuery({
    queryKey: [...COMMISSIONS_QUERY_KEY, 'mine', organizationId, month ?? null],
    queryFn: () => listMyCommissions(organizationId as string, month),
    enabled: Boolean(organizationId),
  })
}

/** Comissões da equipe — só pra quem tem `commission.manage` (passe `enabled`).
 * Traz `sellers` pro filtro. Mantém o resultado anterior enquanto troca de
 * filtro, pra lista de vendedores não sumir do seletor. */
export function useTeamCommissionsQuery(
  organizationId: string | null,
  filters: CommissionFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      ...COMMISSIONS_QUERY_KEY,
      'team',
      organizationId,
      filters.month ?? null,
      filters.sellerUserId ?? null,
      filters.status ?? null,
    ],
    queryFn: () => listCommissions(organizationId as string, filters),
    enabled: Boolean(organizationId) && enabled,
    placeholderData: keepPreviousData,
  })
}

/** Comissões da rede (Master) — passe `enabled` só pra quem tem network.read.
 * Traz `sellers` e `organizations` pros filtros. */
export function useNetworkCommissionsQuery(
  organizationId: string | null,
  filters: NetworkCommissionFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      ...COMMISSIONS_QUERY_KEY,
      'network',
      organizationId,
      filters.month ?? null,
      filters.organizationId ?? null,
      filters.sellerUserId ?? null,
      filters.status ?? null,
    ],
    queryFn: () => listNetworkCommissions(organizationId as string, filters),
    enabled: Boolean(organizationId) && enabled,
    placeholderData: keepPreviousData,
  })
}

/** Confirmar, marcar paga, ajustar % ou data. O % volta pra ficha de adesão,
 * por isso também invalida os leads. */
export function useUpdateCommission(organizationId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCommissionPayload }) =>
      updateCommission(organizationId as string, id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COMMISSIONS_QUERY_KEY })
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
    },
  })
}
