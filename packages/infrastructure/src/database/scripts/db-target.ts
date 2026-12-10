// Qual banco um script de banco vai tocar — dev ou prod — e a trava pra não
// errar o alvo.
//
//   dev  → apps/api/.env            (SYLO_ENV=development)
//   prod → apps/api/.env.prod.local (SYLO_ENV=production; fora do git)
//
// O arquivo precisa declarar o SYLO_ENV do alvo pedido: rodar "dev" com o
// .env apontando pra prod (ou o contrário) para aqui, antes de conectar.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export type DbTarget = 'dev' | 'prod'

const REPO_ROOT = resolve(import.meta.dirname, '../../../../..')

const ENV_FILE: Record<DbTarget, string> = {
  dev: resolve(REPO_ROOT, 'apps/api/.env'),
  prod: resolve(REPO_ROOT, 'apps/api/.env.prod.local'),
}

const EXPECTED_SYLO_ENV: Record<DbTarget, string> = {
  dev: 'development',
  prod: 'production',
}

function parseEnvFile(path: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match) continue
    const [, key, raw] = match as unknown as [string, string, string]
    values[key] = raw.replace(/^(['"])(.*)\1$/, '$2')
  }
  return values
}

export interface DbTargetEnv {
  target: DbTarget
  databaseUrl: string
  supabaseUrl: string | undefined
  supabaseServiceKey: string | undefined
  /** Só o host do banco — pra mostrar sem expor a senha. */
  host: string
}

/** Lê o alvo de `--target=dev|prod` (padrão dev). */
export function targetFromArgs(argv: readonly string[]): DbTarget {
  const arg = argv.find((a) => a.startsWith('--target='))?.split('=')[1] ?? 'dev'
  if (arg !== 'dev' && arg !== 'prod') {
    throw new Error(`--target precisa ser dev ou prod (veio "${arg}").`)
  }
  return arg
}

export function loadDbTarget(target: DbTarget): DbTargetEnv {
  const file = ENV_FILE[target]
  if (!existsSync(file)) {
    throw new Error(`Arquivo de ambiente não encontrado: ${file}`)
  }
  const env = parseEnvFile(file)
  if (env.SYLO_ENV !== EXPECTED_SYLO_ENV[target]) {
    throw new Error(
      `${file} não declara SYLO_ENV=${EXPECTED_SYLO_ENV[target]} (está "${env.SYLO_ENV ?? ''}"). Parei pra não rodar no banco errado.`,
    )
  }
  const databaseUrl = env.DATABASE_URL
  if (!databaseUrl) throw new Error(`${file} sem DATABASE_URL.`)
  return {
    target,
    databaseUrl,
    supabaseUrl: env.SUPABASE_URL,
    supabaseServiceKey: env.SUPABASE_SERVICE_KEY,
    host: new URL(databaseUrl).host,
  }
}
