import { useCallback, useState } from 'react'
import {
  firstName,
  hasSeenGreeting,
  markGreetingSeen,
  newYearGreetingKey,
  newYearGreetingYear,
} from '../lib/new-year-greeting'
import { useCurrentUser } from './useCurrentUser'

export function useNewYearGreeting() {
  const { data: user } = useCurrentUser()
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const year = newYearGreetingYear(new Date())
  const key = user && year ? newYearGreetingKey(year, user.id) : null
  const open = key !== null && key !== dismissedKey && !hasSeenGreeting(localStorage, key)

  const dismiss = useCallback(() => {
    if (!key) return
    markGreetingSeen(localStorage, key)
    setDismissedKey(key)
  }, [key])

  return { open, year, name: firstName(user?.name ?? null), dismiss }
}
