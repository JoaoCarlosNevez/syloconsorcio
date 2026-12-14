// Campos da ficha de adesão que o Super Admin pode esconder em cada funil
// (funnels.adhesion_hidden_fields). Campo escondido some da ficha, do
// progresso, do texto pra administradora e deixa de travar o Ganho.
//
// As chaves são as do formulário do web (apps/web/src/lib/adhesion-checklist.ts:
// ADHESION_ITEMS e, com o prefixo "quota.", QUOTA_ITEMS) — a mesma lista vive
// lá em ADHESION_FIELD_OPTIONS. Vendedor e Nome ficam sempre.

export interface AdhesionFieldOption {
  key: string
  label: string
  group: 'pessoais' | 'cota' | 'preferencias'
}

export const ADHESION_FIELD_OPTIONS: readonly AdhesionFieldOption[] = [
  { key: 'profession', label: 'Profissão', group: 'pessoais' },
  { key: 'income', label: 'Renda', group: 'pessoais' },
  { key: 'email', label: 'E-mail', group: 'pessoais' },
  { key: 'birthplace', label: 'Naturalidade', group: 'pessoais' },
  { key: 'maritalStatus', label: 'Estado civil', group: 'pessoais' },
  { key: 'spouseName', label: 'Cônjuge', group: 'pessoais' },
  { key: 'phone', label: 'Telefone', group: 'pessoais' },
  { key: 'phone2', label: 'Telefone 2', group: 'pessoais' },
  { key: 'address', label: 'Endereço', group: 'pessoais' },
  { key: 'zipCode', label: 'CEP atualizado', group: 'pessoais' },
  { key: 'quota.administrator', label: 'Administradora / intermediação', group: 'cota' },
  { key: 'quota.assetValue', label: 'Valor do bem', group: 'cota' },
  { key: 'quota.assetCode', label: 'Código do bem', group: 'cota' },
  { key: 'quota.planTable', label: 'Tabela / plano', group: 'cota' },
  { key: 'quota.assetType', label: 'Tipo do bem', group: 'cota' },
  { key: 'quota.groupCode', label: 'Grupo', group: 'cota' },
  { key: 'quota.quotaNumber', label: 'Número da cota', group: 'cota' },
  { key: 'quota.downPayment', label: 'Entrada', group: 'cota' },
  { key: 'quota.termMonths', label: 'Prazo (meses)', group: 'cota' },
  { key: 'quota.installments', label: 'Parcelas', group: 'cota' },
  { key: 'quota.prepaidInstallments', label: 'Parcelas antecipadas', group: 'cota' },
  { key: 'quota.paymentMethod', label: 'Forma de pagamento', group: 'cota' },
  { key: 'quota.installmentDueDay', label: 'Dia do vencimento do boleto', group: 'cota' },
  { key: 'quota.contractNumber', label: 'Nº do contrato/proposta', group: 'cota' },
  { key: 'quota.contractDate', label: 'Data do contrato', group: 'cota' },
  { key: 'quota.paymentDate', label: 'Data do pagamento', group: 'cota' },
  { key: 'quota.paidAmount', label: 'Valor pago', group: 'cota' },
  { key: 'quota.bid', label: 'Lance', group: 'cota' },
  { key: 'quota.embeddedPercent', label: 'Embutido (%)', group: 'cota' },
  { key: 'quota.ownResources', label: 'Recursos próprios', group: 'cota' },
  { key: 'quota.commissionPercent', label: 'Comissão (%)', group: 'cota' },
  { key: 'preferredAdministrator', label: 'Preferência de administradora', group: 'preferencias' },
  { key: 'contactHours', label: 'Horários disponíveis para contato', group: 'preferencias' },
  { key: 'notes', label: 'Observação', group: 'preferencias' },
]

const KNOWN = new Set(ADHESION_FIELD_OPTIONS.map((option) => option.key))

export function isAdhesionFieldKey(key: string): boolean {
  return KNOWN.has(key)
}

/** Sem repetidos, na ordem da lista de opções. */
export function normalizeHiddenAdhesionFields(keys: readonly string[]): string[] {
  const wanted = new Set(keys)
  return ADHESION_FIELD_OPTIONS.filter((option) => wanted.has(option.key)).map((o) => o.key)
}
