// PeriodPicker — filtro de período dos painéis (Dono, Supervisor, Vendedor e
// Master): presets e, no Personalizado, data inicial e final (inclusivas).
// Só apresentação; o estado mora na URL (useDashboardPeriod).

import { type FormEvent, useState } from 'react'
import { customRangeError, todayInRecife } from '../../hooks/useDashboardPeriod'
import type { DashboardPeriod, ManagementPeriod } from '../../lib/dashboard-api'
import styles from './PeriodPicker.module.css'

export const PERIOD_OPTIONS: { key: ManagementPeriod; label: string }[] = [
  { key: 'today', label: 'Hoje' },
  { key: 'week', label: 'Esta semana' },
  { key: 'month', label: 'Este mês' },
  { key: 'last_month', label: 'Mês anterior' },
  { key: 'custom', label: 'Personalizado' },
]

const CalendarIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
)

export function PeriodPicker({
  value,
  onChange,
}: {
  value: DashboardPeriod
  onChange: (next: DashboardPeriod) => void
}) {
  const [editing, setEditing] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const showRange = editing || value.period === 'custom'
  const error = customRangeError(from, to)

  function openCustom() {
    const today = todayInRecife()
    setFrom(value.from ?? `${today.slice(0, 8)}01`)
    setTo(value.to ?? today)
    setEditing(true)
  }

  function pick(period: ManagementPeriod) {
    if (period === 'custom') {
      openCustom()
      return
    }
    setEditing(false)
    onChange({ period, from: null, to: null })
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    if (error !== null) return
    setEditing(false)
    onChange({ period: 'custom', from, to })
  }

  const active: ManagementPeriod = editing ? 'custom' : value.period

  return (
    <div className={styles.picker}>
      <fieldset className={styles.toggle} aria-label="Período">
        {PERIOD_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.key === active}
            className={option.key === active ? `${styles.btn} ${styles.btnActive}` : styles.btn}
            onClick={() => pick(option.key)}
          >
            {option.key === 'custom' && <CalendarIcon />}
            {option.label}
          </button>
        ))}
      </fieldset>

      {showRange &&
        (editing ? (
          <form className={styles.range} onSubmit={apply}>
            <label className={styles.field}>
              <span>De</span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
                required
              />
            </label>
            <label className={styles.field}>
              <span>Até</span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                required
              />
            </label>
            <button type="submit" className={styles.apply} disabled={error !== null}>
              Aplicar
            </button>
            {value.period === 'custom' && (
              <button type="button" className={styles.cancel} onClick={() => setEditing(false)}>
                Cancelar
              </button>
            )}
            {error !== null && from && to && <span className={styles.error}>{error}</span>}
          </form>
        ) : (
          <button type="button" className={styles.summary} onClick={openCustom}>
            <CalendarIcon />
            {formatIsoDay(value.from)} – {formatIsoDay(value.to)}
            <span className={styles.edit}>Alterar</span>
          </button>
        ))}
    </div>
  )
}

function formatIsoDay(value: string | null): string {
  if (!value) return '—'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}
