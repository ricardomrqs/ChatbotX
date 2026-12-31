#!/bin/sh
# Uma cópia por dia em que o computador fica ligado: banco e arquivos.
# Uma para cada dia da semana (1 = segunda); a da semana seguinte fica no lugar da anterior.
umask 077
# "antes": uma cópia do banco, feita pelo instalador antes de trocar a versão.
if [ "$1" = antes ]; then
  mkdir -p /copias/antes-da-troca
  pg_dump -h banco -U chatbotx -d chatbotx -Fc -f /copias/antes-da-troca/banco.novo 2>/tmp/avisos &&
    mv /copias/antes-da-troca/banco.novo /copias/antes-da-troca/banco.dump &&
    date +%Y-%m-%d >/copias/antes-da-troca/data.txt &&
    exit 0
  cat /tmp/avisos >&2
  exit 1
fi
while :; do
  HOJE=$(date +%Y-%m-%d)
  DIA=/copias/$(date +%u)
  if [ "$(cat "$DIA/data.txt" 2>/dev/null)" != "$HOJE" ]; then
    mkdir -p "$DIA"
    if pg_dump -h banco -U chatbotx -d chatbotx -Fc -f "$DIA/banco.novo" &&
      tar -C /arquivos -czf "$DIA/arquivos.novo" .; then
      mv "$DIA/banco.novo" "$DIA/banco.dump"
      mv "$DIA/arquivos.novo" "$DIA/arquivos.tar.gz"
      echo "$HOJE" >"$DIA/data.txt"
      echo "Cópia feita: $HOJE"
    else
      echo "A cópia falhou; tento de novo em 1 hora"
    fi
  fi
  sleep 3600
done
