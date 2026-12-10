// O que impede marcar Ganho no Comercial: a ficha de adesão SALVA precisa ter
// os obrigatórios (dados da venda, pessoais e de cada cota, com a Comissão).
// Os anexos não travam. A API confere de novo (400 ADHESION_INCOMPLETE).

import type { CardData } from '../data/kanban-mock'
import { buildAdhesionForm, wonBlockers } from '../lib/adhesion-checklist'
import type { LeadProposal } from '../lib/leads-api'
import { useLeadAdhesionQuery } from './useLeads'

/** Rótulos que faltam (vazio = pode ganhar); null enquanto a ficha carrega
 * ou quando a regra não se aplica (`enabled` false). */
export function useWonBlockers(
  organizationId: string | null,
  card: CardData,
  latestProposal: LeadProposal | null,
  enabled: boolean,
  /** Campos da ficha escondidos no funil — não travam. */
  hiddenFields: readonly string[] = [],
): string[] | null {
  const { data } = useLeadAdhesionQuery(enabled ? organizationId : null, card.id)
  if (!enabled || !data) return null
  return wonBlockers(
    data.adhesion ? buildAdhesionForm(card, data.adhesion, latestProposal) : null,
    hiddenFields,
  )
}
