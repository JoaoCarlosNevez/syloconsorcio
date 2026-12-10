// Monta um banco de DEV novo (pnpm db:bootstrap-dev):
//
//   0. se o public está vazio, cria as tabelas a partir do schema.ts
//      (`drizzle-kit push`) — num banco que já tem tabelas, pula;
//   1. liga RLS em todas as tabelas do public (default-deny pra anon key —
//      ver migrations-notes/enable_rls.sql);
//   2. cria os buckets do Storage (ícones e avatares públicos, documentos
//      de cliente privados);
//   3. marca todas as migrations atuais como aplicadas (baseline);
//   4. compara colunas e índices com a PRODUÇÃO (só leitura) e lista as
//      diferenças — o dev tem que nascer igual.
//
// Só roda com --target=dev (o .env precisa declarar SYLO_ENV=development).

import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'
import { loadDbTarget } from './db-target'

const BUCKETS: { id: string; public: boolean }[] = [
  { id: 'organization-icons', public: true },
  { id: 'user-avatars', public: true },
  { id: 'lead-documents', public: false },
]

type Sql = ReturnType<typeof postgres>

async function schemaSnapshot(sql: Sql): Promise<Set<string>> {
  const columns = await sql<{ line: string }[]>`
    SELECT 'col ' || table_name || '.' || column_name || ' ' || data_type || ' null=' ||
      is_nullable || ' default=' || coalesce(column_default, '') AS line
    FROM information_schema.columns WHERE table_schema = 'public'`
  const indexes = await sql<{ line: string }[]>`
    SELECT 'idx ' || indexdef AS line FROM pg_indexes WHERE schemaname = 'public'`
  const rls = await sql<{ line: string }[]>`
    SELECT 'rls ' || c.relname || ' ' || c.relrowsecurity AS line
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'`
  return new Set([...columns, ...indexes, ...rls].map((r) => r.line))
}

async function main() {
  const dev = loadDbTarget('dev')
  console.log(`Montando DEV (${dev.host})`)
  const sql = postgres(dev.databaseUrl, { max: 1, prepare: false, onnotice: () => {} })
  try {
    // 0. Tabelas (só num banco vazio)
    const [row] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM pg_tables WHERE schemaname = 'public'`
    const count = row?.count ?? 0
    if (count === 0) {
      console.log('Banco vazio — criando as tabelas do schema.ts (drizzle-kit push)…')
      execFileSync('npx', ['drizzle-kit', 'push', '--force'], {
        cwd: resolve(import.meta.dirname, '../../..'),
        env: { ...process.env, DATABASE_URL: dev.databaseUrl },
        stdio: 'inherit',
      })
    } else {
      console.log(`Banco já tem ${count} tabela(s) — pulando a criação.`)
    }

    // 1. RLS em tudo
    const tables = await sql<{ relname: string }[]>`
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`
    for (const { relname } of tables) {
      await sql.unsafe(`ALTER TABLE public."${relname}" ENABLE ROW LEVEL SECURITY`)
    }
    console.log(`✓ RLS ligado em ${tables.length} tabela(s)`)

    // 2. Buckets
    if (!dev.supabaseUrl || !dev.supabaseServiceKey) {
      throw new Error('apps/api/.env sem SUPABASE_URL / SUPABASE_SERVICE_KEY do dev.')
    }
    const supabase = createClient(dev.supabaseUrl, dev.supabaseServiceKey, {
      auth: { persistSession: false },
    })
    for (const bucket of BUCKETS) {
      const { error } = await supabase.storage.createBucket(bucket.id, { public: bucket.public })
      if (error && !/already exists/i.test(error.message)) throw error
    }
    console.log(`✓ Buckets: ${BUCKETS.map((b) => b.id).join(', ')}`)

    // 3. Baseline das migrations
    await sql`CREATE SCHEMA IF NOT EXISTS sylo_meta`
    await sql`CREATE TABLE IF NOT EXISTS sylo_meta.migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`
    const files = readdirSync(resolve(import.meta.dirname, '../migrations')).filter((n) =>
      /^\d{4}_.+\.sql$/.test(n),
    )
    for (const name of files) {
      await sql`INSERT INTO sylo_meta.migrations (name) VALUES (${name}) ON CONFLICT DO NOTHING`
    }
    console.log(`✓ Baseline: ${files.length} migrations marcadas`)

    // 4. Comparar com a produção (só leitura)
    const prod = loadDbTarget('prod')
    const prodSql = postgres(prod.databaseUrl, { max: 1, prepare: false })
    try {
      const [devShape, prodShape] = await Promise.all([
        schemaSnapshot(sql),
        schemaSnapshot(prodSql),
      ])
      const onlyProd = [...prodShape].filter((line) => !devShape.has(line)).sort()
      const onlyDev = [...devShape].filter((line) => !prodShape.has(line)).sort()
      if (onlyProd.length === 0 && onlyDev.length === 0) {
        console.log('✓ Estrutura do DEV igual à da PRODUÇÃO')
      } else {
        console.log(`⚠ Só na PRODUÇÃO (${onlyProd.length}):\n  ${onlyProd.join('\n  ')}`)
        console.log(`⚠ Só no DEV (${onlyDev.length}):\n  ${onlyDev.join('\n  ')}`)
      }
    } finally {
      await prodSql.end()
    }
  } finally {
    await sql.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
