#!/usr/bin/env bash
# Aponta o ambiente local (Mac) pro banco de DEV — as chaves são digitadas
# aqui, escondidas, e nunca passam pelo chat nem pelo git.
#
#   apps/api/.env             → DEV  (SYLO_ENV=development)
#   apps/api/.env.prod.local  → PROD (cópia do .env atual + SYLO_ENV=production)
#   apps/web/.env.local       → DEV  (Supabase do dev; VITE_API_URL mantido)
#   apps/web/.env.prod.local  → cópia do .env.local atual (prod)
#
# Opcional: também grava as variáveis do web no Vercel (Preview, branch dev).
# Rode da raiz do repositório:  bash scripts/dev-env/setup-local-dev.sh

set -euo pipefail
cd "$(dirname "$0")/../.."

API_ENV=apps/api/.env
API_PROD=apps/api/.env.prod.local
WEB_ENV=apps/web/.env.local
WEB_PROD=apps/web/.env.prod.local

get_var() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- || true; }

# 1. Guarda a configuração de produção (só na primeira vez)
if [ ! -f "$API_PROD" ]; then
  if grep -q '^SYLO_ENV=development' "$API_ENV" 2>/dev/null; then
    echo "✗ $API_ENV já é de DEV e não há $API_PROD — não tenho de onde copiar a produção." >&2
    exit 1
  fi
  { grep -v '^SYLO_ENV=' "$API_ENV"; echo "SYLO_ENV=production"; } > "$API_PROD"
  chmod 600 "$API_PROD"
  echo "✓ Produção guardada em $API_PROD"
fi
if [ ! -f "$WEB_PROD" ] && [ -f "$WEB_ENV" ]; then
  cp "$WEB_ENV" "$WEB_PROD"
  echo "✓ Web de produção guardado em $WEB_PROD"
fi

# 2. Chaves do projeto Supabase de DEV (Settings → Database / API)
echo
echo "Cole os valores do projeto Supabase de DEV (nada aparece na tela):"
# Pergunta de novo se vier vazio (Enter sobrando no terminal).
ask_secret() {
  local value=""
  while [ -z "$value" ]; do read -rsp "  $1: " value; echo >&2; done
  printf '%s' "$value"
}
DEV_DATABASE_URL=$(ask_secret "DATABASE_URL (pooler, Transaction, porta 6543)")
DEV_SUPABASE_URL=$(ask_secret "SUPABASE_URL (https://<ref>.supabase.co)")
DEV_SERVICE_KEY=$(ask_secret "service_role key (secret)")
DEV_ANON_KEY=$(ask_secret "anon key (public)")

case "$DEV_DATABASE_URL" in postgres*://*) ;; *) echo "✗ DATABASE_URL inválida" >&2; exit 1 ;; esac
case "$DEV_SUPABASE_URL" in https://*.supabase.co*) ;; *) echo "✗ SUPABASE_URL inválida" >&2; exit 1 ;; esac
PROD_SUPABASE_URL=$(get_var "$API_PROD" SUPABASE_URL)
if [ "$DEV_SUPABASE_URL" = "$PROD_SUPABASE_URL" ]; then
  echo "✗ Esse é o Supabase de PRODUÇÃO. Use o projeto de dev." >&2
  exit 1
fi

# 3. API local → dev (mantém porta, host e CORS)
{
  echo "NODE_ENV=development"
  echo "PORT=$(get_var "$API_PROD" PORT)"
  echo "HOST=$(get_var "$API_PROD" HOST)"
  echo "CORS_ORIGIN=$(get_var "$API_PROD" CORS_ORIGIN)"
  echo "SYLO_ENV=development"
  echo "DATABASE_URL=$DEV_DATABASE_URL"
  echo "SUPABASE_URL=$DEV_SUPABASE_URL"
  echo "SUPABASE_SERVICE_KEY=$DEV_SERVICE_KEY"
} > "$API_ENV"
chmod 600 "$API_ENV"
echo "✓ $API_ENV agora aponta pro DEV"

# 4. Web local → dev
WEB_API_URL=$(get_var "$WEB_PROD" VITE_API_URL)
{
  echo "VITE_API_URL=$WEB_API_URL"
  echo "VITE_SUPABASE_URL=$DEV_SUPABASE_URL"
  echo "VITE_SUPABASE_ANON_KEY=$DEV_ANON_KEY"
} > "$WEB_ENV"
echo "✓ $WEB_ENV agora aponta pro DEV"

# 5. Vercel (Preview da branch dev) — opcional
echo
read -rp "Gravar VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no Vercel (Preview, branch dev)? [s/N] " VERCEL
if [ "${VERCEL:-n}" = "s" ] || [ "${VERCEL:-n}" = "S" ]; then
  for NAME in VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY; do
    npx --yes vercel env rm "$NAME" preview dev --yes >/dev/null 2>&1 || true
  done
  printf '%s' "$DEV_SUPABASE_URL" | npx --yes vercel env add VITE_SUPABASE_URL preview dev
  printf '%s' "$DEV_ANON_KEY" | npx --yes vercel env add VITE_SUPABASE_ANON_KEY preview dev
  echo "✓ Vercel Preview (dev) atualizado — vale num próximo deploy da branch dev"
fi

echo
echo "Pronto. Próximo passo: pnpm db:bootstrap-dev && pnpm db:seed-dev"
