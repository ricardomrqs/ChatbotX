#!/usr/bin/env bash
# Prepara e liga o WhatsApp do escritório. Pode ser rodado de novo: as senhas já criadas são mantidas.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

for p in docker openssl; do
  command -v "$p" >/dev/null || { echo "Falta instalar: $p"; exit 1; }
done
docker compose version >/dev/null || { echo "Falta instalar: docker compose"; exit 1; }

codifica() { # deixa a senha do e-mail segura dentro de um endereço
  local LC_ALL=C s=$1 i c
  for ((i = 0; i < ${#s}; i++)); do
    c=${s:i:1}
    case $c in [a-zA-Z0-9.~_-]) printf %s "$c" ;; *) printf '%%%02X' "'$c" ;; esac
  done
}

if [ ! -f .env ] || [ ! -f app.env ]; then
  if [ -f .env ] || [ -f app.env ]; then
    echo "Só existe um dos arquivos .env e app.env. Recupere o outro do backup antes de continuar."; exit 1
  fi
  read -rp "Endereço do sistema (ex.: atendimento.bessaadvocacia.com.br): " DOMINIO
  read -rp "E-mail do administrador: " ADMIN
  read -rp "Servidor de e-mail [smtp.gmail.com]: " SMTP_HOST
  read -rp "Usuário do e-mail que envia os avisos: " SMTP_USER
  read -rsp "Senha de app desse e-mail: " SMTP_PASS; echo
  [[ $DOMINIO =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || { echo "Escreva só o endereço, sem https://"; exit 1; }
  [[ $ADMIN == *@*.* && $SMTP_USER == *@*.* && -n $SMTP_PASS ]] || { echo "Confira os e-mails e a senha."; exit 1; }
  SENHA_BANCO=$(openssl rand -hex 24)
  SENHA_ARQUIVOS=$(openssl rand -hex 24)
  TOKEN_EXECUTOR=$(openssl rand -hex 32)

  cat > app.env.novo <<EOF
BETTER_AUTH_SECRET=$(openssl rand -base64 32)
BETTER_AUTH_URL=https://$DOMINIO
ENCRYPTION_KEY=$(openssl rand -hex 32)
REALTIME_BROADCAST_SECRET=$(openssl rand -hex 32)
JAVASCRIPT_EXECUTOR_URL=http://javascript-executor:3210
JAVASCRIPT_EXECUTOR_TOKEN=$TOKEN_EXECUTOR
DATABASE_URL=postgresql://chatbotx:$SENHA_BANCO@postgres:5432/chatbotx?schema=public
REDIS_URL=redis://redis:6379
NEXT_PUBLIC_BUILDER_URL=https://$DOMINIO
NEXT_PUBLIC_EDITION=community
FORCE_PUBLIC_HTTPS=true
PLATFORM_ADMIN_EMAIL=$ADMIN
AUTH_DISABLE_SIGNUP=false
S3_ENDPOINT=https://arquivos.$DOMINIO
S3_ACCESS_KEY_ID=chatbotx
S3_SECRET_ACCESS_KEY=$SENHA_ARQUIVOS
S3_BUCKET=chatbotx
S3_REGION=us-west-2
NEXT_PUBLIC_INTERNAL_STORAGE_URL=https://$DOMINIO/storage/
SCHEDULER_BUCKET_RANGE=0-255
REALTIME_HOST=0.0.0.0
BOT_PAUSE_DAYS_AFTER_APP_REPLY=7
BOT_PAUSE_IGNORED_APP_REPLIES=Olá! Este é um aviso automático da Bessa Advocacia. Recebemos sua mensagem. Nosso atendimento é de segunda a sexta, das 9h às 11h e das 13h às 17h, e vamos responder no próximo horário.
AI_HISTORY_LOOKBACK_HOURS=12
SMTP_SERVER=smtps://$(codifica "$SMTP_USER"):$(codifica "$SMTP_PASS")@${SMTP_HOST:-smtp.gmail.com}:465
SMTP_FROM=$SMTP_USER
EOF
  cat > .env <<EOF
DOMINIO=$DOMINIO
IMAGENS=ghcr.io/chatbotxio
VERSAO=2.4.0
SENHA_BANCO=$SENHA_BANCO
SENHA_ARQUIVOS=$SENHA_ARQUIVOS
TOKEN_EXECUTOR=$TOKEN_EXECUTOR
EOF
  mv app.env.novo app.env
fi

mkdir -p extra
[ "${SO_CONFIGURAR:-}" = 1 ] && { echo "Configuração criada."; exit 0; }
docker compose pull
docker compose up -d --wait --wait-timeout 600 postgres redis filesystem caddy
docker compose run --rm filesystem-init
docker compose up -d --wait --wait-timeout 900 builder worker realtime javascript-executor
. ./.env
echo "Pronto: https://$DOMINIO"
