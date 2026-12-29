// Pool que se recupera sozinho de consultas que nunca voltam.
//
// Em produção (API na VPS → pooler do Supabase em modo transação), de tempos
// em tempos uma consulta é enviada e a resposta nunca chega: o socket continua
// vivo (o keepalive passa), o banco não tem nada rodando (pg_stat_activity
// vazio) e o postgres.js espera pra sempre. Conexão ocupada não sofre
// idle_timeout nem max_lifetime, então cada uma dessas fica presa até o
// processo morrer. Ao longo de dias o pool inteiro entope, o /health falha e o
// Swarm reinicia o container (quedas de 22/12 e 28/12/2026). Até lá, cada
// usuário que caiu numa conexão presa ficou com a tela carregando.
//
// Aqui cada consulta é cronometrada; se alguma passa do prazo, o pool inteiro
// é trocado por um novo — as próximas consultas já vão pro novo — e o antigo é
// encerrado, o que derruba as conexões presas e devolve erro pra quem esperava.

export type QueryTracker = {
  /** Marca o início de uma consulta; chame o retorno quando ela terminar. */
  start(label: string): () => void
}

export type OpenedPool<D> = { db: D; close: () => Promise<void> }

export type StuckQuery = { label: string; stuckForMs: number }

export type SelfHealingOptions = {
  /** Consulta aberta há mais que isso conta como presa. */
  stuckAfterMs: number
  /** De quanto em quanto tempo olhar (padrão: 5s). */
  checkEveryMs?: number
  now?: () => number
  onRecycle?: (stuck: StuckQuery) => void
  onCloseError?: (error: unknown) => void
}

export type SelfHealingPool<D> = {
  /** Sempre aponta pro pool atual — pode ser guardado à vontade. */
  db: D
  /** Procura consultas presas agora (o timer já chama sozinho). */
  check: () => void
  stop: () => void
}

type Running = { label: string; startedAt: number; generation: number }

export function createSelfHealingPool<D extends object>(
  open: (tracker: QueryTracker) => OpenedPool<D>,
  options: SelfHealingOptions,
): SelfHealingPool<D> {
  const now = options.now ?? Date.now
  const running = new Set<Running>()
  let generation = 0

  const trackerFor = (gen: number): QueryTracker => ({
    start(label) {
      const entry: Running = { label, startedAt: now(), generation: gen }
      running.add(entry)
      return () => {
        running.delete(entry)
      }
    },
  })

  let current = open(trackerFor(generation))

  const check = () => {
    const at = now()
    let oldest: Running | undefined
    for (const entry of running) {
      if (entry.generation !== generation) continue
      if (!oldest || entry.startedAt < oldest.startedAt) oldest = entry
    }
    if (!oldest || at - oldest.startedAt < options.stuckAfterMs) return

    const old = current
    const oldGeneration = generation
    generation += 1
    current = open(trackerFor(generation))
    for (const entry of running) {
      if (entry.generation === oldGeneration) running.delete(entry)
    }
    options.onRecycle?.({ label: oldest.label, stuckForMs: at - oldest.startedAt })
    old.close().catch((error: unknown) => options.onCloseError?.(error))
  }

  const timer = setInterval(check, options.checkEveryMs ?? 5000)
  timer.unref?.()

  const db = new Proxy({} as D, {
    get(_target, property) {
      const value: unknown = Reflect.get(current.db, property, current.db)
      return typeof value === 'function' ? value.bind(current.db) : value
    },
  })

  return { db, check, stop: () => clearInterval(timer) }
}

/**
 * Cronometra uma consulta do postgres.js sem mudar quando ela roda: o
 * postgres.js só dispara a consulta no primeiro `then`, então o cronômetro
 * começa ali, e não quando a consulta é montada.
 */
export function trackLazyQuery<Q extends PromiseLike<unknown>>(
  query: Q,
  tracker: QueryTracker,
  label: string,
): Q {
  const originalThen = query.then
  let started = false
  const patchedThen = function (this: Q, ...args: Parameters<Q['then']>) {
    if (!started) {
      started = true
      const finish = tracker.start(label)
      originalThen.call(this, finish, finish)
    }
    return originalThen.apply(this, args)
  }
  Object.defineProperty(query, 'then', { value: patchedThen, configurable: true, writable: true })
  return query
}
