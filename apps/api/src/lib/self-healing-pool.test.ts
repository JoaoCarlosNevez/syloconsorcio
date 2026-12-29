import { createSelfHealingPool, trackLazyQuery } from '@sylocrm/infrastructure'
import { afterEach, describe, expect, it, vi } from 'vitest'

type FakeDb = { id: number; name(): string }

function setup() {
  let clock = 0
  const closed: number[] = []
  const trackers: Parameters<Parameters<typeof createSelfHealingPool<FakeDb>>[0]>[0][] = []
  const onRecycle = vi.fn()
  const pool = createSelfHealingPool<FakeDb>(
    (tracker) => {
      const id = trackers.length + 1
      trackers.push(tracker)
      return {
        db: {
          id,
          name() {
            return `pool ${this.id}`
          },
        },
        close: async () => {
          closed.push(id)
        },
      }
    },
    { stuckAfterMs: 30_000, checkEveryMs: 60_000, now: () => clock, onRecycle },
  )
  return {
    pool,
    closed,
    trackers,
    onRecycle,
    advance: (ms: number) => {
      clock += ms
    },
  }
}

describe('createSelfHealingPool', () => {
  let stop: (() => void) | undefined
  afterEach(() => stop?.())

  it('keeps the pool while queries finish in time', () => {
    const t = setup()
    stop = t.pool.stop
    const finish = t.trackers[0]?.start('select 1')
    t.advance(29_000)
    t.pool.check()
    finish?.()
    t.advance(60_000)
    t.pool.check()
    expect(t.pool.db.name()).toBe('pool 1')
    expect(t.onRecycle).not.toHaveBeenCalled()
  })

  it('swaps to a fresh pool and closes the old one when a query hangs', () => {
    const t = setup()
    stop = t.pool.stop
    t.trackers[0]?.start('select * from leads')
    t.advance(31_000)
    t.pool.check()
    expect(t.pool.db.name()).toBe('pool 2')
    expect(t.closed).toEqual([1])
    expect(t.onRecycle).toHaveBeenCalledWith({ label: 'select * from leads', stuckForMs: 31_000 })
    // A consulta presa do pool antigo não derruba o novo de novo.
    t.advance(60_000)
    t.pool.check()
    expect(t.pool.db.name()).toBe('pool 2')
  })
})

describe('trackLazyQuery', () => {
  it('starts timing on the first then and stops when the query settles', async () => {
    const events: string[] = []
    const tracker = {
      start: (label: string) => {
        events.push(`start ${label}`)
        return () => events.push('finish')
      },
    }
    const query = trackLazyQuery(Promise.resolve(42), tracker, 'q')
    expect(events).toEqual([])
    await expect(query).resolves.toBe(42)
    expect(events).toEqual(['start q', 'finish'])
  })

  it('stops the timer when the query fails', async () => {
    const events: string[] = []
    const tracker = { start: () => () => events.push('finish') }
    const query = trackLazyQuery(Promise.reject(new Error('boom')), tracker, 'q')
    await expect(query).rejects.toThrow('boom')
    expect(events).toEqual(['finish'])
  })
})
