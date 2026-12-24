// Autosave: chama `save` um tempo depois da última mudança (`version` sobe a
// cada edição do usuário) e, se ainda houver mudança não salva, ao sair da
// tela. Quem chama cuida de não salvar duas vezes ao mesmo tempo.

import { useEffect, useRef } from 'react'

export const AUTOSAVE_DELAY_MS = 2000

export function useAutosave(version: number, save: () => void, delayMs = AUTOSAVE_DELAY_MS) {
  const saveRef = useRef(save)
  saveRef.current = save
  const pendingRef = useRef(false)

  useEffect(() => {
    if (version === 0) return
    pendingRef.current = true
    const timer = setTimeout(() => {
      pendingRef.current = false
      saveRef.current()
    }, delayMs)
    return () => clearTimeout(timer)
  }, [version, delayMs])

  // Fechou a ficha antes do tempo: salva o que faltou.
  useEffect(
    () => () => {
      if (pendingRef.current) saveRef.current()
    },
    [],
  )
}
