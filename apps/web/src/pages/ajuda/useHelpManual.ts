// useHelpManual — o manual podado pra membership ativa, com busca e a seção
// em destaque no índice. Toda a lógica da aba Ajuda fica aqui; a tela só
// desenha.

import { useMemo, useState } from 'react'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { isNetworkOrganization, networkLevelName } from '../../lib/network-level'
import { HELP_MANUAL } from './help-content'
import { filterManual, searchManual, viewerFromMembership } from './help-filter'
import type { HelpSection } from './help-types'

const ROLE_LABEL = {
  ADMIN: 'Dono',
  MANAGER: 'Supervisor',
  BACKOFFICE: 'Administrativo',
  SELLER: 'Vendedor',
} as const

export interface HelpManualState {
  isLoading: boolean
  hasError: boolean
  /** Como o papel aparece pro usuário ("Vendedor", "Master"…). */
  roleLabel: string | null
  /** Manual do papel, sem busca — alimenta o índice. */
  sections: HelpSection[]
  /** Manual do papel depois da busca — o que a tela mostra. */
  results: HelpSection[]
  query: string
  setQuery: (query: string) => void
  activeSectionId: string | null
  setActiveSectionId: (id: string | null) => void
}

export function useHelpManual(): HelpManualState {
  const { membership, isLoading: isLoadingOrganization, error } = useActiveOrganization()
  const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser()
  const [query, setQuery] = useState('')
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)

  const isPlatformAdmin = currentUser?.isPlatformAdmin === true

  const sections = useMemo(
    () => filterManual(HELP_MANUAL, viewerFromMembership(membership, isPlatformAdmin)),
    [membership, isPlatformAdmin],
  )

  const results = useMemo(() => searchManual(sections, query), [sections, query])

  const roleLabel = membership
    ? isNetworkOrganization(membership.organizationType)
      ? networkLevelName(membership.organizationType)
      : ROLE_LABEL[membership.role]
    : null

  return {
    isLoading: isLoadingOrganization || isLoadingUser,
    hasError: Boolean(error),
    roleLabel,
    sections,
    results,
    query,
    setQuery,
    activeSectionId,
    setActiveSectionId,
  }
}
