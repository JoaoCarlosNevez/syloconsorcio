// Drizzle client factory — the single entry point to the database.
//
// ADR-02: Drizzle is the sole ORM. All database queries go through this client.
// Never import drizzle-orm outside of packages/infrastructure.
//
// No top-level side effects. The database connection is established
// only when createDatabase() is called with a valid config.
// This makes testing and dependency injection straightforward.

import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { type QueryTracker, createSelfHealingPool, trackLazyQuery } from './self-healing-pool'

export type DatabaseConfig = {
  /** Full PostgreSQL connection string */
  url: string
  /** Maximum number of connections in the pool (default: 10) */
  maxConnections?: number
  /**
   * SSL mode (default: false for local Postgres).
   * Supabase requires 'require' — its certificate chain fails strict boolean verification.
   */
  ssl?: boolean | 'require'
  /**
   * Liga o pool que se recupera sozinho (ver self-healing-pool.ts): consulta
   * aberta há mais que isso faz o pool ser trocado. Sem isso, nada muda.
   */
  stuckQueryMs?: number
  onPoolRecycled?: (stuck: { label: string; stuckForMs: number }) => void
}

export type Database = ReturnType<typeof createDatabase>

export function createDatabase(config: DatabaseConfig): ReturnType<typeof drizzle> {
  const stuckAfterMs = config.stuckQueryMs
  if (!stuckAfterMs) return openPool(config, null).db
  return createSelfHealingPool((tracker) => openPool(config, tracker), {
    stuckAfterMs,
    onRecycle: config.onPoolRecycled,
    onCloseError: (error) => console.error('[database] erro ao fechar o pool antigo', error),
  }).db
}

function openPool(
  config: DatabaseConfig,
  tracker: QueryTracker | null,
): { db: ReturnType<typeof drizzle>; close: () => Promise<void> } {
  const client = postgres(config.url, {
    max: config.maxConnections ?? 10,
    ssl: config.ssl ?? false,
    // Devolve ao pooler conexões paradas — sem isso cada processo (API local,
    // API da VPS) segura as suas pra sempre e o limite do Supabase (15 no
    // modo sessão) estoura: "EMAXCONNSESSION max clients reached".
    // 2 min: a API fica longe do banco e abrir conexão nova (TCP + TLS +
    // login) custa ~0,7s; com 20s quase todo clique depois de uma pausa
    // pagava isso. Produção e dev usam o modo transação (6543), que aguenta.
    idle_timeout: 120,
    // O pooler do Supabase em modo transação (porta 6543, o recomendado pra
    // servidor) não suporta prepared statements. Desligado sempre: funciona
    // também no modo sessão.
    prepare: false,
    // Conexão que não abre em 10s vira erro em vez de deixar a requisição presa.
    connect_timeout: 10,
    // Troca cada conexão a cada ~10 min: uma conexão morta em silêncio (o pooler
    // derrubou, a rede caiu sem avisar) não fica no pool pra sempre. Em
    // 09/11/2026 o pool da API de produção travou por 17h sem nenhum erro.
    // (Só vale pra conexão livre: uma presa esperando resposta nunca é
    // trocada — quem cuida dessas é o self-healing-pool.)
    max_lifetime: 600,
  })

  if (tracker) {
    const unsafe = client.unsafe.bind(client)
    client.unsafe = ((query: string, ...rest: unknown[]) =>
      trackLazyQuery(
        (unsafe as (q: string, ...r: unknown[]) => ReturnType<typeof unsafe>)(query, ...rest),
        tracker,
        query.replace(/\s+/g, ' ').slice(0, 160),
      )) as typeof client.unsafe
    const begin = client.begin.bind(client)
    client.begin = ((...args: unknown[]) => {
      const finish = tracker.start('transaction')
      const result = (begin as (...a: unknown[]) => Promise<unknown>)(...args)
      result.then(finish, finish)
      return result
    }) as typeof client.begin
  }

  // Encerrar dá 5s pras consultas em andamento e derruba o que sobrar.
  return { db: drizzle(client), close: () => client.end({ timeout: 5 }) }
}

/**
 * Confirma que o banco responde: roda `select 1` com prazo. Usado pelo
 * /health, então um pool travado derruba o healthcheck e o Swarm reinicia o
 * container sozinho.
 */
export async function pingDatabase(db: Database, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Banco não respondeu em ${timeoutMs}ms`)), timeoutMs)
  })
  try {
    await Promise.race([db.execute(sql`select 1`), timeout])
  } finally {
    clearTimeout(timer)
  }
}
