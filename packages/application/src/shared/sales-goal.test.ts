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

  it('stays null without a goal', () => {
    expect(goalForPeriod(null, decStart, janStart)).toBeNull()
  })
})
