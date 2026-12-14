// Motivos de perda — lista fixa da organização (organizations.lost_reasons),
// definida pelo Dono em Configurações, + a opção "Outro" com texto livre.
//
// Contrato (PATCH /leads/:id com lost: true):
//   { lost: true, lostReason: '<um item da lista da organização>' }
//   { lost: true, lostReason: 'Outro', lostReasonOther: '<texto livre>' }
//
// Compatibilidade: apps antigos (PWA já instalado, aba aberta antes do
// deploy) mandam o motivo como texto livre. Em vez de recusar, um texto fora
// da lista vira "Outro: <texto>" (e um item da lista com outra capitalização
// vira o item da lista) — perder o lead nunca falha por causa do motivo.
//
// O lead guarda o texto escolhido em leads.lost_reason: o próprio item da
// lista, ou "Outro: <texto>" — o prefixo deixa o painel agrupar todos os
// "Outro" num balde só sem depender da lista atual. "Outro" é reservado:
// sempre oferecido à parte e nunca entra na lista da organização.

import { ValidationError } from '@sylocrm/domain'

export const OTHER_LOST_REASON = 'Outro'
const OTHER_PREFIX = `${OTHER_LOST_REASON}: `

/** Lista nova de motivos (Configurações): sem vazios, sem repetidos (ignora
 * maiúsculas) e sem "Outro", que é sempre oferecido à parte. */
export function normalizeLostReasonList(reasons: readonly string[]): string[] {
  const seen = new Set<string>()
  const list: string[] = []
  for (const raw of reasons) {
    const reason = raw.trim()
    const key = reason.toLocaleLowerCase('pt-BR')
    if (!reason || key === OTHER_LOST_REASON.toLocaleLowerCase('pt-BR') || seen.has(key)) continue
    seen.add(key)
    list.push(reason)
  }
  return list
}

/** Texto que vai pra leads.lost_reason a partir do que o modal mandou, ou
 * ValidationError se o motivo não é da lista (nem "Outro" com texto). */
export function resolveLostReason(
  allowed: readonly string[],
  reason: string,
  other: string | undefined,
): string {
  const chosen = reason.trim()
  if (chosen === OTHER_LOST_REASON) {
    const text = other?.trim()
    if (!text) {
      throw new ValidationError([
        { field: 'lostReasonOther', message: 'Descreva o motivo da perda.' },
      ])
    }
    return `${OTHER_PREFIX}${text}`
  }
  if (!chosen) {
    throw new ValidationError([
      { field: 'lostReason', message: 'Escolha um motivo da lista ou "Outro".' },
    ])
  }
  const key = chosen.toLocaleLowerCase('pt-BR')
  const listed = allowed.find((item) => item.toLocaleLowerCase('pt-BR') === key)
  if (listed) return listed
  // Já veio no formato guardado ("Outro: …") ou é texto livre de app antigo.
  if (chosen.startsWith(OTHER_PREFIX)) return chosen
  return `${OTHER_PREFIX}${chosen}`
}
