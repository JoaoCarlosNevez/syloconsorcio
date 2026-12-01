// Worker do aviso de sexta das comissões: a cada intervalo (e logo ao subir),
// NotifyCommissionsDueUseCase confere se já é sexta depois das 08:00 de
// Brasília e cria o aviso do dia — pro vendedor ("Previsão de comissão pra
// hoje") e pro Dono/Supervisor ("Comissões a pagar hoje"). Quem manda o push
// é o worker do Web Push (push-notifications.ts), como qualquer notificação.
//
// Seguro com várias instâncias e com reinícios: cada aviso tem chave por
// usuário/organização/dia (dedupe_key), então não duplica.

import type { NotifyCommissionsDueUseCase } from '@sylocrm/application'
import type { FastifyBaseLogger } from 'fastify'

export const COMMISSION_NOTICES_INTERVAL_MS = 5 * 60 * 1000

export function startCommissionNoticesWorker(
  useCase: NotifyCommissionsDueUseCase,
  logger: FastifyBaseLogger,
  intervalMs: number = COMMISSION_NOTICES_INTERVAL_MS,
): () => void {
  let running = false

  async function tick() {
    if (running) return
    running = true
    try {
      const { notified } = await useCase.execute({ now: new Date() })
      if (notified > 0) logger.debug({ notified }, 'commission notices synced')
    } catch (error) {
      logger.error({ err: error }, 'failed to sync commission notices')
    } finally {
      running = false
    }
  }

  void tick()
  const timer = setInterval(() => {
    void tick()
  }, intervalMs)
  return () => clearInterval(timer)
}
