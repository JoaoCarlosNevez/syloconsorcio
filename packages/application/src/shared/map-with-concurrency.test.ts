import { describe, expect, it } from 'vitest'
import { mapWithConcurrency } from './map-with-concurrency'

const tick = () => new Promise((resolve) => setTimeout(resolve, 1))

describe('mapWithConcurrency', () => {
  it('keeps the order of the items', async () => {
    const result = await mapWithConcurrency([3, 1, 2], 2, async (n) => {
      await new Promise((resolve) => setTimeout(resolve, n))
      return n * 10
    })
    expect(result).toEqual([30, 10, 20])
  })

  it('never runs more than the limit at once', async () => {
    let running = 0
    let peak = 0
    await mapWithConcurrency([1, 2, 3, 4, 5, 6, 7], 2, async () => {
      running++
      peak = Math.max(peak, running)
      await tick()
      running--
    })
    expect(peak).toBe(2)
  })

  it('returns an empty list for no items', async () => {
    expect(await mapWithConcurrency([], 3, async () => 1)).toEqual([])
  })

  it('rejects with the first error and starts no new calls', async () => {
    const started: number[] = []
    await expect(
      mapWithConcurrency([1, 2, 3, 4], 1, async (n) => {
        started.push(n)
        if (n === 2) throw new Error('boom')
        return n
      }),
    ).rejects.toThrow('boom')
    expect(started).toEqual([1, 2])
  })

  it('refuses a limit below 1', async () => {
    await expect(mapWithConcurrency([1], 0, async (n) => n)).rejects.toThrow(RangeError)
  })
})
