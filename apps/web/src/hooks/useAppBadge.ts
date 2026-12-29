import { useEffect } from 'react'
import { syncAppBadge } from '../lib/app-badge'

/** Mantém o selo do ícone do app igual ao total de não lidos. */
export function useAppBadge(count: number, ready: boolean): void {
  useEffect(() => {
    if (!ready) return
    void syncAppBadge(count)
  }, [count, ready])
}
