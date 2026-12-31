#!/usr/bin/env bash
# Impede que estranhos criem conta. Rode depois de criar a sua. Convites para a equipe continuam valendo.
set -euo pipefail
cd "$(dirname "$0")"
sed -i 's/^AUTH_DISABLE_SIGNUP=.*/AUTH_DISABLE_SIGNUP=true/' app.env
docker compose up -d builder
echo "Cadastro fechado."
