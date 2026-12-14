// Motivos de perda — espelha packages/application/src/leads/lost-reasons.ts.
//
// O modal de Perdido oferece a lista fixa da organização (Configurações >
// Organização, só o Dono edita) + "Outro", que pede um texto livre. A API
// recebe { lost: true, lostReason } ou { lost: true, lostReason: 'Outro',
// lostReasonOther } e guarda "Outro: <texto>" no lead.

export const OTHER_LOST_REASON = 'Outro'

/** Escolha do modal de Perdido: o motivo selecionado e, se for "Outro", o texto. */
export interface LostReasonDraft {
  reason: string
  other: string
}

export const EMPTY_LOST_REASON_DRAFT: LostReasonDraft = { reason: '', other: '' }

/** Opções do select: a lista da organização e "Outro" no fim. */
export function lostReasonOptions(reasons: readonly string[] | undefined): string[] {
  return [...(reasons ?? []).filter((r) => r !== OTHER_LOST_REASON), OTHER_LOST_REASON]
}

/** Payload pra API, ou null se ainda falta escolher o motivo (ou o texto do "Outro"). */
export function lostReasonPayload(
  draft: LostReasonDraft,
): { lostReason: string; lostReasonOther?: string } | null {
  if (!draft.reason) return null
  if (draft.reason !== OTHER_LOST_REASON) return { lostReason: draft.reason }
  const other = draft.other.trim()
  return other ? { lostReason: OTHER_LOST_REASON, lostReasonOther: other } : null
}
