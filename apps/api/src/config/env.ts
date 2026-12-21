// Environment variable configuration — validated at startup.
// If required variables are missing or invalid, the process exits immediately.
// This prevents the API from starting in a misconfigured state.
//
// All variables have defaults so the API starts cleanly for local development
// without a .env file, with the exception of secrets which are always optional
// and cause specific features to be disabled when absent.

import { z } from 'zod'

/** Variável que o docker stack repassa vazia quando não está no api.env
 * conta como ausente (senão um "" quebraria a validação da URL). */
function unsetIfEmpty<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema)
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default('0.0.0.0'),
  // Um ou mais endereços do front, separados por vírgula.
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // Infrastructure — optional until the database layer is wired up
  DATABASE_URL: z.string().url().optional(),
  // Conexões simultâneas com o banco por processo. Use o pooler do Supabase em
  // modo transação (porta 6543) — no modo sessão (5432) o plano limita a 15
  // clientes somando todos os processos.
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_KEY: z.string().optional(),

  // Atrás de um proxy (Traefik, Fly, Railway…), "true" faz o Fastify ler o IP
  // real do cliente do X-Forwarded-For — sem isso os limites por IP (webhook
  // sem chave, página pública da proposta) viram um limite só pra todo mundo.
  // Deixe desligado com a API exposta direto: o header poderia ser forjado.
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  // Frontend URL for CORS (set in production to the Vercel URL)
  FRONTEND_URL: z.string().optional(),

  // Web Push (app do celular) — chaves VAPID geradas com
  // `npx web-push generate-vapid-keys`. Sem elas, o push fica desligado: as
  // rotas de inscrição respondem sem chave pública e o worker não sobe.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:contato@sylocrm.com.br'),

  // Envio da ficha de adesão pelo CRM (Resend). Sem a chave, o recurso fica
  // desligado e o front abre o e-mail do usuário. MAIL_FROM_ADDRESS precisa
  // ser de um domínio verificado no Resend.
  RESEND_API_KEY: unsetIfEmpty(z.string().optional()),
  MAIL_FROM_ADDRESS: unsetIfEmpty(z.string().email().optional()).transform(
    (value) => value ?? 'fichas@sylocrm.com.br',
  ),

  // LGPD — CPF do cliente criptografado no banco (AES-256-GCM) + HMAC pra
  // achar duplicado. Cada uma: `openssl rand -base64 32`. Nunca trocar sem
  // migrar os CPFs (os antigos deixam de abrir). Sem elas, o CPF fica em
  // texto puro como antes (só aceitável em dev local).
  CPF_ENCRYPTION_KEY: unsetIfEmpty(z.string().optional()),
  CPF_HASH_KEY: unsetIfEmpty(z.string().optional()),

  // Observability — optional, activates Sentry when present
  SENTRY_DSN: z.string().url().optional(),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('[startup] Invalid environment variables:')
  console.error(JSON.stringify(result.error.flatten().fieldErrors, null, 2))
  process.exit(1)
}

export const env = result.data
export type Env = typeof env
