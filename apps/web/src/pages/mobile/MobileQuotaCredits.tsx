// Cotas + crédito no celular: com 1 cota é um campo só de crédito; com 2 ou
// mais aparece um campo de crédito por cota e o total embaixo (é o total que
// fica salvo no lead).

import { formatBRL } from '../../lib/lead-adapters'
import styles from './Mobile.module.css'

export function MobileQuotaCredits({
  quotaCount,
  values,
  onQuotaCount,
  onValue,
  totalCents,
  creditLabel,
  placeholder,
  required = false,
}: {
  quotaCount: string
  values: string[]
  onQuotaCount: (raw: string) => void
  onValue: (index: number, raw: string) => void
  /** Soma dos créditos — só aparece com 2+ cotas. */
  totalCents: number
  creditLabel: string
  placeholder: string
  required?: boolean
}) {
  const several = values.length > 1
  return (
    <>
      <div className={styles.two}>
        <label className={styles.field}>
          {several ? `${creditLabel} — cota 1` : creditLabel}
          <input
            className={styles.input}
            value={values[0] ?? ''}
            onChange={(e) => onValue(0, e.target.value)}
            inputMode="numeric"
            placeholder={placeholder}
            required={required}
          />
        </label>
        <label className={styles.field}>
          Cotas
          <input
            className={styles.input}
            value={quotaCount}
            onChange={(e) => onQuotaCount(e.target.value.replace(/\D/g, '').slice(0, 2))}
            inputMode="numeric"
          />
        </label>
      </div>
      {values.slice(1).map((value, offset) => {
        const index = offset + 1
        return (
          <label key={`quota-credit-${index + 1}`} className={styles.field}>
            {`${creditLabel} — cota ${index + 1}`}
            <input
              className={styles.input}
              value={value}
              onChange={(e) => onValue(index, e.target.value)}
              inputMode="numeric"
              placeholder={placeholder}
              required={required}
            />
          </label>
        )
      })}
      {several && totalCents > 0 && (
        <p className={styles.note}>Total do crédito: R$ {formatBRL(totalCents)}</p>
      )}
    </>
  )
}
