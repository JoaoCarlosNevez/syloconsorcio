// Checklist de adesão — o que o vendedor precisa ter em mãos pra fazer a
// adesão na administradora. Lógica pura (sem React): os campos, quais são
// obrigatórios, o progresso e o texto pra colar no portal da administradora.
//
// Uma venda pode ter VÁRIAS cotas (ex: 2 grupos pra fechar o valor): os dados
// da venda e pessoais aparecem uma vez; os do plano, uma vez por cota. Ao
// marcar Ganho, cada cota vira um card no ADM.

import type { CardData } from '../data/kanban-mock'
import { ApiError } from './api-client'
import { centsToMoneyInput, formatBRL, parseValueToCents } from './lead-adapters'
import type {
  AdhesionQuota,
  AdhesionQuotaFields,
  InstallmentTier,
  LeadAdhesion,
  LeadAdhesionFields,
  LeadProposal,
  UpdateLeadPayload,
} from './leads-api'

/** Uma faixa de parcelas como o usuário digita: da parcela `from` até a `to`,
 * cada uma de `value` (dinheiro com máscara). */
export interface InstallmentTierForm {
  from: string
  to: string
  value: string
}

export const MAX_INSTALLMENT_TIERS = 10

/** Dados do plano de uma cota, como o usuário digita (dinheiro com máscara). */
export interface QuotaForm {
  administrator: string
  assetValue: string
  assetCode: string
  planTable: string
  assetType: string
  groupCode: string
  quotaNumber: string
  downPayment: string
  prepaidInstallments: string
  paymentMethod: string
  installmentDueDay: string
  /** Prazo do plano em meses, como digitado ("200"). */
  termMonths: string
  /** Parcelas em faixas. Parcela fixa = uma faixa só (1 até o prazo). */
  installments: InstallmentTierForm[]
  /** Dados do contrato (saem no e-mail da ficha). Datas em "AAAA-MM-DD"
   * (campo de data do navegador); dinheiro com máscara; embutido em %. */
  contractNumber: string
  contractDate: string
  paymentDate: string
  paidAmount: string
  bid: string
  embeddedPercent: string
  ownResources: string
  /** Comissão do vendedor nesta cota, como digitada ("1,5"). Vazio = não informada. */
  commissionPercent: string
  /** Só leitura (vem da API): quando o Dono ou o Supervisor confirmou a comissão.
   * Vazio = ainda não confirmada. Viaja com a cota se outra for removida. */
  commissionConfirmedAt: string
}

/** Valores do formulário, como o usuário digita. */
export interface AdhesionForm {
  sellerUserId: string
  name: string
  profession: string
  income: string
  email: string
  birthplace: string
  maritalStatus: string
  spouseName: string
  phone: string
  phone2: string
  address: string
  zipCode: string
  preferredAdministrator: string
  contactHours: string
  notes: string
  quotas: QuotaForm[]
}

export type AdhesionFieldKey = Exclude<keyof AdhesionForm, 'quotas'>
export type AdhesionSection = 'venda' | 'pessoais' | 'preferencias'

export interface AdhesionItem {
  key: AdhesionFieldKey
  label: string
  section: AdhesionSection
  /** Conta no progresso. Cônjuge só quando casado/união estável. */
  required: (form: AdhesionForm) => boolean
}

export interface QuotaItem {
  key: keyof QuotaForm
  label: string
  required: boolean
}

const always = () => true
const never = () => false

/** Cônjuge entra no checklist pra casado(a) e união estável. */
export function needsSpouse(maritalStatus: string): boolean {
  return /casad|uni[aã]o/i.test(maritalStatus)
}

export const ADHESION_ITEMS: AdhesionItem[] = [
  { key: 'sellerUserId', label: 'Vendedor', section: 'venda', required: always },
  { key: 'name', label: 'Nome', section: 'pessoais', required: always },
  { key: 'profession', label: 'Profissão', section: 'pessoais', required: always },
  { key: 'income', label: 'Renda', section: 'pessoais', required: always },
  { key: 'email', label: 'E-mail', section: 'pessoais', required: always },
  { key: 'birthplace', label: 'Naturalidade', section: 'pessoais', required: always },
  { key: 'maritalStatus', label: 'Estado civil', section: 'pessoais', required: always },
  {
    key: 'spouseName',
    label: 'Cônjuge',
    section: 'pessoais',
    required: (form) => needsSpouse(form.maritalStatus),
  },
  { key: 'phone', label: 'Telefone', section: 'pessoais', required: always },
  { key: 'phone2', label: 'Telefone 2', section: 'pessoais', required: never },
  { key: 'address', label: 'Endereço', section: 'pessoais', required: always },
  { key: 'zipCode', label: 'CEP atualizado', section: 'pessoais', required: always },
  {
    key: 'preferredAdministrator',
    label: 'Preferência de administradora',
    section: 'preferencias',
    required: never,
  },
  {
    key: 'contactHours',
    label: 'Horários disponíveis para contato',
    section: 'preferencias',
    required: never,
  },
  { key: 'notes', label: 'Observação', section: 'preferencias', required: never },
]

/** Campos de cada cota (dados do plano). */
export const QUOTA_ITEMS: QuotaItem[] = [
  { key: 'administrator', label: 'Administradora / intermediação', required: true },
  { key: 'assetValue', label: 'Valor do bem', required: true },
  { key: 'assetCode', label: 'Código do bem', required: false },
  { key: 'planTable', label: 'Tabela / plano', required: true },
  { key: 'assetType', label: 'Tipo do bem', required: true },
  { key: 'groupCode', label: 'Grupo', required: false },
  { key: 'quotaNumber', label: 'Número da cota', required: false },
  { key: 'downPayment', label: 'Entrada', required: false },
  { key: 'termMonths', label: 'Prazo (meses)', required: true },
  { key: 'installments', label: 'Parcelas', required: true },
  { key: 'prepaidInstallments', label: 'Parcelas antecipadas', required: false },
  { key: 'paymentMethod', label: 'Forma de pagamento', required: true },
  { key: 'installmentDueDay', label: 'Dia do vencimento do boleto', required: false },
  { key: 'contractNumber', label: 'Nº do contrato/proposta', required: false },
  { key: 'contractDate', label: 'Data do contrato', required: false },
  { key: 'paymentDate', label: 'Data do pagamento', required: false },
  { key: 'paidAmount', label: 'Valor pago', required: false },
  { key: 'bid', label: 'Lance', required: false },
  { key: 'embeddedPercent', label: 'Embutido (%)', required: false },
  { key: 'ownResources', label: 'Recursos próprios', required: false },
  // Interno da equipe — fica fora do texto da ficha (adhesionText).
  { key: 'commissionPercent', label: 'Comissão (%)', required: true },
]

/** Campos que o Super Admin pode esconder em cada funil (funnels.adhesion
 * HiddenFields). Espelha packages/application/src/leads/adhesion-fields.ts —
 * mesmas chaves ("quota." = campo de cada cota). Vendedor e Nome ficam sempre. */
export const ADHESION_FIELD_OPTIONS: readonly {
  key: string
  label: string
  group: 'pessoais' | 'cota' | 'preferencias'
}[] = [
  ...ADHESION_ITEMS.filter((item) => item.key !== 'sellerUserId' && item.key !== 'name').map(
    (item) => ({
      key: item.key,
      label: item.label,
      group: item.section === 'preferencias' ? ('preferencias' as const) : ('pessoais' as const),
    }),
  ),
  ...QUOTA_ITEMS.map((item) => ({
    key: `quota.${item.key}`,
    label: item.label,
    group: 'cota' as const,
  })),
]

/** Campos da ficha escondidos no funil (vazio = ficha completa). */
export type HiddenAdhesionFields = readonly string[]

export function shownAdhesionItems(hidden: HiddenAdhesionFields = []): AdhesionItem[] {
  return ADHESION_ITEMS.filter((item) => !hidden.includes(item.key))
}

export function shownQuotaItems(hidden: HiddenAdhesionFields = []): QuotaItem[] {
  return QUOTA_ITEMS.filter((item) => !hidden.includes(`quota.${item.key}`))
}

/** Obrigatórios que aparecem na ficha. Sem o estado civil, o cônjuge não conta. */
function requiredItems(form: AdhesionForm, hidden: HiddenAdhesionFields): AdhesionItem[] {
  return shownAdhesionItems(hidden).filter(
    (item) =>
      item.required(form) && !(item.key === 'spouseName' && hidden.includes('maritalStatus')),
  )
}

export const MAX_QUOTAS = 10

export const PAYMENT_METHOD_OPTIONS = [
  'Boleto',
  'Débito em conta',
  'Cartão de crédito',
  'PIX',
] as const

/** Atalhos de nome pros anexos da ficha (os anexos são livres e nomeados;
 * não contam no progresso nem travam o Ganho). */
export const ADHESION_DOCUMENT_NAME_SUGGESTIONS = [
  'RG / CNH',
  'CPF',
  'Comprovante de residência',
  'Print do e-mail',
  'Carta a punho',
  'Contrato social',
] as const

/** Máximo do nome de um anexo (a API corta no mesmo tamanho). */
export const ADHESION_DOCUMENT_NAME_MAX = 120

/** "RG frente.pdf" → "RG frente": nome sugerido ao anexar. */
export function documentBaseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  const base = dot > 0 ? fileName.slice(0, dot) : fileName
  return base.trim().slice(0, ADHESION_DOCUMENT_NAME_MAX)
}

export function isFilled(form: AdhesionForm, key: AdhesionFieldKey): boolean {
  return form[key].trim() !== ''
}

export function isQuotaFilled(quota: QuotaForm, key: keyof QuotaForm): boolean {
  // % fora de 0–100 não salva, então não conta como preenchido.
  if (key === 'commissionPercent') return parsePercent(quota.commissionPercent) !== null
  if (key === 'installments') {
    const tiers = quotaInstallmentTiers(quota)
    return tiers !== null && tiers.length > 0
  }
  if (key === 'termMonths') return termMonthsOrNull(quota.termMonths) !== null
  return quota[key].trim() !== ''
}

/** "200" → 200; vazio ou fora de 1–999 → null. */
export function termMonthsOrNull(raw: string): number | null {
  const months = Number.parseInt(raw, 10)
  return Number.isInteger(months) && months >= 1 && months <= 999 ? months : null
}

/** Faixa nova: começa logo depois da anterior e vai até o fim do prazo. */
export function nextInstallmentTier(quota: QuotaForm): InstallmentTierForm {
  const last = quota.installments[quota.installments.length - 1]
  const lastTo = last ? Number.parseInt(last.to, 10) : 0
  return {
    from: String(Number.isInteger(lastTo) && lastTo > 0 ? lastTo + 1 : 1),
    to: quota.termMonths.trim(),
    value: '',
  }
}

/** Troca o prazo. A última faixa acompanha o prazo quando terminava nele
 * (ou ainda estava em branco). */
export function withTermMonths(quota: QuotaForm, raw: string): QuotaForm {
  const termMonths = raw.replace(/\D/g, '').slice(0, 3)
  const lastIndex = quota.installments.length - 1
  const last = quota.installments[lastIndex]
  const follows = last && (last.to.trim() === '' || last.to === quota.termMonths)
  return {
    ...quota,
    termMonths,
    installments: follows
      ? quota.installments.map((tier, i) => (i === lastIndex ? { ...tier, to: termMonths } : tier))
      : quota.installments,
  }
}

/** Muda um campo de uma faixa (parcelas só dígitos; valor com máscara de R$
 * — `formatMoney` vem da tela). Mexer no "até" puxa o "de" da faixa seguinte. */
export function withTierChanged(
  quota: QuotaForm,
  index: number,
  field: keyof InstallmentTierForm,
  raw: string,
  formatMoney: (raw: string) => string,
): QuotaForm {
  const value = field === 'value' ? formatMoney(raw) : raw.replace(/\D/g, '').slice(0, 3)
  const installments = quota.installments.map((tier, i) => {
    if (i === index) return { ...tier, [field]: value }
    if (field === 'to' && i === index + 1 && value) {
      return { ...tier, from: String(Number.parseInt(value, 10) + 1) }
    }
    return tier
  })
  return { ...quota, installments }
}

/** Mais uma faixa. Se a última já ia até o fim do prazo, ela passa a terminar
 * em branco (a pessoa digita até onde vai) e a nova fica com o resto. */
export function withTierAdded(quota: QuotaForm): QuotaForm {
  if (quota.installments.length >= MAX_INSTALLMENT_TIERS) return quota
  const lastIndex = quota.installments.length - 1
  const last = quota.installments[lastIndex]
  const term = quota.termMonths.trim()
  if (last && term && last.to === term) {
    return {
      ...quota,
      installments: [
        ...quota.installments.map((tier, i) => (i === lastIndex ? { ...tier, to: '' } : tier)),
        { from: '', to: term, value: '' },
      ],
    }
  }
  return { ...quota, installments: [...quota.installments, nextInstallmentTier(quota)] }
}

/** Tira uma faixa — sempre sobra pelo menos uma. */
export function withTierRemoved(quota: QuotaForm, index: number): QuotaForm {
  if (quota.installments.length <= 1) return quota
  return { ...quota, installments: quota.installments.filter((_, i) => i !== index) }
}

/** Sem "até" nem valor = faixa em branco (o "de" vem preenchido sozinho). */
function emptyTier(tier: InstallmentTierForm): boolean {
  return !tier.to.trim() && !tier.value.trim()
}

/** Faixas digitadas → API. Linhas totalmente vazias são ignoradas. `null` =
 * alguma faixa incompleta, fora de ordem, pulando ou repetindo parcela. */
export function installmentTiers(tiers: readonly InstallmentTierForm[]): InstallmentTier[] | null {
  const result: InstallmentTier[] = []
  for (const tier of tiers) {
    if (emptyTier(tier)) continue
    const from = Number.parseInt(tier.from, 10)
    const to = Number.parseInt(tier.to, 10)
    const valueCents = tier.value.trim() ? parseValueToCents(tier.value) : null
    const previous = result[result.length - 1]
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > 999) {
      return null
    }
    if (valueCents === null || valueCents <= 0) return null
    if ((previous ? previous.to + 1 : from) !== from) return null
    result.push({ from, to, valueCents })
  }
  return result
}

/** Faixas de uma cota. A última faixa com o "até" em branco vai até o fim do
 * prazo — senão o valor digitado numa parcela fixa (prazo preenchido, "até"
 * vazio) era descartado ao salvar. */
export function quotaInstallmentTiers(
  quota: Pick<QuotaForm, 'installments' | 'termMonths'>,
): InstallmentTier[] | null {
  const term = termMonthsOrNull(quota.termMonths)
  const lastIndex = quota.installments.length - 1
  const tiers = quota.installments.map((tier, i) =>
    i === lastIndex && term !== null && !tier.to.trim() && tier.value.trim()
      ? { ...tier, to: String(term) }
      : tier,
  )
  return installmentTiers(tiers)
}

/** Faixas da proposta → faixas da ficha (com máscara de dinheiro). */
function proposalTiers(proposal: LeadProposal | null): InstallmentTierForm[] | null {
  const ranges = proposal?.installments ?? []
  if (ranges.length === 0) return null
  return ranges.map((range) => ({
    from: String(range.from),
    to: String(range.to),
    value: centsToMoneyInput(range.amountCents),
  }))
}

/** "R$ 534,92" (parcela fixa) ou "1ª a 12ª: R$ 800,00 · 13ª a 200ª: R$ 534,92". */
export function installmentsText(tiers: readonly InstallmentTier[]): string {
  if (tiers.length === 0) return ''
  const only = tiers[0]
  if (tiers.length === 1 && only) return `R$ ${centsToMoneyInput(only.valueCents)}`
  return tiers
    .map((tier) => `${tier.from}ª a ${tier.to}ª: R$ ${centsToMoneyInput(tier.valueCents)}`)
    .join(' · ')
}

export interface AdhesionProgress {
  done: number
  total: number
  /** Rótulos dos obrigatórios que faltam, na ordem do checklist. */
  missing: string[]
}

/** Obrigatórios da venda, de cada cota e pessoais que faltam (sem os anexos),
 * na ordem do checklist. */
function missingFields(form: AdhesionForm, hidden: HiddenAdhesionFields): string[] {
  const required = requiredItems(form, hidden)
  const requiredQuota = shownQuotaItems(hidden).filter((item) => item.required)
  const several = form.quotas.length > 1
  const quotaMissing = form.quotas.flatMap((quota, index) =>
    requiredQuota
      .filter((item) => !isQuotaFilled(quota, item.key))
      .map((item) => (several ? `Cota ${index + 1}: ${item.label}` : item.label)),
  )
  return [
    ...required
      .filter((item) => item.section === 'venda' && !isFilled(form, item.key))
      .map((item) => item.label),
    ...quotaMissing,
    ...required
      .filter((item) => item.section !== 'venda' && !isFilled(form, item.key))
      .map((item) => item.label),
  ]
}

/** Progresso: campos obrigatórios + obrigatórios de cada cota. Os anexos são
 * livres e não contam. */
export function adhesionProgress(
  form: AdhesionForm,
  hidden: HiddenAdhesionFields = [],
): AdhesionProgress {
  const required = requiredItems(form, hidden)
  const requiredQuota = shownQuotaItems(hidden).filter((item) => item.required)
  const missing = missingFields(form, hidden)
  const total = required.length + requiredQuota.length * form.quotas.length
  return { done: total - missing.length, total, missing }
}

export const NO_ADHESION_BLOCKER = 'Ficha de adesão'

/** O que impede marcar Ganho no Comercial: os obrigatórios da ficha (dados
 * da venda, pessoais e de cada cota, com a Comissão) — os anexos não travam.
 * `null` = o lead ainda não tem ficha salva. Vazio = pode ganhar. */
export function wonBlockers(
  form: AdhesionForm | null,
  hidden: HiddenAdhesionFields = [],
): string[] {
  if (!form) return [NO_ADHESION_BLOCKER]
  if (form.quotas.length === 0) return ['Cota', ...missingFields(form, hidden)]
  return missingFields(form, hidden)
}

/** `missing` do 400 ADHESION_INCOMPLETE (a API barrou o Ganho), ou null. */
export function adhesionMissingFromError(error: unknown): string[] | null {
  if (!(error instanceof ApiError) || error.code !== 'ADHESION_INCOMPLETE') return null
  const missing = error.body.missing
  return Array.isArray(missing)
    ? missing.filter((label): label is string => typeof label === 'string')
    : []
}

function moneyOrEmpty(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? '' : centsToMoneyInput(cents)
}

function numberOrEmpty(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

export function emptyQuota(): QuotaForm {
  return {
    administrator: '',
    assetValue: '',
    assetCode: '',
    planTable: '',
    assetType: '',
    groupCode: '',
    quotaNumber: '',
    downPayment: '',
    prepaidInstallments: '',
    paymentMethod: '',
    installmentDueDay: '',
    termMonths: '',
    installments: [{ from: '1', to: '', value: '' }],
    contractNumber: '',
    contractDate: '',
    paymentDate: '',
    paidAmount: '',
    bid: '',
    embeddedPercent: '',
    ownResources: '',
    commissionPercent: '',
    commissionConfirmedAt: '',
  }
}

/** "1.5" / "1,5%" → 1.5. Vazio, inválido ou fora de (0, 100] → null.
 * Arredonda em 2 casas, como a API guarda. */
export function parsePercent(raw: string): number | null {
  const clean = raw.replace('%', '').replace(',', '.').trim()
  if (!/^\d+(\.\d*)?$/.test(clean)) return null
  const value = Math.round(Number(clean) * 100) / 100
  return value > 0 && value <= 100 ? value : null
}

/** Máscara do campo de %: só dígitos e uma vírgula, no máximo 2 casas e 3
 * dígitos inteiros ("1.5" vira "1,5"). */
export function formatPercentInput(raw: string): string {
  const clean = raw.replace(/\./g, ',').replace(/[^\d,]/g, '')
  const [whole = '', ...rest] = clean.split(',')
  const integer = whole.slice(0, 3)
  if (rest.length === 0) return integer
  return `${integer || '0'},${rest.join('').slice(0, 2)}`
}

/** 1.5 → "1,5" (sem zeros à direita). */
export function percentToInput(value: number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return String(Math.round(value * 100) / 100).replace('.', ',')
}

/** O vendedor não altera o % de comissão já confirmada; o Dono e o Supervisor
 * (`commission.manage`) alteram sempre. A API também barra (403). */
export function isCommissionLocked(quota: QuotaForm, canManageCommissions: boolean): boolean {
  return !canManageCommissions && quota.commissionConfirmedAt !== ''
}

/** Mais uma cota na venda, já com o que costuma se repetir (administradora,
 * tipo, forma de pagamento e vencimento). Sem mudança no limite de cotas. */
export function withQuotaAdded(form: AdhesionForm): AdhesionForm {
  if (form.quotas.length >= MAX_QUOTAS) return form
  const base = form.quotas[form.quotas.length - 1] ?? emptyQuota()
  const next: QuotaForm = {
    ...emptyQuota(),
    administrator: base.administrator,
    commissionPercent: base.commissionPercent,
    assetType: base.assetType,
    paymentMethod: base.paymentMethod,
    installmentDueDay: base.installmentDueDay,
    termMonths: base.termMonths,
    installments: base.installments.map((tier) => ({ ...tier })),
  }
  return { ...form, quotas: [...form.quotas, next] }
}

/** Tira a cota `index` — a venda sempre fica com pelo menos uma. */
export function withQuotaRemoved(form: AdhesionForm, index: number): AdhesionForm {
  if (form.quotas.length <= 1 || index < 0 || index >= form.quotas.length) return form
  return { ...form, quotas: form.quotas.filter((_, i) => i !== index) }
}

function quotaToForm(quota: AdhesionQuota): QuotaForm {
  return {
    administrator: quota.administrator ?? '',
    assetValue: moneyOrEmpty(quota.assetValueCents),
    assetCode: quota.assetCode ?? '',
    planTable: quota.planTable ?? '',
    assetType: quota.assetType ?? '',
    groupCode: quota.groupCode ?? '',
    quotaNumber: quota.quotaNumber ?? '',
    downPayment: moneyOrEmpty(quota.downPaymentCents),
    prepaidInstallments: numberOrEmpty(quota.prepaidInstallments),
    paymentMethod: quota.paymentMethod ?? '',
    installmentDueDay: numberOrEmpty(quota.installmentDueDay),
    termMonths: numberOrEmpty(quota.termMonths),
    installments:
      (quota.installments ?? []).length > 0
        ? (quota.installments ?? []).map((tier) => ({
            from: String(tier.from),
            to: String(tier.to),
            value: centsToMoneyInput(tier.valueCents),
          }))
        : [{ from: '1', to: numberOrEmpty(quota.termMonths), value: '' }],
    contractNumber: quota.contractNumber ?? '',
    contractDate: quota.contractDate ?? '',
    paymentDate: quota.paymentDate ?? '',
    paidAmount: moneyOrEmpty(quota.paidAmountCents),
    bid: moneyOrEmpty(quota.bidCents),
    embeddedPercent: percentToInput(quota.embeddedPercent),
    ownResources: moneyOrEmpty(quota.ownResourcesCents),
    commissionPercent: percentToInput(quota.commissionPercent),
    commissionConfirmedAt: quota.commissionConfirmedAt ?? '',
  }
}

/** Monta o formulário: a ficha salva, ou sugestões do lead e da última
 * proposta quando ainda não existe ficha (uma cota). */
export function buildAdhesionForm(
  card: CardData,
  adhesion: LeadAdhesion | null,
  latestProposal: LeadProposal | null,
): AdhesionForm {
  const suggested: QuotaForm = {
    ...emptyQuota(),
    assetValue: moneyOrEmpty(card.valueCents || null),
    planTable: latestProposal?.tableName ?? '',
    assetType: card.segment,
    downPayment: moneyOrEmpty(latestProposal?.downPaymentCents ?? null),
    termMonths: numberOrEmpty(latestProposal?.termMonths ?? null),
    installments: proposalTiers(latestProposal) ?? [
      { from: '1', to: numberOrEmpty(latestProposal?.termMonths ?? null), value: '' },
    ],
  }
  // Ficha salva sem parcelas: puxa prazo e parcelas da última proposta.
  const fromProposal = (quota: QuotaForm): QuotaForm =>
    quota.installments.some((tier) => tier.value.trim()) || !proposalTiers(latestProposal)
      ? quota
      : {
          ...quota,
          termMonths: quota.termMonths || suggested.termMonths,
          installments: suggested.installments.map((tier) => ({ ...tier })),
        }
  const quotas =
    adhesion && adhesion.quotas.length > 0
      ? adhesion.quotas.map((quota) => fromProposal(quotaToForm(quota)))
      : [suggested]
  return {
    sellerUserId: adhesion ? (adhesion.sellerUserId ?? '') : (card.assignedUserId ?? ''),
    name: card.name,
    profession: card.profession ?? '',
    income: moneyOrEmpty(card.incomeCents),
    email: card.email ?? '',
    birthplace: adhesion?.birthplace ?? '',
    maritalStatus: card.maritalStatus ?? '',
    spouseName: adhesion?.spouseName ?? '',
    phone: card.phone,
    phone2: adhesion?.phone2 ?? '',
    address: adhesion?.address ?? '',
    zipCode: adhesion?.zipCode ?? '',
    preferredAdministrator: adhesion?.preferredAdministrator ?? '',
    contactHours: adhesion?.contactHours ?? '',
    notes: adhesion?.notes ?? '',
    quotas,
  }
}

const textOrNull = (value: string) => value.trim() || null

/** "10" → 10; vazio ou fora de 1–31 → null. */
function dueDayOrNull(value: string): number | null {
  const day = Number.parseInt(value, 10)
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null
}

function moneyOrNull(value: string): number | null {
  return value.trim() ? parseValueToCents(value) : null
}

/** "2026-12-07" → igual; qualquer outra coisa → null. */
function isoDateOrNull(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? value.trim() : null
}

/** Embutido: 0–100%, até 2 casas ("30" / "30,5"). */
function embeddedOrNull(value: string): number | null {
  const clean = value.replace('%', '').replace(',', '.').trim()
  if (!/^\d+(\.\d*)?$/.test(clean)) return null
  const percent = Math.round(Number(clean) * 100) / 100
  return percent >= 0 && percent <= 100 ? percent : null
}

/** "2026-12-07" → "07/12/2026". */
export function isoToBrDate(value: string): string {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

function quotaFields(quota: QuotaForm): AdhesionQuotaFields {
  const prepaid = Number.parseInt(quota.prepaidInstallments, 10)
  return {
    administrator: textOrNull(quota.administrator),
    assetValueCents: quota.assetValue.trim() ? parseValueToCents(quota.assetValue) : null,
    assetCode: textOrNull(quota.assetCode),
    planTable: textOrNull(quota.planTable),
    assetType: textOrNull(quota.assetType),
    groupCode: textOrNull(quota.groupCode),
    quotaNumber: textOrNull(quota.quotaNumber),
    downPaymentCents: quota.downPayment.trim() ? parseValueToCents(quota.downPayment) : null,
    prepaidInstallments: Number.isNaN(prepaid) ? null : prepaid,
    paymentMethod: textOrNull(quota.paymentMethod),
    installmentDueDay: dueDayOrNull(quota.installmentDueDay),
    termMonths: termMonthsOrNull(quota.termMonths),
    // Faixa incompleta não salva: a API recusaria a lista inteira.
    installments: quotaInstallmentTiers(quota) ?? [],
    contractNumber: textOrNull(quota.contractNumber),
    contractDate: isoDateOrNull(quota.contractDate),
    paymentDate: isoDateOrNull(quota.paymentDate),
    paidAmountCents: moneyOrNull(quota.paidAmount),
    bidCents: moneyOrNull(quota.bid),
    embeddedPercent: embeddedOrNull(quota.embeddedPercent),
    ownResourcesCents: moneyOrNull(quota.ownResources),
    commissionPercent: parsePercent(quota.commissionPercent),
  }
}

/** Campos da ficha (o que não é do lead) pra API. */
export function adhesionFields(form: AdhesionForm): LeadAdhesionFields {
  return {
    sellerUserId: textOrNull(form.sellerUserId),
    birthplace: textOrNull(form.birthplace),
    spouseName: needsSpouse(form.maritalStatus) ? textOrNull(form.spouseName) : null,
    phone2: textOrNull(form.phone2),
    address: textOrNull(form.address),
    zipCode: textOrNull(form.zipCode),
    preferredAdministrator: textOrNull(form.preferredAdministrator),
    contactHours: textOrNull(form.contactHours),
    notes: textOrNull(form.notes),
    quotas: form.quotas.map(quotaFields),
  }
}

/** Dados que moram no lead — só os que mudaram. O valor do lead vira a soma
 * das cotas (quando todas têm valor) e a quantidade de cotas, a da ficha. */
export function leadChanges(form: AdhesionForm, card: CardData): UpdateLeadPayload {
  const changes: UpdateLeadPayload = {}
  if (form.name.trim() && form.name.trim() !== card.name) changes.name = form.name.trim()
  if (form.phone.trim() && form.phone.trim() !== card.phone) changes.phone = form.phone.trim()
  const email = textOrNull(form.email)
  if (email !== (card.email ?? null)) changes.email = email
  const profession = textOrNull(form.profession)
  if (profession !== (card.profession ?? null)) changes.profession = profession
  const incomeCents = form.income.trim() ? parseValueToCents(form.income) : null
  if (incomeCents !== (card.incomeCents ?? null)) changes.incomeCents = incomeCents
  const maritalStatus = textOrNull(form.maritalStatus)
  if (maritalStatus !== (card.maritalStatus ?? null)) changes.maritalStatus = maritalStatus
  const values = form.quotas.map((quota) =>
    quota.assetValue.trim() ? parseValueToCents(quota.assetValue) : null,
  )
  if (values.length > 0 && values.every((value): value is number => value !== null)) {
    const total = values.reduce((sum, value) => sum + value, 0)
    if (total > 0 && total !== card.valueCents) changes.valueCents = total
  }
  if (form.quotas.length > 0 && form.quotas.length !== (card.quotaCount ?? 1)) {
    changes.quotaCount = form.quotas.length
  }
  return changes
}

/** "74000-000" — só dígitos, com o hífen. */
export function formatZipCode(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

/** Campos da cota que não saem na ficha mandada pra administradora. */
const INTERNAL_QUOTA_KEYS: ReadonlySet<keyof QuotaForm> = new Set(['commissionPercent'])

const MONEY_QUOTA_KEYS: ReadonlySet<keyof QuotaForm> = new Set([
  'assetValue',
  'downPayment',
  'paidAmount',
  'bid',
  'ownResources',
])

/** Valor de um campo da cota como sai na ficha em texto. */
function quotaValueText(
  quota: QuotaForm,
  key: keyof QuotaForm,
  money: (raw: string) => string,
): string {
  if (key === 'installments') return installmentsText(quotaInstallmentTiers(quota) ?? [])
  if (key === 'termMonths') {
    const months = termMonthsOrNull(quota.termMonths)
    return months === null ? '' : String(months)
  }
  if (key === 'contractDate' || key === 'paymentDate') return isoToBrDate(quota[key])
  if (key === 'embeddedPercent') {
    const percent = embeddedOrNull(quota.embeddedPercent)
    return percent === null ? '' : `${percentToInput(percent)}%`
  }
  return MONEY_QUOTA_KEYS.has(key) ? money(quota[key]) : quota[key].trim()
}

/** Ficha em texto, pra colar no portal da administradora ou mandar no chat. */
export function adhesionText(
  form: AdhesionForm,
  context: { organizationName: string; sellerName: string | null },
  hidden: HiddenAdhesionFields = [],
): string {
  const money = (raw: string) => {
    const cents = parseValueToCents(raw)
    return cents === null ? '' : `R$ ${formatBRL(cents)}`
  }
  const personal = (item: AdhesionItem) =>
    item.key === 'sellerUserId'
      ? (context.sellerName ?? '')
      : item.key === 'income'
        ? money(form.income)
        : form[item.key].trim()
  const lines: string[] = [`FICHA DE ADESÃO — ${form.name.trim()}`, '']
  lines.push('VENDA', `Representação: ${context.organizationName}`)
  for (const item of shownAdhesionItems(hidden).filter((i) => i.section === 'venda')) {
    lines.push(`${item.label}: ${personal(item) || '—'}`)
  }
  lines.push('')
  form.quotas.forEach((quota, index) => {
    lines.push(
      form.quotas.length > 1 ? `COTA ${index + 1} DE ${form.quotas.length}` : 'DADOS DO PLANO',
    )
    for (const item of shownQuotaItems(hidden)) {
      if (INTERNAL_QUOTA_KEYS.has(item.key)) continue
      const value = quotaValueText(quota, item.key, money)
      lines.push(`${item.label}: ${value || '—'}`)
    }
    lines.push('')
  })
  for (const [section, title] of [
    ['pessoais', 'DADOS PESSOAIS'],
    ['preferencias', 'PREFERÊNCIAS'],
  ] as const) {
    lines.push(title)
    for (const item of shownAdhesionItems(hidden).filter((i) => i.section === section)) {
      if (item.key === 'spouseName' && !needsSpouse(form.maritalStatus)) continue
      lines.push(`${item.label}: ${personal(item) || '—'}`)
    }
    lines.push('')
  }
  return lines.join('\n').trim()
}

/** E-mail da ficha pra administradora, no modelo que ela recebe:
 * dados da venda e do contrato de cada cota, sem os dados pessoais (vão nos
 * documentos anexos). Campos escondidos no funil saem do e-mail. */
export function adhesionEmailText(
  form: AdhesionForm,
  context: { organizationName: string; sellerName: string | null },
  hidden: HiddenAdhesionFields = [],
): string {
  const shown = (field: string) => !hidden.includes(field)
  const money = (value: string) => (value.trim() ? `R$ ${value.trim()}` : '')
  const lines: string[] = [
    `Representação: ${context.organizationName}`,
    '',
    `Vendedor (a): ${context.sellerName ?? ''}`,
    '',
  ]
  form.quotas.forEach((quota, index) => {
    if (form.quotas.length > 1) lines.push(`COTA ${index + 1} DE ${form.quotas.length}`, '')
    const term = termMonthsOrNull(quota.termMonths)
    const embedded = embeddedOrNull(quota.embeddedPercent)
    const block: [string, string, string | null][] = [
      ['quota.planTable', 'Tabela', quota.planTable.trim()],
      ['', '', null],
      ['quota.planTable', 'Plano', quota.planTable.trim()],
      ['quota.termMonths', 'Duração', term === null ? '' : `${term}M`],
      ['quota.assetValue', 'Crédito', money(quota.assetValue)],
      ['', '', null],
      [
        'quota.installments',
        'Parcelas aproximadas',
        installmentsText(quotaInstallmentTiers(quota) ?? []),
      ],
      ['', '', null],
      ['quota.contractDate', 'Data do contrato', isoToBrDate(quota.contractDate)],
      ['quota.paymentDate', 'Data do pagamento', isoToBrDate(quota.paymentDate)],
      ['', '', null],
      ['quota.paidAmount', 'Valor pago', money(quota.paidAmount)],
      ['quota.bid', 'LANCE', quota.bid.trim() || '0,00'],
      [
        'quota.embeddedPercent',
        'Embutido',
        embedded === null ? '' : `${percentToInput(embedded)}%`,
      ],
      ['quota.ownResources', 'Recursos próprios', money(quota.ownResources)],
      ['', '', null],
    ]
    for (const [field, label, value] of block) {
      if (value === null) {
        if (lines[lines.length - 1] !== '') lines.push('')
      } else if (shown(field)) {
        lines.push(`${label}: ${value}`)
      }
    }
  })
  if (shown('contactHours')) lines.push(`Horário para ligações: ${form.contactHours.trim()}`, '')
  if (shown('preferredAdministrator')) {
    lines.push(`Preferência de alocação: ${form.preferredAdministrator.trim()}`, '')
  }
  if (shown('notes')) lines.push(`Obs.: ${form.notes.trim()}`)
  return lines.join('\n').trim()
}

/** Assunto: "NOME DO CLIENTE - Nº DO CONTRATO" (vários contratos com " / "). */
export function adhesionEmailSubject(form: AdhesionForm): string {
  const name = form.name.trim().toUpperCase()
  const numbers = form.quotas.map((quota) => quota.contractNumber.trim()).filter(Boolean)
  return numbers.length > 0 ? `${name} - ${numbers.join(' / ')}` : name
}
