// Ficha de adesão completa — exigida pra marcar Ganho no funil Comercial.
//
// Fonte única no backend da lista de campos obrigatórios. Espelha os
// obrigatórios do checklist do web (apps/web/src/lib/adhesion-checklist.ts:
// ADHESION_ITEMS e QUOTA_ITEMS) com os MESMOS rótulos e a MESMA ordem do
// adhesionProgress: venda → cotas → dados pessoais. Os documentos anexados
// NÃO entram (continuam só no progresso da tela).
//
// Dados pessoais que o lead já tem (nome, profissão, renda, e-mail, estado
// civil, telefone) vêm do lead; o resto, da ficha. Sem ficha (ou sem cota),
// conta como uma cota vazia — o Ganho fica bloqueado.

import { ValidationError } from '@sylocrm/domain'
import type { AdhesionQuotaFields, LeadAdhesionRecord } from '../ports/lead-adhesion.repository'
import type { LeadRecord } from '../ports/lead.repository'
import { isAdhesionFieldKey } from './adhesion-fields'

type Value = string | number | readonly unknown[] | null | undefined

function filled(value: Value): boolean {
  if (typeof value === 'number') return true
  if (Array.isArray(value)) return value.length > 0
  return typeof value === 'string' && value.trim() !== ''
}

/** Cônjuge é obrigatório pra casado(a) e união estável (mesma regra do web). */
export function needsSpouse(maritalStatus: string | null): boolean {
  return /casad|uni[aã]o/i.test(maritalStatus ?? '')
}

/** Obrigatórios de cada cota, na ordem do checklist. `field` = chave do
 * campo em adhesion-fields.ts (pra esconder no funil). */
export const REQUIRED_QUOTA_FIELDS: readonly {
  key: keyof AdhesionQuotaFields
  field: string
  label: string
}[] = [
  { key: 'administrator', field: 'quota.administrator', label: 'Administradora / intermediação' },
  { key: 'assetValueCents', field: 'quota.assetValue', label: 'Valor do bem' },
  { key: 'planTable', field: 'quota.planTable', label: 'Tabela / plano' },
  { key: 'assetType', field: 'quota.assetType', label: 'Tipo do bem' },
  { key: 'termMonths', field: 'quota.termMonths', label: 'Prazo (meses)' },
  { key: 'installments', field: 'quota.installments', label: 'Parcelas' },
  { key: 'paymentMethod', field: 'quota.paymentMethod', label: 'Forma de pagamento' },
  { key: 'commissionPercent', field: 'quota.commissionPercent', label: 'Comissão (%)' },
]

/** Rótulos do que falta pro Ganho, na ordem do adhesionProgress do web.
 * `hiddenFields`: campos escondidos no funil do lead — não travam. */
export function missingAdhesionForWin(
  lead: Pick<
    LeadRecord,
    'name' | 'profession' | 'incomeCents' | 'email' | 'maritalStatus' | 'phone'
  >,
  adhesion: Pick<
    LeadAdhesionRecord,
    'sellerUserId' | 'birthplace' | 'spouseName' | 'address' | 'zipCode' | 'quotas'
  > | null,
  hiddenFields: readonly string[] = [],
): string[] {
  // Só os campos que dá pra esconder (Vendedor e Nome ficam sempre).
  const hidden = new Set(hiddenFields.filter(isAdhesionFieldKey))
  const missing: string[] = []
  if (!filled(adhesion?.sellerUserId)) missing.push('Vendedor')

  const quotas: (AdhesionQuotaFields | null)[] =
    adhesion && adhesion.quotas.length > 0 ? adhesion.quotas : [null]
  const several = quotas.length > 1
  for (const [index, quota] of quotas.entries()) {
    for (const field of REQUIRED_QUOTA_FIELDS) {
      if (hidden.has(field.field) || filled(quota?.[field.key])) continue
      missing.push(several ? `Cota ${index + 1}: ${field.label}` : field.label)
    }
  }

  // [rótulo, valor, chave do campo] — Nome fica sempre.
  const personal: [string, Value, string][] = [
    ['Nome', lead.name, 'name'],
    ['Profissão', lead.profession, 'profession'],
    ['Renda', lead.incomeCents, 'income'],
    ['E-mail', lead.email, 'email'],
    ['Naturalidade', adhesion?.birthplace, 'birthplace'],
    ['Estado civil', lead.maritalStatus, 'maritalStatus'],
    // Sem o estado civil na ficha, o cônjuge também não trava.
    ...(needsSpouse(lead.maritalStatus) && !hidden.has('maritalStatus')
      ? ([['Cônjuge', adhesion?.spouseName, 'spouseName']] as [string, Value, string][])
      : []),
    ['Telefone', lead.phone, 'phone'],
    ['Endereço', adhesion?.address, 'address'],
    ['CEP atualizado', adhesion?.zipCode, 'zipCode'],
  ]
  for (const [label, value, field] of personal) {
    if (!hidden.has(field) && !filled(value)) missing.push(label)
  }
  return missing
}

/** Código da resposta HTTP pro front reconhecer o caso. */
export const ADHESION_INCOMPLETE_CODE = 'ADHESION_INCOMPLETE'

/** Ganho no Comercial com a ficha incompleta. É um ValidationError (quem só
 * trata esse tipo já responde 400 com a mensagem); a rota de leads responde
 * com o code ADHESION_INCOMPLETE e `missing` (rótulos prontos pra mostrar). */
export class AdhesionIncompleteError extends ValidationError {
  constructor(public readonly missing: readonly string[]) {
    super([
      {
        field: 'won',
        message: `Preencha a ficha de adesão antes do Ganho: falta ${missing.join(', ')}.`,
      },
    ])
    this.name = 'AdhesionIncompleteError'
  }
}
