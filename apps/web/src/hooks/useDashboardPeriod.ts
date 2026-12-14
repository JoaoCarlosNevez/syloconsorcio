// useDashboardPeriod — período dos painéis guardado na URL, pra recarregar ou
// compartilhar o link sem perder o filtro: ?period=today|week|last_month e,
// no personalizado, ?period=custom&from=AAAA-MM-DD&to=AAAA-MM-DD. O padrão
// (mês corrente) fica sem parâmetro. Parâmetro inválido → mês corrente.

import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { DashboardPeriod, ManagementPeriod } from '../lib/dashboard-api'

/** O mesmo limite da API (MAX_CUSTOM_PERIOD_DAYS). */
export const MAX_CUSTOM_PERIOD_DAYS = 366
const DAY_MS = 24 * 60 * 60 * 1000
const PRESETS: readonly ManagementPeriod[] = ['today', 'week', 'month', 'last_month', 'custom']
const DEFAULT_PERIOD: DashboardPeriod = { period: 'month', from: null, to: null }

/** `YYYY-MM-DD` de uma data real → ms UTC do dia; senão null. */
function dayMs(value: string | null): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const ms = Date.parse(`${value}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value) return null
  return ms
}

/** Por que o intervalo não vale (texto pra tela), ou null se vale. */
export function customRangeError(from: string | null, to: string | null): string | null {
  const start = dayMs(from)
  const end = dayMs(to)
  if (start === null || end === null) return 'Escolha a data inicial e a final.'
  if (start > end) return 'A data inicial passa da final.'
  if ((end - start) / DAY_MS + 1 > MAX_CUSTOM_PERIOD_DAYS) {
    return `O período vai até ${MAX_CUSTOM_PERIOD_DAYS} dias.`
  }
  return null
}

/** Hoje (YYYY-MM-DD) no fuso da API. */
export function todayInRecife(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(now)
}

export function parsePeriodParams(params: URLSearchParams): DashboardPeriod {
  const raw = params.get('period')
  const period = PRESETS.find((p) => p === raw)
  if (!period) return DEFAULT_PERIOD
  if (period !== 'custom') return { period, from: null, to: null }
  const from = params.get('from')
  const to = params.get('to')
  if (customRangeError(from, to) !== null) return DEFAULT_PERIOD
  return { period, from, to }
}

export function useDashboardPeriod() {
  const [searchParams, setSearchParams] = useSearchParams()
  const value = useMemo(() => parsePeriodParams(searchParams), [searchParams])

  const setPeriod = useCallback(
    (next: DashboardPeriod) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          params.delete('period')
          params.delete('from')
          params.delete('to')
          if (next.period === 'custom' && next.from && next.to) {
            params.set('period', 'custom')
            params.set('from', next.from)
            params.set('to', next.to)
          } else if (next.period !== 'month' && next.period !== 'custom') {
            params.set('period', next.period)
          }
          return params
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  return { value, setPeriod }
}
