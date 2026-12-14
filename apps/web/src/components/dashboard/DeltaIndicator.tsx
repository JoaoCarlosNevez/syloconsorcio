// DeltaIndicator — variação de um card contra o período anterior: seta verde
// (melhorou), vermelha (piorou) ou neutra (igual / sem base pra comparar —
// "—"). Nos tempos (primeira resposta, ciclo) subir é piorar.

import type { PeriodDeltas, PeriodInfo } from '../../lib/dashboard-api'
import styles from './DeltaIndicator.module.css'

export interface CardComparison {
  /** Variação; null = sem base pra comparar (anterior zerado ou sem dados). */
  delta: number | null
  /** % sobre o anterior, ou pontos percentuais (conversão). */
  unit: 'percent' | 'points'
  /** O período anterior, ex. "1–14 nov", "ontem". */
  against: string
  /** Cor: subir é bom (padrão) ou ruim (tempos, ex. ciclo de venda). */
  higherIsBetter?: boolean
}

/** Variação de um número do painel contra o período anterior. */
export function comparisonOf(data: PeriodInfo, key: keyof PeriodDeltas): CardComparison {
  return {
    delta: data.comparison.deltas[key],
    unit: key === 'conversionPoints' ? 'points' : 'percent',
    against: data.comparison.label,
  }
}

function formatDelta(delta: number, unit: CardComparison['unit']): string {
  const abs = Math.abs(delta).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
  return unit === 'points' ? `${sign}${abs} p.p.` : `${sign}${abs}%`
}

const Arrow = ({ up }: { up: boolean }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {up ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M19 12l-7 7-7-7" />}
  </svg>
)

export function DeltaIndicator({ comparison }: { comparison: CardComparison }) {
  const { delta, unit, against, higherIsBetter = true } = comparison
  const good = delta !== null && (higherIsBetter ? delta > 0 : delta < 0)
  const tone = delta === null || delta === 0 ? styles.neutral : good ? styles.up : styles.down
  const text = delta === null ? '—' : formatDelta(delta, unit)
  const title =
    delta === null
      ? `Sem base pra comparar com ${against}`
      : `${text} em relação a ${against} (período anterior)`
  return (
    <span className={styles.delta} title={title}>
      <span className={`${styles.chip} ${tone}`}>
        {delta !== null && delta !== 0 && <Arrow up={delta > 0} />}
        {text}
      </span>
      <span className={styles.against}>vs. {against}</span>
    </span>
  )
}

/** Marca de indicador "retrato de agora" — não muda com o período. */
export function NowBadge({ label = 'Agora' }: { label?: string }) {
  return (
    <span className={styles.now} title="Situação atual — não depende do período escolhido">
      <span className={styles.nowDot} aria-hidden="true" />
      {label}
    </span>
  )
}
