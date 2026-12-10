// Aplica as migrations SQL (src/database/migrations/NNNN_*.sql) que ainda não
// rodaram no banco alvo, em ordem, cada uma numa transação. Guarda o que já
// rodou em sylo_meta.migrations (schema fora da API REST do Supabase).
//
//   pnpm db:migrate:dev              → banco de dev (apps/api/.env)
//   pnpm db:migrate:prod             → produção (apps/api/.env.prod.local)
//   ... -- --status                  → só lista o que falta
//   ... -- --baseline                → marca TODAS as existentes como aplicadas
//                                      sem rodar (banco que já está em dia)
//
// Fluxo: migration nova roda primeiro no dev; vai pra prod junto do deploy.

import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import postgres from 'postgres'
import { loadDbTarget, targetFromArgs } from './db-target'

const MIGRATIONS_DIR = resolve(import.meta.dirname, '../migrations')

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort()
}

async function main() {
  const argv = process.argv.slice(2)
  const target = targetFromArgs(argv)
  const baseline = argv.includes('--baseline')
  const statusOnly = argv.includes('--status')
  const db = loadDbTarget(target)
  console.log(`Alvo: ${target.toUpperCase()} (${db.host})`)

  const sql = postgres(db.databaseUrl, { max: 1, prepare: false, onnotice: () => {} })
  try {
    // --status só lê: não cria nada no banco.
    const [meta] = await sql<{ exists: boolean }[]>`
      SELECT to_regclass('sylo_meta.migrations') IS NOT NULL AS exists`
    if (!meta?.exists && !statusOnly) {
      await sql`CREATE SCHEMA IF NOT EXISTS sylo_meta`
      await sql`CREATE TABLE IF NOT EXISTS sylo_meta.migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`
    }
    const applied = new Set(
      meta?.exists || !statusOnly
        ? (await sql<{ name: string }[]>`SELECT name FROM sylo_meta.migrations`).map((r) => r.name)
        : [],
    )
    // Registro vazio = banco nunca rastreado: rodar tudo de novo seria um desastre.
    if (!baseline && !statusOnly && applied.size === 0) {
      throw new Error(
        'Este banco ainda não tem registro de migrations. Se ele já está em dia, rode com --baseline primeiro.',
      )
    }
    const pending = migrationFiles().filter((name) => !applied.has(name))

    if (pending.length === 0) {
      console.log('Nada pendente — banco em dia.')
      return
    }
    if (statusOnly) {
      console.log(`Pendentes (${pending.length}):\n  ${pending.join('\n  ')}`)
      return
    }
    if (baseline) {
      for (const name of pending) {
        await sql`INSERT INTO sylo_meta.migrations (name) VALUES (${name}) ON CONFLICT DO NOTHING`
      }
      console.log(`Baseline: ${pending.length} marcadas como aplicadas (nenhuma rodou).`)
      return
    }
    for (const name of pending) {
      const body = readFileSync(resolve(MIGRATIONS_DIR, name), 'utf8')
      await sql.begin(async (tx) => {
        await tx.unsafe(body)
        await tx`INSERT INTO sylo_meta.migrations (name) VALUES (${name})`
      })
      console.log(`✓ ${name}`)
    }
    console.log(`${pending.length} migration(s) aplicada(s) em ${target.toUpperCase()}.`)
  } finally {
    await sql.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
