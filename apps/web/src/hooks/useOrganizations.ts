// useOrganizations — server state do painel de Administração (Super Admin).
// Não confundir com useActiveOrganization (hooks/useOrganization.ts), que
// resolve a organização em que o usuário comum está operando.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type UpdateOrganizationPayload,
  createPlatformUser,
  createRepresentation,
  deleteOrganization,
  deletePlatformUser,
  getOrganizationFunnels,
  getOrganizationMembers,
  listOrganizations,
  listPlatformMembers,
  setFunnelAdhesionHiddenFields,
  setOrganizationArchived,
  updateOrganization,
  uploadOrganizationIcon,
} from '../lib/organizations-api'

export function useOrganizationsQuery() {
  return useQuery({
    queryKey: ['admin', 'organizations'],
    queryFn: listOrganizations,
  })
}

export function useCreateRepresentation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createRepresentation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] })
    },
  })
}

export function useOrganizationMembersQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['admin', 'organizations', organizationId, 'members'],
    queryFn: () => getOrganizationMembers(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

export function useOrganizationFunnelsQuery(organizationId: string | null) {
  return useQuery({
    queryKey: ['admin', 'organizations', organizationId, 'funnels'],
    queryFn: () => getOrganizationFunnels(organizationId as string),
    enabled: Boolean(organizationId),
  })
}

export function useSetFunnelAdhesionFields(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { funnelId: string; hiddenFields: string[] }) =>
      setFunnelAdhesionHiddenFields(organizationId, input.funnelId, input.hiddenFields),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'organizations', organizationId, 'funnels'],
      })
      // Se o Super Admin também é da organização, a ficha dele já reflete.
      void queryClient.invalidateQueries({ queryKey: ['funnels'] })
    },
  })
}

export function useUpdateOrganization(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateOrganizationPayload) => updateOrganization(organizationId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] })
    },
  })
}

export function useUploadOrganizationIcon(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => uploadOrganizationIcon(organizationId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] })
    },
  })
}

export function usePlatformMembersQuery() {
  return useQuery({
    queryKey: ['admin', 'platform-members'],
    queryFn: listPlatformMembers,
  })
}

export function useCreatePlatformUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createPlatformUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'platform-members'] })
    },
  })
}

export function useDeletePlatformUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deletePlatformUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'platform-members'] })
    },
  })
}

export function useDeleteOrganization() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteOrganization,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin'] })
      // A troca de empresa do próprio Super Admin pode perder a organização.
      queryClient.invalidateQueries({ queryKey: ['auth', 'memberships'] })
    },
  })
}

export function useSetOrganizationArchived(organizationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (archived: boolean) => setOrganizationArchived(organizationId, archived),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] })
      // A troca de empresa do próprio Super Admin pode ganhar/perder a organização.
      queryClient.invalidateQueries({ queryKey: ['auth', 'memberships'] })
    },
  })
}
