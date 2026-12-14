// Semana corrente (segunda a domingo) no fuso de Brasília, como intervalo
// [start, end) em UTC — base do ranking "da semana".

import { BUSINESS_TIME_ZONE, BUSINESS_UTC_OFFSET_HOURS } from './business-time-zone'

export function currentWeekInBrasilia(now: Date): { start: Date; end: Date } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const year = Number(parts.find((p) => p.type === 'year')?.value)
  const month = Number(parts.find((p) => p.type === 'month')?.value) - 1
  const day = Number(parts.find((p) => p.type === 'day')?.value)
  // getUTCDay da data civil de Brasília: 0 = domingo → recua até segunda.
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay()
  const mondayDay = day - ((weekday + 6) % 7)
  return {
    start: new Date(Date.UTC(year, month, mondayDay, BUSINESS_UTC_OFFSET_HOURS)),
    end: new Date(Date.UTC(year, month, mondayDay + 7, BUSINESS_UTC_OFFSET_HOURS)),
  }
}
