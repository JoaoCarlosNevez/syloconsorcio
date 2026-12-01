// Peças compartilhadas das telas do celular: folha que sobe de baixo,
// aviso rápido (toast) e a barra "voltar".

import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styles from './Mobile.module.css'
import { BackIcon, CloseIcon } from './icons'

/** Altura do teclado virtual do iPhone: o Safari encolhe só a área visível
 * (visualViewport), não a página — sem isso a folha presa embaixo fica atrás
 * do teclado. No Android o Chrome já encolhe a página e o valor fica 0. */
function useKeyboardOffset(): number {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () =>
      setOffset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop))
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  return offset
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const keyboardOffset = useKeyboardOffset()
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <button type="button" className={styles.scrim} aria-label="Fechar" onClick={onClose} />
      <dialog
        open
        className={styles.sheet}
        aria-modal="true"
        // Valor dinâmico (altura do teclado) — por isso no style.
        style={{ '--keyboard-offset': `${keyboardOffset}px` } as CSSProperties}
      >
        <div className={styles.grab} />
        <button type="button" className={styles.sheetClose} aria-label="Fechar" onClick={onClose}>
          <CloseIcon />
        </button>
        {children}
      </dialog>
    </>
  )
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const show = useCallback((text: string) => {
    setMessage(text)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(null), 2600)
  }, [])
  const node = message ? <output className={styles.toast}>{message}</output> : null
  return { show, node }
}

export function BackBar({
  label = 'Voltar',
  fallback = '/m',
}: { label?: string; fallback?: string }) {
  const navigate = useNavigate()
  return (
    <div className={styles.backBar}>
      <button
        type="button"
        className={styles.backButton}
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(fallback))}
      >
        <BackIcon />
        {label}
      </button>
    </div>
  )
}

/** Reconta a cada segundo — pra contagens regressivas. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** Valor que só muda depois de `delayMs` sem digitação — pra buscas. */
export function useDebounced(value: string, delayMs = 300): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(id)
  }, [value, delayMs])
  return debounced
}
