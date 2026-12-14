// Período dos painéis (início do Dono, Supervisor, Vendedor e Master) e o
// período anterior com que ele é comparado.
//
// Fuso: America/Recife (UTC-3 fixo, sem horário de verão). Um dia local D vai
// de D 00:00 até D+1 00:00 no horário de Recife = D 03:00Z até D+1 03:00Z.
// Os intervalos são [start, end) em UTC: >= início do primeiro dia e < início
// do dia seguinte ao último (as datas "até" são inclusivas).
//
// Presets:
// - today      — hoje; compara com ontem inteiro (o dia de hoje ainda está em
//                andamento, mas comparar só "até esta hora" de ontem exigiria
//                cortar pelo horário — o dia inteiro é mais simples de ler).
// - week       — semana corrente, de segunda a domingo; compara com o mesmo
//                trecho da semana anterior (segunda até o mesmo dia da semana
//                de hoje, inclusive).
// - month      — mês corrente (padrão); compara com o mesmo trecho do mês
//                anterior (dia 1 até o dia de hoje, limitado ao tamanho do mês
//                anterior: 31/03 compara com 1–28/02).
// - last_month — mês anterior inteiro; compara com o mês antes dele.
// - custom     — de `from` até `to` (inclusive); compara com o mesmo número de
//                dias imediatamente antes de `from`.

import { ValidationError } from '@sylocrm/domain'
import { BUSINESS_TIME_ZONE, BUSINESS_UTC_OFFSET_HOURS } from './business-time-zone'

/** Mesmo fuso do resto do sistema (business-time-zone.ts). */
export const PERIOD_TIME_ZONE = BUSINESS_TIME_ZONE
const UTC_OFFSET_HOURS = BUSINESS_UTC_OFFSET_HOURS
const DAY_MS = 24 * 60 * 60 * 1000
/** Maior período personalizado aceito (inclusivo). */
export const MAX_CUSTOM_PERIOD_DAYS = 366

export const PERIOD_PRESETS = ['today', 'week', 'month', 'last_month', 'custom'] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

/** O que o painel recebe: um preset (sem `custom`) ou um intervalo de datas
 * locais `YYYY-MM-DD`, ambas inclusivas. */
export type PeriodSelection = Exclude<PeriodPreset, 'custom'> | { from: string; to: string }

export interface ResolvedPeriod {
  preset: PeriodPreset
  /** Início do primeiro dia, em UTC. */
  start: Date
  /** Início do dia seguinte ao último (exclusivo), em UTC. */
  end: Date
  /** Primeiro e último dia (inclusivo), datas locais YYYY-MM-DD. */
  from: string
  to: string
  label: string
  previousStart: Date
  previousEnd: Date
  previousFrom: string
  previousTo: string
  previousLabel: string
}

/** Dia civil como número de dias desde 1970-01-01 (sem fuso). */
type DayNumber = number

const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const
const MONTHS_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const

function dayOf(year: number, month: number, day: number): DayNumber {
  return Math.floor(Date.UTC(year, month, day) / DAY_MS)
}

function partsOf(day: DayNumber): { year: number; month: number; day: number } {
  const date = new Date(day * DAY_MS)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() }
}

function instantOf(day: DayNumber): Date {
  return new Date(day * DAY_MS + UTC_OFFSET_HOURS * 60 * 60 * 1000)
}

function isoOf(day: DayNumber): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

/** Hoje em Recife. */
export function todayInPeriodTimeZone(now: Date): DayNumber {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PERIOD_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return dayOf(value('year'), value('month') - 1, value('day'))
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** `YYYY-MM-DD` válido (data que existe) → dia; senão null. */
export function parseLocalDate(value: string): DayNumber | null {
  const match = ISO_DATE.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])]
  const parsed = dayOf(year, month, day)
  const back = partsOf(parsed)
  if (back.year !== year || back.month !== month || back.day !== day) return null
  return parsed
}

/** "14 dez", "1–14 dez", "28 nov – 4 dez", "28 dez 2025 – 3 jan 2026". */
export function formatDayRange(first: DayNumber, last: DayNumber): string {
  const a = partsOf(first)
  const b = partsOf(last)
  if (first === last) return `${a.day} ${MONTHS_SHORT[a.month]}`
  if (a.year !== b.year) {
    return `${a.day} ${MONTHS_SHORT[a.month]} ${a.year} – ${b.day} ${MONTHS_SHORT[b.month]} ${b.year}`
  }
  if (a.month === b.month) return `${a.day}–${b.day} ${MONTHS_SHORT[a.month]}`
  return `${a.day} ${MONTHS_SHORT[a.month]} – ${b.day} ${MONTHS_SHORT[b.month]}`
}

function monthLabel(day: DayNumber): string {
  const { year, month } = partsOf(day)
  return `${MONTHS_LONG[month]} de ${year}`
}

interface DayRange {
  first: DayNumber
  /** Inclusivo. */
  last: DayNumber
}

function build(
  preset: PeriodPreset,
  current: DayRange,
  previous: DayRange,
  label: string,
  previousLabel: string,
): ResolvedPeriod {
  return {
    preset,
    start: instantOf(current.first),
    end: instantOf(current.last + 1),
    from: isoOf(current.first),
    to: isoOf(current.last),
    label,
    previousStart: instantOf(previous.first),
    previousEnd: instantOf(previous.last + 1),
    previousFrom: isoOf(previous.first),
    previousTo: isoOf(previous.last),
    previousLabel,
  }
}

function monthRange(year: number, month: number): DayRange {
  return { first: dayOf(year, month, 1), last: dayOf(year, month + 1, 0) }
}

/**
 * Resolve o período escolhido e o anterior. `custom` inválido (data que não
 * existe, `from` depois de `to`, mais de MAX_CUSTOM_PERIOD_DAYS dias) →
 * ValidationError.
 */
export function resolvePeriod(selection: PeriodSelection, now: Date): ResolvedPeriod {
  const today = todayInPeriodTimeZone(now)
  const t = partsOf(today)

  if (typeof selection === 'object') {
    const first = parseLocalDate(selection.from)
    const last = parseLocalDate(selection.to)
    if (first === null || last === null) {
      throw new ValidationError([{ field: 'from', message: 'Datas no formato AAAA-MM-DD.' }])
    }
    if (first > last) {
      throw new ValidationError([{ field: 'from', message: 'A data inicial passa da final.' }])
    }
    const length = last - first + 1
    if (length > MAX_CUSTOM_PERIOD_DAYS) {
      throw new ValidationError([
        { field: 'to', message: `O período vai até ${MAX_CUSTOM_PERIOD_DAYS} dias.` },
      ])
    }
    const previous = { first: first - length, last: first - 1 }
    return build(
      'custom',
      { first, last },
      previous,
      formatDayRange(first, last),
      formatDayRange(previous.first, previous.last),
    )
  }

  switch (selection) {
    case 'today': {
      const yesterday = today - 1
      return build(
        'today',
        { first: today, last: today },
        { first: yesterday, last: yesterday },
        'Hoje',
        'ontem',
      )
    }
    case 'week': {
      // 0 = domingo → recua até segunda.
      const weekday = new Date(today * DAY_MS).getUTCDay()
      const monday = today - ((weekday + 6) % 7)
      const elapsed = today - monday
      const previous = { first: monday - 7, last: monday - 7 + elapsed }
      return build(
        'week',
        { first: monday, last: monday + 6 },
        previous,
        'Esta semana',
        formatDayRange(previous.first, previous.last),
      )
    }
    case 'month': {
      const prevMonthFirst = dayOf(t.year, t.month - 1, 1)
      const prev = partsOf(prevMonthFirst)
      const lastDay = Math.min(t.day, daysInMonth(prev.year, prev.month))
      const previous = { first: prevMonthFirst, last: prevMonthFirst + lastDay - 1 }
      return build(
        'month',
        monthRange(t.year, t.month),
        previous,
        'Este mês',
        formatDayRange(previous.first, previous.last),
      )
    }
    case 'last_month': {
      const current = monthRange(t.year, t.month - 1)
      const previous = monthRange(t.year, t.month - 2)
      return build(
        'last_month',
        current,
        previous,
        monthLabel(current.first),
        monthLabel(previous.first).toLowerCase(),
      )
    }
  }
}

/** Segunda a sexta (sem feriados). */
function isBusinessDay(day: DayNumber): boolean {
  const weekday = new Date(day * DAY_MS).getUTCDay()
  return weekday !== 0 && weekday !== 6
}

/** Dias úteis (segunda a sexta, sem feriados) entre dois dias, inclusive. */
export function countBusinessDays(first: DayNumber, last: DayNumber): number {
  let total = 0
  for (let day = first; day <= last; day++) {
    if (isBusinessDay(day)) total++
  }
  return total
}

/**
 * Dias úteis que faltam no período, contando hoje (fuso de Recife): de
 * max(hoje, primeiro dia) até o último. null = o período já acabou (o último
 * dia é antes de hoje). Num período que ainda não começou, conta todos os
 * dias úteis dele.
 */
export function remainingBusinessDays(
  period: Pick<ResolvedPeriod, 'from' | 'to'>,
  now: Date,
): number | null {
  const first = parseLocalDate(period.from)
  const last = parseLocalDate(period.to)
  if (first === null || last === null) {
    throw new ValidationError([{ field: 'from', message: 'Datas no formato AAAA-MM-DD.' }])
  }
  const today = todayInPeriodTimeZone(now)
  if (last < today) return null
  return countBusinessDays(Math.max(first, today), last)
}
