// Canal entre quem comemora (useCelebration) e quem desenha (CelebrationHost).
// Um módulo simples em vez de Context: o host fica na raiz do App e qualquer
// tela — web ou /m — dispara sem precisar de Provider.

export interface CelebrationEvent {
  id: number
  message: string
}

type Listener = (event: CelebrationEvent) => void

export const DEFAULT_CELEBRATION_MESSAGE = 'Parabéns pela venda!'

const listeners = new Set<Listener>()
let nextId = 1

export function subscribeCelebration(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitCelebration(message?: string): void {
  const event = { id: nextId++, message: message?.trim() || DEFAULT_CELEBRATION_MESSAGE }
  for (const listener of listeners) listener(event)
}
