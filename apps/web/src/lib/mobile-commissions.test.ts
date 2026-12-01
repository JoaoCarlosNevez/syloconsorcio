import { describe, expect, it } from 'vitest'
import type { CommissionItem } from './commissions-api'
import {
  commissionAmount,
  commissionDetail,
  estimateCommissionCents,
  groupCommissions,
  monthKey,
  monthName,
  nextStatusActions,
  periodMonth,
  previousMonthKey,
  quotaCreditCents,
  resolveCommissionView,
} from './mobile-commissions'

function item(overrides: Partial<CommissionItem>): CommissionItem {
  return {
    id: 'c1',
    leadId: 'l1',
    leadName: 'Maria',
    quotaPosition: 0,
    quotaLabel: null,
    sellerUserId: 'u1',
    sellerName: 'Ana',
    creditCents: 20_000_000,
    percent: 1.5,
    amountCents: 300_000,
    expectedPayDate: '2026-12-04',
    status: 'ESTIMATED',
    wonAt: '2026-11-30T15:00:00.000Z',
    confirmedAt: null,
    paidAt: null,
    ...overrides,
  }
}

describe('months', () => {
  it('uses the Brasília day to pick the month', () => {
    // 01/12 00:30 UTC ainda é 30/11 em Brasília
    expect(monthKey(new Date('2026-12-01T00:30:00Z'))).toBe('2026-11')
    expect(monthKey(new Date('2026-12-01T12:00:00Z'))).toBe('2026-12')
  })

  it('goes back a month across the year', () => {
    expect(previousMonthKey('2026-01')).toBe('2025-12')
    expect(previousMonthKey('2026-11')).toBe('2026-10')
  })

  it('names the month in Portuguese', () => {
    expect(monthName('2026-03')).toBe('Março')
  })

  it('maps the period to the API month', () => {
    const now = new Date('2026-11-30T12:00:00Z')
    expect(periodMonth('aberto', now)).toBeUndefined()
    expect(periodMonth('mes', now)).toBe('2026-11')
    expect(periodMonth('mesPassado', now)).toBe('2026-10')
  })
})

describe('resolveCommissionView', () => {
  const manager = { canManage: true, isMaster: false }
  const seller = { canManage: false, isMaster: false }
  const master = { canManage: false, isMaster: true }

  it('opens the team view from the Friday push link only for managers', () => {
    expect(resolveCommissionView(null, 'equipe', manager)).toBe('equipe')
    expect(resolveCommissionView(null, null, manager)).toBe('minhas')
    expect(resolveCommissionView(null, 'equipe', seller)).toBe('minhas')
  })

  it('keeps what the user picked over the link', () => {
    expect(resolveCommissionView('minhas', 'equipe', manager)).toBe('minhas')
    expect(resolveCommissionView('equipe', null, seller)).toBe('minhas')
    expect(resolveCommissionView('rede', null, manager)).toBe('minhas')
  })

  it('always shows the network to the Master, link or not', () => {
    expect(resolveCommissionView(null, 'equipe', master)).toBe('rede')
    expect(resolveCommissionView(null, null, master)).toBe('rede')
  })
})

describe('groupCommissions', () => {
  it('groups unpaid by expected Friday and leaves paid at the end', () => {
    const { open, paid } = groupCommissions([
      item({ id: 'a', expectedPayDate: '2026-12-11' }),
      item({ id: 'b', expectedPayDate: '2026-12-04', amountCents: null, percent: null }),
      item({ id: 'c', expectedPayDate: '2026-12-04', status: 'CONFIRMED' }),
      item({ id: 'd', status: 'PAID', paidAt: '2026-11-20T10:00:00Z' }),
      item({ id: 'e', status: 'PAID', paidAt: '2026-11-27T10:00:00Z' }),
    ])
    expect(open.map((day) => day.date)).toEqual(['2026-12-04', '2026-12-11'])
    expect(open[0]?.items.map((i) => i.id)).toEqual(['b', 'c'])
    expect(open[0]?.totalCents).toBe(300_000)
    expect(paid.map((i) => i.id)).toEqual(['e', 'd'])
  })
})

describe('texts', () => {
  it('describes the quota, credit and percent', () => {
    expect(commissionDetail(item({ quotaLabel: 'Porto · Grupo 1234' }))).toMatch(
      /^Porto · Grupo 1234 · crédito R\$\s?200\.000 · 1,5%$/,
    )
    expect(commissionDetail(item({ quotaPosition: 1, percent: null }))).toMatch(/^Cota 2 · crédito/)
    expect(
      commissionDetail({ ...item({}), organizationId: 'o1', organizationName: 'Norte' }),
    ).toMatch(/^Norte · Cota 1 · crédito/)
  })

  it('says the percent is missing instead of a value', () => {
    expect(commissionAmount({ amountCents: null })).toBe('Falta o %')
    expect(commissionAmount({ amountCents: 300_000 })).toMatch(/R\$\s?3\.000/)
  })

  it('offers the next step for each status', () => {
    expect(nextStatusActions('ESTIMATED').map((a) => a.status)).toEqual(['CONFIRMED'])
    expect(nextStatusActions('CONFIRMED').map((a) => a.status)).toEqual(['PAID', 'ESTIMATED'])
    expect(nextStatusActions('PAID').map((a) => a.status)).toEqual(['CONFIRMED'])
  })
})

describe('estimate on the adhesion form', () => {
  it('uses the quota credit or splits the lead credit', () => {
    expect(quotaCreditCents(10_000_000, 30_000_000, 2)).toBe(10_000_000)
    expect(quotaCreditCents(0, 30_000_000, 2)).toBe(15_000_000)
    expect(quotaCreditCents(0, null, 2)).toBe(0)
  })

  it('multiplies credit by percent', () => {
    expect(estimateCommissionCents(1.5, 20_000_000)).toBe(300_000)
    expect(estimateCommissionCents(null, 20_000_000)).toBeNull()
    expect(estimateCommissionCents(1.5, 0)).toBeNull()
  })
})
