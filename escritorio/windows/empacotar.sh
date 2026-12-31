#!/usr/bin/env bash
# Monta o pacote do robô para Windows. Rodar no Linux (x64), com Node 24 e `pnpm install` feito:
#   ./empacotar.sh PASTA_NOVA
# SEM_COMPILAR=1 aproveita a compilação que já existe.
set -euo pipefail
SAIDA=$(realpath -m "${1:?Diga uma pasta nova para a saída}")
cd "$(dirname "$0")/../.."
RAIZ=$PWD
W="$RAIZ/escritorio/windows"
mkdir "$SAIDA" # falha se já existir: nada é apagado aqui
APP="$SAIDA/app"
P="$SAIDA/Robô do WhatsApp"
export SKIP_ENV_CHECK=true
# Só para compilar; os valores de verdade são criados no computador do escritório.
export BETTER_AUTH_SECRET=docker-build-time-placeholder-not-used-at-runtime-0
export BETTER_AUTH_URL=http://localhost:3123

if [ "${SEM_COMPILAR:-}" != 1 ]; then
  pnpm turbo run build --filter=worker --filter=builder --concurrency=1
fi

mkdir -p "$APP/apps/worker" "$APP/apps/realtime/node_modules" "$APP/migrate-runner/scripts" "$APP/escritorio" "$P/programa"
cp -a apps/builder/.next/standalone/. "$APP/"
cp -a apps/builder/.next/static "$APP/apps/builder/.next/static"
cp -a apps/builder/public "$APP/apps/builder/public"

cp -a apps/worker/dist "$APP/apps/worker/dist"
npm install --prefix "$APP/apps/worker" --omit=dev --no-audit --no-fund --silent sharp@0.35.5 undici@7.30.1

BANNER="import{createRequire as __cr}from'node:module';import{fileURLToPath as __fu}from'node:url';const require=__cr(import.meta.url),__filename=__fu(import.meta.url),__dirname=__fu(new URL('.',import.meta.url));"
junta() { # entrada, saída e os módulos que ficam de fora
  local entrada=$1 destino=$2
  shift 2
  NODE_PATH="$RAIZ/apps/builder/node_modules" pnpm --filter @chatbotx.io/database exec esbuild "$entrada" \
    --bundle --platform=node --target=node24 --format=esm --outfile="$destino" \
    --log-level=error \
    --banner:js="$BANNER" "${@/#/--external:}"
}
junta "$RAIZ/apps/realtime/src/main.ts" "$APP/apps/realtime/realtime.mjs" uWebSockets.js
# Nesta pasta, ele encontra os módulos nativos (sharp e canvas) que já vêm com o site.
junta "$W/imagem/preparar.ts" "$APP/node_modules/.pnpm/preparar.mjs" sharp @napi-rs/canvas pg-native
junta "$W/imagem/ligar.ts" "$APP/node_modules/.pnpm/ligar.mjs" sharp @napi-rs/canvas pg-native
cp -rL apps/realtime/node_modules/uWebSockets.js "$APP/apps/realtime/node_modules/"

cp packages/database/scripts/run-migrations.mjs "$APP/migrate-runner/scripts/"
cp -a packages/database/drizzle "$APP/migrate-runner/drizzle"
bash packages/database/scripts/create-runner-package.sh migrate packages/database >"$APP/migrate-runner/package.json"
npm install --prefix "$APP/migrate-runner" --omit=dev --ignore-scripts --no-audit --no-fund --silent
cp escritorio/{montar,videos}.mjs escritorio/escritorio.json "$APP/escritorio/"
cp "$W/imagem/"{iniciar,ponte}.mjs "$APP/"
mkdir "$APP/ouvir"
cp "$W/imagem/ouvir.mjs" "$APP/ouvir/"
npm install --prefix "$APP/ouvir" --omit=dev --ignore-scripts --no-audit --no-fund --silent sherpa-onnx-node@2.0.4

# Ficam de fora: senhas de desenvolvimento, mapas, e os binários de outros sistemas.
tar -C "$APP" --sort=name --owner=0 --group=0 \
  --exclude='.env*' --exclude='*.map' --exclude='snapshot.json' \
  --exclude='uws_win32*' --exclude='uws_darwin*' --exclude='uws_linux_arm*' \
  -czf "$SAIDA/app.tar.gz" .
sha256sum "$SAIDA/app.tar.gz" | cut -d' ' -f1 >"$P/programa/app.sha256"
split -b 20M -d -a 2 "$SAIDA/app.tar.gz" "$P/programa/app.tar.gz."
cp "$W"/imagem/{Dockerfile,docker-compose.yml,Caddyfile,copiar.sh} "$P/programa/"
mkdir "$P/programa/escritorio"
cp escritorio/{montar.mjs,videos.mjs,escritorio.json} "$P/programa/escritorio/"
cp -r "$W/instalador/." "$P/"
du -sh "$APP" "$P"
