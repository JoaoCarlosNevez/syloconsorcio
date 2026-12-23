import { describe, expect, it } from 'vitest'
import {
  canManageCommissions,
  canManageNetworkCommissions,
  commissionStatusLabel,
  currentMonth,
  formatPayDate,
  showsCommissionsTab,
} from './commissions-api'

describe('commissions helpers', () => {
  it('formats the expected pay date with the weekday', () => {
    expect(formatPayDate('2026-12-04')).toBe('sex, 04/12')
    expect(formatPayDate('2027-01-01')).toBe('sex, 01/01')
    expect(formatPayDate('bad')).toBe('bad')
  })

  it('reads the current month', () => {
    expect(currentMonth(new Date(2026, 10, 30))).toBe('2026-11')
  })

  it('lets only commission.manage see the team', () => {
    expect(canManageCommissions({ permissions: ['commission.manage'] })).toBe(true)
    expect(canManageCommissions({ permissions: ['lead.read'] })).toBe(false)
    expect(canManageCommissions(null)).toBe(false)
  })
})

describe('who has the commissions tab', () => {
  const rep = { organizationType: 'REPRESENTACAO' as const, permissions: [] as string[] }

  it('shows it to sellers, owners and supervisors, never to the back office or the network', () => {
    expect(showsCommissionsTab({ ...rep, role: 'SELLER' })).toBe(true)
    expect(showsCommissionsTab({ ...rep, role: 'ADMIN', permissions: ['reports.read'] })).toBe(true)
    expect(showsCommissionsTab({ ...rep, role: 'MANAGER', permissions: ['reports.read'] })).toBe(
      true,
    )
    expect(
      showsCommissionsTab({ organizationType: 'MASTER', role: 'ADMIN', permissions: [] }),
    ).toBe(false)
    expect(
      showsCommissionsTab({ organizationType: 'INCORPORADORA', role: 'ADMIN', permissions: [] }),
    ).toBe(false)
    expect(showsCommissionsTab({ ...rep, role: 'BACKOFFICE' })).toBe(false)
    expect(showsCommissionsTab(null)).toBe(true)
  })

  it('gives the network view only to the Master', () => {
    expect(
      canManageNetworkCommissions({
        organizationType: 'MASTER',
        role: 'ADMIN',
        permissions: ['network.read'],
      }),
    ).toBe(true)
    expect(
      canManageNetworkCommissions({ ...rep, role: 'ADMIN', permissions: ['commission.manage'] }),
    ).toBe(false)
    expect(canManageNetworkCommissions(null)).toBe(false)
  })
})

describe('commissionStatusLabel', () => {
  it('calls the paid representação commission received', () => {
    expect(commissionStatusLabel({ kind: 'REPRESENTATION', status: 'PAID' })).toBe('Recebida')
    expect(commissionStatusLabel({ kind: 'SUPERVISOR', status: 'PAID' })).toBe('Paga')
    expect(commissionStatusLabel({ kind: 'REPRESENTATION', status: 'ESTIMATED' })).toBe('Prevista')
  })
})
