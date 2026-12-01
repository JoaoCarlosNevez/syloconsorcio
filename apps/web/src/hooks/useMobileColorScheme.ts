// useMobileColorScheme — modo escuro do app do celular (/m), seguindo o tema
// do sistema (prefers-color-scheme). Só o /m usa: o /app continua claro.
//
// Marca data-theme no <html> enquanto o /m está montado (o fundo do body e os
// modais em portal, como o recorte de foto e os toasts, pegam os tokens
// escuros) e devolve o tema pra o MobileLayout pôr também na casca — lá os
// tokens escuros vencem as cores do White Label, que o brand-theme grava
// inline no <html>.

import { useEffect, useState } from 'react'
import type { ColorScheme } from '../lib/pwa-branding'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function currentScheme(): ColorScheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

export function useMobileColorScheme(): ColorScheme {
  const [scheme, setScheme] = useState<ColorScheme>(currentScheme)

  useEffect(() => {
    if (!window.matchMedia) return
    const query = window.matchMedia(DARK_QUERY)
    const onChange = () => setScheme(query.matches ? 'dark' : 'light')
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const previous = root.getAttribute('data-theme')
    root.setAttribute('data-theme', scheme)
    // Também deixa os controles nativos (inputs, rolagem) no tema certo.
    root.style.colorScheme = scheme
    return () => {
      if (previous === null) root.removeAttribute('data-theme')
      else root.setAttribute('data-theme', previous)
      root.style.removeProperty('color-scheme')
    }
  }, [scheme])

  return scheme
}
