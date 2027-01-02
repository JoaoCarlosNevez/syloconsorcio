import { describe, expect, it } from 'vitest'
import {
  firstName,
  hasSeenGreeting,
  markGreetingSeen,
  newYearGreetingKey,
  newYearGreetingYear,
} from './new-year-greeting'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

describe('newYearGreetingYear', () => {
  it('shows in the first days of January', () => {
    expect(newYearGreetingYear(new Date(2027, 0, 1, 0, 5))).toBe(2027)
    expect(newYearGreetingYear(new Date(2027, 0, 10, 23, 0))).toBe(2027)
  })

  it('stops after the 10th and outside January', () => {
    expect(newYearGreetingYear(new Date(2027, 0, 11))).toBeNull()
    expect(newYearGreetingYear(new Date(2026, 11, 31, 23, 59))).toBeNull()
  })
})

describe('greeting storage', () => {
  it('remembers per user and year', () => {
    const storage = memoryStorage()
    const key = newYearGreetingKey(2027, 'user-1')
    expect(hasSeenGreeting(storage, key)).toBe(false)
    markGreetingSeen(storage, key)
    expect(hasSeenGreeting(storage, key)).toBe(true)
    expect(hasSeenGreeting(storage, newYearGreetingKey(2027, 'user-2'))).toBe(false)
  })

  it('does not show when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const warn = console.warn
    console.warn = () => {}
    expect(hasSeenGreeting(broken, 'k')).toBe(true)
    expect(() => markGreetingSeen(broken, 'k')).not.toThrow()
    console.warn = warn
  })
})

describe('firstName', () => {
  it('takes the first word of the name', () => {
    expect(firstName('  Ana Paula Souza ')).toBe('Ana')
    expect(firstName(null)).toBeNull()
    expect(firstName('   ')).toBeNull()
  })
})
