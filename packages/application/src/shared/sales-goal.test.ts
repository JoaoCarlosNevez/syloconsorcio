import { describe, expect, it } from 'vitest'
import { goalForPeriod, resolveOrganizationGoal } from './sales-goal'

describe('resolveOrganizationGoal', () => {
  it('uses the organization goal when there is one', () => {
    expect(resolveOrganizationGoal(500, [{ salesGoalCents: 100 }])).toBe(500)
  })

  it('falls back to the sum of the members goals, or null', () => {
    expect(
      resolveOrganizationGoal(null, [
        { salesGoalCents: 100 },
        { salesGoalCents: null },
        { salesGoalCents: 50 },
      ]),
    ).toBe(150)
    expect(resolveOrganizationGoal(null, [{ salesGoalCents: null }])).toBeNull()
  })
})

describe('goalForPeriod', () => {
  // Dezembro/2026 tem 31 dias; horário de Brasília = UTC-3.
  const decStart = new Date('2026-12-01T03:00:00Z')
  const janStart = new Date('2027-01-01T03:00:00Z')

  it('keeps the monthly goal for the whole month', () => {
    expect(goalForPeriod(3_100_00, decStart, janStart)).toBe(3_100_00)
  })

  it('makes it proportional for a week', () => {
    const weekStart = new Date('2026-12-14T03:00:00Z')
    const weekEnd = new Date('2026-12-21T03:00:00Z')
    expect(goalForPeriod(3_100_00, weekStart, weekEnd)).toBe(700_00)
  })

  it('adds up month by month for longer periods', () => {
    // Novembro inteiro (30 dias) + dezembro inteiro = duas metas.
    const novStart = new Date('2026-11-01T03:00:00Z')
    expect(goalForPeriod(3_100_00, novStart, janStart)).toBe(6_200_00)
    // 16–30/11 (15 de 30 dias) + 1–15/12 (15 de 31 dias).
    const midNov = new Date('2026-11-16T03:00:00Z')
    const midDec = new Date('2026-12-16T03:00:00Z')
    expect(goalForPeriod(3_100_00, midNov, midDec)).toBe(Math.round(3_100_00 * (15 / 30 + 15 / 31)))
  })

  it('stays null without a goal', () => {
    expect(goalForPeriod(null, decStart, janStart)).toBeNull()
  })
})
