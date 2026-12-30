#!/usr/bin/env bash
# Copia banco, documentos e senhas para ./backups (guarda 14 dias).
# As cópias têm dados de clientes: leve-as para outro lugar seguro também.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
D=backups/$(date +%Y-%m-%d_%H%M%S)
mkdir -p "$D.parcial"
docker compose exec -T postgres pg_dump -U chatbotx -d chatbotx -Fc > "$D.parcial/banco.dump"
docker compose exec -T filesystem tar -C /data -czf - . > "$D.parcial/arquivos.tar.gz"
cp .env app.env "$D.parcial/"
mv "$D.parcial" "$D"
find backups -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +14 -exec rm -rf {} +
echo "Cópia feita em $D"
