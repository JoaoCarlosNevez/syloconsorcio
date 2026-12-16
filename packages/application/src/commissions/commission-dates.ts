// Datas das comissões — tudo no fuso do negócio (UTC-3 fixo, ver
// shared/business-time-zone.ts; mesma conta de post-sale-payments.use-cases.ts).
//
// A comissão é paga, normalmente, na primeira sexta-feira ESTRITAMENTE depois
// do Ganho. É uma previsão — o gestor pode remarcar.

import { BUSINESS_UTC_OFFSET_HOURS } from '../shared/business-time-zone'

const BRASILIA_OFFSET_MS = BUSINESS_UTC_OFFSET_HOURS * 60 * 60 * 1000
const FRIDAY = 5
const DAY_MS = 24 * 60 * 60 * 1000

/** Meia-noite UTC do dia (de Brasília) do instante — só pra contar dias. */
function brasiliaDay(instant: Date): Date {
  const shifted = new Date(instant.getTime() - BRASILIA_OFFSET_MS)
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()))
}

function toIsoDate(day: Date): string {
  return day.toISOString().slice(0, 10)
}

/** 'YYYY-MM-DD' de hoje em Brasília. */
export function brasiliaToday(now: Date): string {
  return toIsoDate(brasiliaDay(now))
}

/** Hora (0–23) e dia da semana (0 = domingo) agora em Brasília. */
export function brasiliaClock(now: Date): { hour: number; weekday: number } {
  const shifted = new Date(now.getTime() - BRASILIA_OFFSET_MS)
  return { hour: shifted.getUTCHours(), weekday: shifted.getUTCDay() }
}

/** Primeira sexta estritamente depois do dia do Ganho (Ganho numa sexta →
 * sexta seguinte). */
export function expectedPayDateFor(wonAt: Date): string {
  const day = brasiliaDay(wonAt)
  const daysAhead = (FRIDAY - day.getUTCDay() + 7) % 7 || 7
  return toIsoDate(new Date(day.getTime() + daysAhead * DAY_MS))
}

/** Próxima sexta a partir de hoje, inclusive (hoje sexta → hoje). */
export function nextPayDate(now: Date): string {
  const day = brasiliaDay(now)
  const daysAhead = (FRIDAY - day.getUTCDay() + 7) % 7
  return toIsoDate(new Date(day.getTime() + daysAhead * DAY_MS))
}

/** Primeiro e último dia do mês 'YYYY-MM'. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}
