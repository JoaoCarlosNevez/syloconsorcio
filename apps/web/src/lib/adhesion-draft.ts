// Rascunho da ficha de adesão no navegador: guarda o que está sendo digitado
// a cada mudança, pra recarregar a página (ou a internet cair no meio do
// autosave) não perder nada. Fica no sessionStorage, como a sessão do login:
// some quando a aba fecha e é apagado assim que a ficha salva no servidor.

import type { AdhesionForm } from './adhesion-checklist'

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function draftKey(organizationId: string, leadId: string): string {
  return `sylo:adhesion-draft:${organizationId}:${leadId}`
}

function defaultStorage(): DraftStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    // Navegador bloqueando o storage (modo privado restrito): sem rascunho.
    return null
  }
}

export function readAdhesionDraft(
  organizationId: string,
  leadId: string,
  storage: DraftStorage | null = defaultStorage(),
): AdhesionForm | null {
  const raw = storage?.getItem(draftKey(organizationId, leadId))
  if (!raw) return null
  try {
    const draft = JSON.parse(raw) as AdhesionForm
    return Array.isArray(draft?.quotas) && draft.quotas.length > 0 ? draft : null
  } catch {
    // Rascunho corrompido: descarta e usa o que está salvo no servidor.
    storage?.removeItem(draftKey(organizationId, leadId))
    return null
  }
}

export function writeAdhesionDraft(
  organizationId: string,
  leadId: string,
  form: AdhesionForm,
  storage: DraftStorage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(draftKey(organizationId, leadId), JSON.stringify(form))
  } catch {
    // Storage cheio: o autosave no servidor continua valendo.
  }
}

export function clearAdhesionDraft(
  organizationId: string,
  leadId: string,
  storage: DraftStorage | null = defaultStorage(),
): void {
  storage?.removeItem(draftKey(organizationId, leadId))
}
