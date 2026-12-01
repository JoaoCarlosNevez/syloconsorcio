// CelebrationHost — camada de confete + mensagem por cima de tudo. Montado
// uma vez na raiz (App.tsx), serve o web e o /m. Com prefers-reduced-motion,
// mostra só a mensagem.

import { useEffect, useRef, useState } from 'react'
import styles from './CelebrationHost.module.css'
import { type CelebrationEvent, subscribeCelebration } from './celebration-bus'
import { type Particle, createParticles, isGone, stepParticle } from './confetti'

const MESSAGE_MS = 3200
const PARTICLE_COUNT = 180

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function CelebrationHost() {
  const [event, setEvent] = useState<CelebrationEvent | null>(null)
  const [animating, setAnimating] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particlesRef = useRef<Particle[]>([])

  useEffect(
    () =>
      subscribeCelebration((next) => {
        setEvent(next)
        if (prefersReducedMotion()) return
        // Somam à rajada em curso se comemorar duas vezes seguidas.
        particlesRef.current = [
          ...particlesRef.current,
          ...createParticles(PARTICLE_COUNT, window.innerWidth, window.innerHeight),
        ]
        setAnimating(true)
      }),
    [],
  )

  // Esconde a mensagem depois de um tempo (reinicia a cada comemoração).
  useEffect(() => {
    if (!event) return
    const timer = window.setTimeout(() => setEvent(null), MESSAGE_MS)
    return () => window.clearTimeout(timer)
  }, [event])

  useEffect(() => {
    if (!animating) return
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      particlesRef.current = []
      setAnimating(false)
      return
    }
    const ratio = window.devicePixelRatio || 1
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * ratio
    canvas.height = height * ratio
    context.scale(ratio, ratio)

    let frame = 0
    const draw = () => {
      particlesRef.current = particlesRef.current
        .map(stepParticle)
        .filter((particle) => !isGone(particle, height))
      context.clearRect(0, 0, width, height)
      for (const particle of particlesRef.current) {
        context.save()
        context.translate(particle.x, particle.y)
        context.rotate(particle.rotation)
        context.fillStyle = particle.color
        context.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height)
        context.restore()
      }
      if (particlesRef.current.length > 0) {
        frame = window.requestAnimationFrame(draw)
      } else {
        setAnimating(false)
      }
    }
    frame = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(frame)
  }, [animating])

  return (
    <>
      {animating && (
        <div aria-hidden="true">
          <canvas ref={canvasRef} className={styles.canvas} />
        </div>
      )}
      <div className={styles.live} aria-live="polite">
        {event && (
          <output key={event.id} className={styles.message}>
            <span className={styles.icon}>
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 21h8" />
                <path d="M12 17v4" />
                <path d="M7 4h10v5a5 5 0 0 1-10 0Z" />
                <path d="M17 5h3v2a3 3 0 0 1-3 3" />
                <path d="M7 5H4v2a3 3 0 0 0 3 3" />
              </svg>
            </span>
            {event.message}
          </output>
        )}
      </div>
    </>
  )
}
