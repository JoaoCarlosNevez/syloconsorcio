import { describe, expect, it } from 'vitest'
import { customRangeError, parsePeriodParams, todayInRecife } from './useDashboardPeriod'

const parse = (query: string) => parsePeriodParams(new URLSearchParams(query))

describe('parsePeriodParams', () => {
  it('defaults to the current month', () => {
    expect(parse('')).toEqual({ period: 'month', from: null, to: null })
    expect(parse('period=year')).toEqual({ period: 'month', from: null, to: null })
  })

  it('reads a preset', () => {
    expect(parse('period=today')).toEqual({ period: 'today', from: null, to: null })
    expect(parse('period=week&from=2026-12-01')).toEqual({ period: 'week', from: null, to: null })
  })

  it('reads a valid custom range and drops an invalid one', () => {
    expect(parse('period=custom&from=2026-12-01&to=2026-12-10')).toEqual({
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-10',
    })
    expect(parse('period=custom&from=2026-12-10&to=2026-12-01').period).toBe('month')
    expect(parse('period=custom&from=2026-02-30&to=2026-03-01').period).toBe('month')
    expect(parse('period=custom').period).toBe('month')
  })
})

describe('customRangeError', () => {
  it('accepts up to 366 days, inclusive', () => {
    expect(customRangeError('2025-01-01', '2026-01-01')).toBeNull()
    expect(customRangeError('2025-01-01', '2026-01-02')).toMatch(/366/)
    expect(customRangeError(null, '2026-01-02')).not.toBeNull()
  })
})

describe('todayInRecife', () => {
  it('uses the Recife date (UTC-3)', () => {
    expect(todayInRecife(new Date('2026-12-15T02:00:00Z'))).toBe('2026-12-14')
    expect(todayInRecife(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-15')
  })
})
