// Mensagem de Feliz Ano Novo — aparece uma vez ao entrar (web e app do celular).
import { Button, Modal } from '@sylocrm/ui'
import { useNewYearGreeting } from '../../hooks/useNewYearGreeting'
import styles from './NewYearGreeting.module.css'

function SparklesArt() {
  return (
    <svg className={styles.art} viewBox="0 0 120 64" aria-hidden="true">
      <path
        d="M60 6l4.5 13.5L78 24l-13.5 4.5L60 42l-4.5-13.5L42 24l13.5-4.5z"
        fill="currentColor"
      />
      <path
        d="M24 30l2.5 7.5L34 40l-7.5 2.5L24 50l-2.5-7.5L14 40l7.5-2.5z"
        fill="currentColor"
        opacity="0.7"
      />
      <path d="M96 12l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="currentColor" opacity="0.8" />
      <circle cx="90" cy="48" r="3" fill="currentColor" opacity="0.6" />
      <circle cx="34" cy="14" r="2.5" fill="currentColor" opacity="0.5" />
      <circle cx="108" cy="38" r="2" fill="currentColor" opacity="0.5" />
      <circle cx="10" cy="22" r="2" fill="currentColor" opacity="0.4" />
    </svg>
  )
}

export function NewYearGreeting() {
  const { open, year, name, dismiss } = useNewYearGreeting()
  if (!open || !year) return null
  return (
    <Modal open onClose={dismiss} size="sm">
      <div className={styles.content}>
        <SparklesArt />
        <p className={styles.eyebrow}>Ano novo</p>
        <h2 className={styles.title}>{name ? `Feliz ${year}, ${name}!` : `Feliz ${year}!`}</h2>
        <p className={styles.text}>
          Obrigado por ter feito parte de {year - 1} com a gente. Que {year} venha com muitas
          vendas, cotas contempladas e metas batidas. Bora fazer deste o melhor ano até agora!
        </p>
        <Button onClick={dismiss}>Bora!</Button>
      </div>
    </Modal>
  )
}
