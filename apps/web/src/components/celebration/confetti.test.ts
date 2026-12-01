import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CELEBRATION_MESSAGE,
  emitCelebration,
  subscribeCelebration,
} from './celebration-bus'
import { createParticles, isGone, stepParticle } from './confetti'

describe('confetti', () => {
  it('shoots from both bottom corners, upwards', () => {
    const particles = createParticles(4, 800, 600, () => 0.5)
    expect(particles.map((p) => p.x)).toEqual([0, 800, 0, 800])
    expect(particles.every((p) => p.y === 600 && p.vy < 0)).toBe(true)
    expect(particles[0]?.vx).toBeGreaterThan(0)
    expect(particles[1]?.vx).toBeLessThan(0)
  })

  it('falls back down and leaves the screen', () => {
    let [particle] = createParticles(1, 800, 600, () => 0.5)
    if (!particle) throw new Error('no particle')
    let frames = 0
    while (!isGone(particle, 600) && frames < 1000) {
      particle = stepParticle(particle)
      frames++
    }
    expect(frames).toBeGreaterThan(30)
    expect(frames).toBeLessThan(1000)
  })
})

describe('celebration bus', () => {
  it('delivers the message (or the default) until unsubscribed', () => {
    const received: string[] = []
    const unsubscribe = subscribeCelebration((event) => received.push(event.message))
    emitCelebration('Venda fechada!')
    emitCelebration()
    unsubscribe()
    emitCelebration('ignored')
    expect(received).toEqual(['Venda fechada!', DEFAULT_CELEBRATION_MESSAGE])
  })
})
