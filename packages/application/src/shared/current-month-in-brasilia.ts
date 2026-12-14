// Mês civil corrente no fuso de Brasília, como intervalo [start, end) em UTC —
// base dos números "do mês" (metas de vendas, cards do início).

import { BUSINESS_TIME_ZONE, BUSINESS_UTC_OFFSET_HOURS } from './business-time-zone'

export function currentMonthInBrasilia(now: Date): { start: Date; end: Date } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(now)
  const year = Number(parts.find((p) => p.type === 'year')?.value)
  const month = Number(parts.find((p) => p.type === 'month')?.value) - 1
  return {
    start: new Date(Date.UTC(year, month, 1, BUSINESS_UTC_OFFSET_HOURS)),
    end: new Date(Date.UTC(year, month + 1, 1, BUSINESS_UTC_OFFSET_HOURS)),
  }
}
