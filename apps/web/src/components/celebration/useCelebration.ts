// useCelebration — dispara o confete + mensagem de parabéns (ex: lead Ganho).
// Precisa do <CelebrationHost /> montado na raiz (App.tsx).

import { useMemo } from 'react'
import { emitCelebration } from './celebration-bus'

export function useCelebration(): { celebrate: (message?: string) => void } {
  return useMemo(() => ({ celebrate: emitCelebration }), [])
}
