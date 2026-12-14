import { describe, expect, it } from 'vitest'
import { currentMonthInBrasilia } from './current-month-in-brasilia'

describe('currentMonthInBrasilia', () => {
  it('goes from day 1 00:00 to the next day 1 00:00 in the business time zone', () => {
    expect(currentMonthInBrasilia(new Date('2026-10-15T15:00:00Z'))).toEqual({
      start: new Date('2026-10-01T03:00:00Z'),
      end: new Date('2026-11-01T03:00:00Z'),
    })
  })

  it('keeps the last night of the month in that month (UTC is already next month)', () => {
    // 31/10, 23h59 local = 01/11 02h59 UTC.
    expect(currentMonthInBrasilia(new Date('2026-11-01T02:59:00Z')).start).toEqual(
      new Date('2026-10-01T03:00:00Z'),
    )
  })

  it('crosses the year boundary', () => {
    expect(currentMonthInBrasilia(new Date('2026-12-20T12:00:00Z'))).toEqual({
      start: new Date('2026-12-01T03:00:00Z'),
      end: new Date('2027-01-01T03:00:00Z'),
    })
  })
})
