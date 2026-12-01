// Física do confete — lógica pura (sem DOM), desenhada num <canvas> pelo
// CelebrationHost. Sem biblioteca externa.

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  rotation: number
  spin: number
  width: number
  height: number
  color: string
}

/** Cores das patentes (tiers.ts) + verde de sucesso. */
export const CONFETTI_COLORS = [
  '#F2C29B',
  '#9A5424',
  '#FFE083',
  '#C08A00',
  '#9ECBFF',
  '#005ECC',
  '#B69EFF',
  '#4B00CC',
  '#22C55E',
] as const

const GRAVITY = 0.32
const DRAG = 0.985

/** Duas rajadas, dos cantos de baixo, em direção ao centro da tela. */
export function createParticles(
  count: number,
  width: number,
  height: number,
  random: () => number = Math.random,
): Particle[] {
  return Array.from({ length: count }, (_, index) => {
    const fromLeft = index % 2 === 0
    const angle = (fromLeft ? -60 : -120) + (random() - 0.5) * 40
    const speed = 13 + random() * 11
    const radians = (angle * Math.PI) / 180
    return {
      x: fromLeft ? 0 : width,
      y: height,
      vx: Math.cos(radians) * speed,
      vy: Math.sin(radians) * speed,
      rotation: random() * Math.PI * 2,
      spin: (random() - 0.5) * 0.3,
      width: 6 + random() * 6,
      height: 4 + random() * 4,
      color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)] ?? CONFETTI_COLORS[0],
    }
  })
}

/** Avança um quadro (~16ms). */
export function stepParticle(particle: Particle): Particle {
  const vx = particle.vx * DRAG
  const vy = particle.vy * DRAG + GRAVITY
  return {
    ...particle,
    x: particle.x + vx,
    y: particle.y + vy,
    vx,
    vy,
    rotation: particle.rotation + particle.spin,
  }
}

/** Saiu por baixo da tela — pode ser descartado. */
export function isGone(particle: Particle, height: number): boolean {
  return particle.vy > 0 && particle.y > height + 20
}
