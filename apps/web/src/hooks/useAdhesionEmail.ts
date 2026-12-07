// useAdhesionEmail — envio da ficha de adesão pelo CRM (TanStack Query).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type SendAdhesionEmailPayload,
  getAdhesionEmailStatus,
  sendAdhesionEmail,
} from '../lib/adhesion-email-api'

export function useAdhesionEmailStatus() {
  return useQuery({
    queryKey: ['adhesion-email', 'status'],
    queryFn: getAdhesionEmailStatus,
    staleTime: 5 * 60 * 1000,
  })
}

export function useSendAdhesionEmail(organizationId: string | null, leadId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SendAdhesionEmailPayload) =>
      sendAdhesionEmail(organizationId as string, leadId, payload),
    onSettled: () => {
      // O envio entra no histórico do lead.
      queryClient.invalidateQueries({ queryKey: ['leads', organizationId] })
    },
  })
}
