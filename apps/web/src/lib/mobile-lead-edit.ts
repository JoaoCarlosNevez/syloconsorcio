// Validação da edição do lead no celular — mesmas regras do "Editar
// Atributos" do web (buildAttrsPayload no LeadModal): nome, segmento, crédito
// e telefone com DDD são obrigatórios; o resto vira null quando vazio.
// Com 2+ cotas o celular pede um crédito por cota, mas o lead só guarda o
// total (valueCents = soma) — os valores de cada cota não são salvos.

import { MAX_QUOTAS } from './adhesion-checklist'
import { centsToMoneyInput, parseValueToCents } from './lead-adapters'
import type { UpdateLeadPayload } from './leads-api'

/** Quantos campos de crédito mostrar pra quantidade de cotas digitada (1–MAX_QUOTAS). */
export function quotaSlots(quotaCount: string): number {
  const count = Number.parseInt(quotaCount, 10) || 1
  return Math.min(MAX_QUOTAS, Math.max(1, count))
}

/** Ajusta a lista de créditos por cota ao novo número de cotas, mantendo o que já foi digitado. */
export function resizeQuotaValues(values: string[], slots: number): string[] {
  return Array.from({ length: slots }, (_, i) => values[i] ?? '')
}

/** Divide o crédito salvo igualmente entre as cotas (o resto dos centavos fica na 1ª). */
export function splitCreditCents(totalCents: number, slots: number): string[] {
  const share = Math.floor(totalCents / slots)
  const rest = totalCents - share * slots
  return Array.from({ length: slots }, (_, i) => centsToMoneyInput(i === 0 ? share + rest : share))
}

export interface LeadEditForm {
  name: string
  phone: string
  email: string
  segment: string
  /** Crédito de cada cota — o lead salva a soma. */
  values: string[]
  quotaCount: string
  profession: string
  income: string
  maritalStatus: string
  cpf: string
}

export type LeadEditResult = { ok: true; payload: UpdateLeadPayload } | { ok: false; error: string }

export function leadEditPayload(form: LeadEditForm): LeadEditResult {
  if (!form.name.trim()) return { ok: false, error: 'Informe o nome.' }
  if (form.phone.replace(/\D/g, '').length < 10) {
    return { ok: false, error: 'Informe um telefone com DDD.' }
  }
  if (!form.segment.trim()) return { ok: false, error: 'Escolha o segmento.' }
  const slots = quotaSlots(form.quotaCount)
  const quotaCents = resizeQuotaValues(form.values, slots).map(parseValueToCents)
  const missing = quotaCents.findIndex((cents) => cents === null)
  if (missing !== -1) {
    return {
      ok: false,
      error:
        slots > 1 ? `Informe o crédito da cota ${missing + 1}.` : 'Informe o valor do crédito.',
    }
  }
  const valueCents = quotaCents.reduce<number>((sum, cents) => sum + (cents ?? 0), 0)
  const incomeCents = form.income.trim() ? parseValueToCents(form.income) : null
  const cpfDigits = form.cpf.replace(/\D/g, '')
  if (cpfDigits.length > 0 && cpfDigits.length !== 11) {
    return { ok: false, error: 'O CPF precisa ter 11 dígitos.' }
  }
  return {
    ok: true,
    payload: {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      segment: form.segment,
      valueCents,
      quotaCount: Math.max(1, Number.parseInt(form.quotaCount, 10) || 1),
      profession: form.profession.trim() || null,
      incomeCents,
      maritalStatus: form.maritalStatus || null,
      cpf: form.cpf.trim() || null,
    },
  }
}
