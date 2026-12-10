#!/usr/bin/env bash
# Roda NO VPS: aponta a API de dev (api-dev.sylocrm.com.br) pro Supabase de
# DEV e tira a chave da Resend do dev (sem e-mail de verdade saindo do dev).
# As chaves são digitadas escondidas; o api.env antigo fica num backup.
#
#   bash /root/sylo-dev-db.sh

set -euo pipefail
DIR=/opt/sylocrm-dev
ENV_FILE=$DIR/api.env
PROD_ENV=/opt/sylocrm/api.env
cd "$DIR"

ask_secret() {
  local value=""
  while [ -z "$value" ]; do read -rsp "  $1: " value; echo >&2; done
  printf '%s' "$value"
}

echo "Chaves do Supabase de DEV (nada aparece na tela):"
NEW_DATABASE_URL=$(ask_secret "DATABASE_URL (pooler, porta 6543)")
NEW_SUPABASE_URL=$(ask_secret "SUPABASE_URL (https://<ref>.supabase.co)")
NEW_SERVICE_KEY=$(ask_secret "service_role key")

case "$NEW_DATABASE_URL" in postgres*://*:6543/*) ;; *) echo "✗ DATABASE_URL precisa ser a do pooler (porta 6543)" >&2; exit 1 ;; esac
case "$NEW_SUPABASE_URL" in https://*.supabase.co*) ;; *) echo "✗ SUPABASE_URL inválida" >&2; exit 1 ;; esac
PROD_URL=$(grep -E '^SUPABASE_URL=' "$PROD_ENV" | cut -d= -f2-)
if [ "$NEW_SUPABASE_URL" = "$PROD_URL" ]; then
  echo "✗ Esse é o Supabase de PRODUÇÃO. Use o de dev." >&2
  exit 1
fi

BACKUP="$ENV_FILE.bak-$(date +%Y%m%d-%H%M%S)"
cp "$ENV_FILE" "$BACKUP"
chmod 600 "$BACKUP"

# Troca as linhas sem passar os valores por sed (podem ter / & etc.)
NEW_DATABASE_URL="$NEW_DATABASE_URL" NEW_SUPABASE_URL="$NEW_SUPABASE_URL" NEW_SERVICE_KEY="$NEW_SERVICE_KEY" \
awk '
  /^DATABASE_URL=/         { print "DATABASE_URL=" ENVIRON["NEW_DATABASE_URL"]; next }
  /^SUPABASE_URL=/         { print "SUPABASE_URL=" ENVIRON["NEW_SUPABASE_URL"]; next }
  /^SUPABASE_SERVICE_KEY=/ { print "SUPABASE_SERVICE_KEY=" ENVIRON["NEW_SERVICE_KEY"]; next }
  /^RESEND_API_KEY=/       { print "RESEND_API_KEY="; next }
  { print }
' "$BACKUP" > "$ENV_FILE"
chmod 600 "$ENV_FILE"
echo "✓ api.env do dev atualizado (backup em $BACKUP)"

set -a; . "$ENV_FILE"; set +a
docker stack deploy -c deploy/api-dev-stack.yml sylocrm-dev >/dev/null
docker service update --force sylocrm-dev_api >/dev/null
echo "✓ API de dev reiniciada"

for i in $(seq 1 30); do
  if curl -sf https://api-dev.sylocrm.com.br/health >/dev/null; then
    echo "✓ api-dev.sylocrm.com.br respondendo"; exit 0
  fi
  sleep 3
done
echo "✗ api-dev não respondeu em 90s — veja: docker service logs sylocrm-dev_api --tail 50" >&2
echo "  Pra voltar: cp $BACKUP $ENV_FILE e rode este deploy de novo." >&2
exit 1
