import { describe, expect, it } from 'vitest'
import type { CommissionItem } from './commissions-api'
import {
  commissionActions,
  commissionRecipient,
  formatPercent,
  monthLabel,
  monthOptions,
  quotaDescription,
  sortCommissions,
} from './commissions-view'

function item(overrides: Partial<CommissionItem> = {}): CommissionItem {
  return {
    id: 'c1',
    kind: 'SELLER',
    beneficiaryUserId: 'u1',
    beneficiaryName: 'Ana',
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

const SELLER_VIEW = { canManage: false, isOwner: false, userId: 'u1' }
const MANAGER = { canManage: true, isOwner: false, userId: 'u9' }
const OWNER_MINE = { canManage: false, isOwner: true, userId: 'u0' }

describe('commissionActions', () => {
  it('gives nothing to the seller', () => {
    expect(Object.values(commissionActions(item(), SELLER_VIEW)).some(Boolean)).toBe(false)
  })

  it('confirms only with a percent and pays only with a value', () => {
    expect(commissionActions(item(), MANAGER)).toEqual({
      confirm: true,
      pay: true,
      undoPay: false,
      edit: true,
      editPercent: false,
    })
    const missing = commissionActions(item({ percent: null, amountCents: null }), MANAGER)
    expect(missing.confirm).toBe(false)
    expect(missing.pay).toBe(false)
    expect(missing.edit).toBe(true)
  })

  it('lets a paid commission go back, but not be edited', () => {
    expect(commissionActions(item({ status: 'PAID' }), MANAGER)).toEqual({
      confirm: false,
      pay: false,
      undoPay: true,
      edit: false,
      editPercent: false,
    })
  })

  it('lets the owner run the representação commission from his own list', () => {
    const representation = item({
      kind: 'REPRESENTATION',
      beneficiaryUserId: null,
      beneficiaryName: null,
    })
    expect(commissionActions(representation, OWNER_MINE)).toMatchObject({
      confirm: true,
      pay: true,
      edit: true,
    })
    expect(commissionActions(representation, SELLER_VIEW).edit).toBe(false)
  })

  it('lets the supervisor only set his own percent until it is confirmed', () => {
    const supervisor = item({
      kind: 'SUPERVISOR',
      beneficiaryUserId: 'u5',
      beneficiaryName: 'Bruno',
      percent: null,
      amountCents: null,
    })
    const self = { canManage: false, isOwner: false, userId: 'u5' }
    expect(commissionActions(supervisor, self)).toEqual({
      confirm: false,
      pay: false,
      undoPay: false,
      edit: false,
      editPercent: true,
    })
    expect(commissionActions({ ...supervisor, status: 'CONFIRMED' }, self).editPercent).toBe(false)
    expect(commissionActions(supervisor, { ...self, userId: 'u6' }).editPercent).toBe(false)
  })
})

describe('commissionRecipient', () => {
  it('names who receives each level', () => {
    expect(commissionRecipient(item())).toBe('Ana')
    expect(commissionRecipient(item({ kind: 'SUPERVISOR', beneficiaryName: 'Bruno' }))).toBe(
      'Bruno',
    )
    expect(commissionRecipient(item({ kind: 'REPRESENTATION', beneficiaryName: null }))).toBeNull()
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
