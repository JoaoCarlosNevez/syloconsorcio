import { describe, expect, it } from 'vitest'
import {
  type LeadEditForm,
  leadEditPayload,
  quotaSlots,
  resizeQuotaValues,
  splitCreditCents,
} from './mobile-lead-edit'

const FORM: LeadEditForm = {
  name: ' Maria Souza ',
  phone: '(62) 99999-0000',
  email: '',
  segment: 'Imóvel',
  values: ['200.000,00', '150.000,00'],
  quotaCount: '2',
  profession: '',
  income: '8.000,00',
  maritalStatus: '',
  cpf: '',
}

describe('leadEditPayload', () => {
  it('builds the PATCH payload, turning empty fields into null', () => {
    expect(leadEditPayload(FORM)).toEqual({
      ok: true,
      payload: {
        name: 'Maria Souza',
        phone: '(62) 99999-0000',
        email: null,
        segment: 'Imóvel',
        valueCents: 350_000_00,
        quotaCount: 2,
        profession: null,
        incomeCents: 8_000_00,
        maritalStatus: null,
        cpf: null,
      },
    })
  })

  it('keeps at least one quota', () => {
    const result = leadEditPayload({ ...FORM, quotaCount: '' })
    expect(result.ok && result.payload.quotaCount).toBe(1)
  })

  it('refuses a missing name, phone without area code, zero credit or a short CPF', () => {
    expect(leadEditPayload({ ...FORM, name: ' ' })).toEqual({ ok: false, error: 'Informe o nome.' })
    expect(leadEditPayload({ ...FORM, phone: '9999-0000' }).ok).toBe(false)
    expect(leadEditPayload({ ...FORM, values: ['200.000,00', ''] })).toEqual({
      ok: false,
      error: 'Informe o crédito da cota 2.',
    })
    expect(leadEditPayload({ ...FORM, cpf: '123.456' }).ok).toBe(false)
    expect(leadEditPayload({ ...FORM, cpf: '123.456.789-09' }).ok).toBe(true)
  })
})

describe('per-quota credit helpers', () => {
  it('shows one credit field per quota, between 1 and the quota limit', () => {
    expect(quotaSlots('')).toBe(1)
    expect(quotaSlots('3')).toBe(3)
    expect(quotaSlots('50')).toBe(10)
  })

  it('keeps typed credits when the quota count changes', () => {
    expect(resizeQuotaValues(['100,00'], 3)).toEqual(['100,00', '', ''])
    expect(resizeQuotaValues(['100,00', '200,00'], 1)).toEqual(['100,00'])
  })

  it('splits the saved total evenly, leftover cents on the first quota', () => {
    expect(splitCreditCents(350_000_00, 2)).toEqual(['175.000,00', '175.000,00'])
    expect(splitCreditCents(100_01, 2)).toEqual(['50,01', '50,00'])
  })
})
