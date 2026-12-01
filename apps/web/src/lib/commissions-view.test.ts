import { describe, expect, it } from 'vitest'
import type { CommissionItem } from './commissions-api'
import {
  commissionActions,
  formatPercent,
  monthLabel,
  monthOptions,
  quotaDescription,
  sortCommissions,
} from './commissions-view'

function item(overrides: Partial<CommissionItem> = {}): CommissionItem {
  return {
    id: 'c1',
    leadId: 'l1',
    leadName: 'Maria',
    quotaPosition: 0,
    quotaLabel: null,
    sellerUserId: 'u1',
    sellerName: 'Ana',
    creditCents: 100_000_00,
    percent: 1.5,
    amountCents: 1_500_00,
    expectedPayDate: '2026-12-04',
    status: 'ESTIMATED',
    wonAt: '2026-11-30T12:00:00Z',
    confirmedAt: null,
    paidAt: null,
    ...overrides,
  }
}

describe('commissionActions', () => {
  it('gives nothing to who cannot manage', () => {
    expect(Object.values(commissionActions(item(), false)).some(Boolean)).toBe(false)
  })

  it('confirms only with a percent and pays only with a value', () => {
    expect(commissionActions(item(), true)).toEqual({
      confirm: true,
      pay: true,
      undoPay: false,
      edit: true,
    })
    const missing = commissionActions(item({ percent: null, amountCents: null }), true)
    expect(missing.confirm).toBe(false)
    expect(missing.pay).toBe(false)
    expect(missing.edit).toBe(true)
  })

  it('lets a paid commission go back, but not be edited', () => {
    expect(commissionActions(item({ status: 'PAID' }), true)).toEqual({
      confirm: false,
      pay: false,
      undoPay: true,
      edit: false,
    })
  })
})

describe('formatting', () => {
  it('describes the quota and the percent', () => {
    expect(quotaDescription({ quotaLabel: 'Porto · Grupo 12', quotaPosition: 0 })).toBe(
      'Porto · Grupo 12',
    )
    expect(quotaDescription({ quotaLabel: null, quotaPosition: 1 })).toBe('Cota 2')
    expect(formatPercent(1.5)).toBe('1,5%')
    expect(formatPercent(2)).toBe('2%')
  })

  it('lists months around now', () => {
    expect(monthOptions(new Date(2026, 10, 30), 1, 1)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(monthLabel('2026-03')).toBe('março de 2026')
  })
})

describe('sortCommissions', () => {
  it('puts open ones first by date and paid ones last, newest first', () => {
    const sorted = sortCommissions([
      item({ id: 'paid-old', status: 'PAID', expectedPayDate: '2026-11-06' }),
      item({ id: 'later', expectedPayDate: '2026-12-11' }),
      item({ id: 'paid-new', status: 'PAID', expectedPayDate: '2026-11-27' }),
      item({ id: 'sooner', status: 'CONFIRMED', expectedPayDate: '2026-12-04' }),
    ])
    expect(sorted.map((c) => c.id)).toEqual(['sooner', 'later', 'paid-new', 'paid-old'])
  })
})
