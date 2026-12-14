import { ValidationError } from '@sylocrm/domain'
import { describe, expect, it } from 'vitest'
import {
  countBusinessDays,
  formatDayRange,
  parseLocalDate,
  remainingBusinessDays,
  resolvePeriod,
} from './period'

// Recife = UTC-3: o dia local D começa em D 03:00Z.
const at = (iso: string) => new Date(iso)

describe('resolvePeriod', () => {
  it('uses Recife local days: 23h on the 14th is still the 14th', () => {
    // 14/12 23h em Recife = 15/12 02h UTC.
    const period = resolvePeriod('today', at('2026-12-15T02:00:00Z'))
    expect(period.from).toBe('2026-12-14')
    expect(period.start).toEqual(at('2026-12-14T03:00:00Z'))
    expect(period.end).toEqual(at('2026-12-15T03:00:00Z'))
  })

  it('today compares with the whole of yesterday', () => {
    const period = resolvePeriod('today', at('2026-12-14T15:00:00Z'))
    expect(period).toMatchObject({
      preset: 'today',
      label: 'Hoje',
      previousFrom: '2026-12-13',
      previousTo: '2026-12-13',
      previousLabel: 'ontem',
    })
    expect(period.previousStart).toEqual(at('2026-12-13T03:00:00Z'))
    expect(period.previousEnd).toEqual(at('2026-12-14T03:00:00Z'))
  })

  it('week runs Monday to Sunday and compares the same elapsed days', () => {
    // Quarta, 16/12/2026.
    const period = resolvePeriod('week', at('2026-12-16T15:00:00Z'))
    expect(period).toMatchObject({
      from: '2026-12-14',
      to: '2026-12-20',
      previousFrom: '2026-12-07',
      previousTo: '2026-12-09',
      previousLabel: '7–9 dez',
    })
    expect(period.start).toEqual(at('2026-12-14T03:00:00Z'))
    expect(period.end).toEqual(at('2026-12-21T03:00:00Z'))
  })

  it('a Sunday belongs to the week that started on Monday', () => {
    const period = resolvePeriod('week', at('2026-12-20T20:00:00Z'))
    expect(period.from).toBe('2026-12-14')
    expect(period.previousTo).toBe('2026-12-13')
  })

  it('month compares day 1 up to today with the same days of the previous month', () => {
    const period = resolvePeriod('month', at('2026-12-14T15:00:00Z'))
    expect(period).toMatchObject({
      preset: 'month',
      from: '2026-12-01',
      to: '2026-12-31',
      previousFrom: '2026-11-01',
      previousTo: '2026-11-14',
      previousLabel: '1–14 nov',
    })
    expect(period.end).toEqual(at('2027-01-01T03:00:00Z'))
  })

  it('clamps to the length of the previous month (Mar 31 vs Feb)', () => {
    const period = resolvePeriod('month', at('2027-03-31T15:00:00Z'))
    expect(period.previousFrom).toBe('2027-02-01')
    expect(period.previousTo).toBe('2027-02-28')
  })

  it('crosses the year boundary', () => {
    const month = resolvePeriod('month', at('2027-01-10T15:00:00Z'))
    expect(month.previousFrom).toBe('2026-12-01')
    expect(month.previousTo).toBe('2026-12-10')

    const lastMonth = resolvePeriod('last_month', at('2027-01-10T15:00:00Z'))
    expect(lastMonth).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      label: 'Dezembro de 2026',
      previousFrom: '2026-11-01',
      previousTo: '2026-11-30',
      previousLabel: 'novembro de 2026',
    })

    // Sexta, 01/01/2027: a semana começou em 28/12/2026.
    const week = resolvePeriod('week', at('2027-01-01T15:00:00Z'))
    expect(week.from).toBe('2026-12-28')
    expect(week.previousFrom).toBe('2026-12-21')
    expect(week.previousTo).toBe('2026-12-25')
  })

  it('custom includes the end date and compares with the same number of days before', () => {
    const period = resolvePeriod(
      { from: '2026-12-01', to: '2026-12-10' },
      at('2026-12-14T15:00:00Z'),
    )
    expect(period).toMatchObject({
      preset: 'custom',
      label: '1–10 dez',
      previousFrom: '2026-11-21',
      previousTo: '2026-11-30',
    })
    expect(period.start).toEqual(at('2026-12-01T03:00:00Z'))
    expect(period.end).toEqual(at('2026-12-11T03:00:00Z'))
    expect(period.previousStart).toEqual(at('2026-11-21T03:00:00Z'))
    expect(period.previousEnd).toEqual(at('2026-12-01T03:00:00Z'))
  })

  it('custom with a single day compares with the day before', () => {
    const period = resolvePeriod({ from: '2027-03-01', to: '2027-03-01' }, new Date())
    expect(period.previousFrom).toBe('2027-02-28')
    expect(period.previousTo).toBe('2027-02-28')
  })

  it('rejects an invalid custom range', () => {
    const now = new Date()
    expect(() => resolvePeriod({ from: '2026-12-10', to: '2026-12-01' }, now)).toThrow(
      ValidationError,
    )
    expect(() => resolvePeriod({ from: '2026-02-30', to: '2026-03-01' }, now)).toThrow(
      ValidationError,
    )
    expect(() => resolvePeriod({ from: '2025-01-01', to: '2026-12-31' }, now)).toThrow(
      ValidationError,
    )
    expect(() => resolvePeriod({ from: '2025-01-01', to: '2026-01-01' }, now)).not.toThrow()
  })
})

describe('parseLocalDate', () => {
  it('accepts only real YYYY-MM-DD dates', () => {
    expect(parseLocalDate('2028-02-29')).not.toBeNull()
    expect(parseLocalDate('2027-02-29')).toBeNull()
    expect(parseLocalDate('2027-2-1')).toBeNull()
    expect(parseLocalDate('')).toBeNull()
  })
})

describe('formatDayRange', () => {
  it('writes ranges the Brazilian way', () => {
    const d = (iso: string) => parseLocalDate(iso) as number
    expect(formatDayRange(d('2026-12-14'), d('2026-12-14'))).toBe('14 dez')
    expect(formatDayRange(d('2026-11-28'), d('2026-12-04'))).toBe('28 nov – 4 dez')
    expect(formatDayRange(d('2026-12-28'), d('2027-01-03'))).toBe('28 dez 2026 – 3 jan 2027')
  })
})

describe('dias úteis', () => {
  const day = (iso: string) => parseLocalDate(iso) as number

  it('counts Monday to Friday, inclusive, skipping weekends', () => {
    // 12/10/2026 é segunda.
    expect(countBusinessDays(day('2026-10-12'), day('2026-10-18'))).toBe(5)
    expect(countBusinessDays(day('2026-10-17'), day('2026-10-18'))).toBe(0)
    expect(countBusinessDays(day('2026-10-16'), day('2026-10-19'))).toBe(2)
    expect(countBusinessDays(day('2026-10-19'), day('2026-10-18'))).toBe(0)
  })

  it('counts what is left of the month from today, today included', () => {
    // Quinta, 15/10/2026 12:00 em Recife; 31/10 é sábado.
    const now = new Date('2026-10-15T15:00:00Z')
    expect(remainingBusinessDays({ from: '2026-10-01', to: '2026-10-31' }, now)).toBe(12)
  })

  it('uses the Recife date late at night (Friday 23:30 is still Friday)', () => {
    const fridayNight = new Date('2026-10-31T02:30:00Z') // 30/10 23:30 em Recife
    expect(remainingBusinessDays({ from: '2026-10-01', to: '2026-10-31' }, fridayNight)).toBe(1)
    const saturday = new Date('2026-10-31T15:00:00Z')
    expect(remainingBusinessDays({ from: '2026-10-01', to: '2026-10-31' }, saturday)).toBe(0)
  })

  it('crosses a month end and counts a future period whole', () => {
    const now = new Date('2026-10-15T15:00:00Z')
    // Qui 29, sex 30, seg 2, ter 3.
    expect(remainingBusinessDays({ from: '2026-10-29', to: '2026-11-03' }, now)).toBe(4)
    expect(remainingBusinessDays({ from: '2026-11-01', to: '2026-11-30' }, now)).toBe(21)
  })

  it('returns null once the period is over', () => {
    const now = new Date('2026-10-15T15:00:00Z')
    expect(remainingBusinessDays({ from: '2026-09-01', to: '2026-09-30' }, now)).toBeNull()
    expect(remainingBusinessDays({ from: '2026-10-01', to: '2026-10-14' }, now)).toBeNull()
    expect(remainingBusinessDays({ from: '2026-10-01', to: '2026-10-15' }, now)).toBe(1)
  })
})
