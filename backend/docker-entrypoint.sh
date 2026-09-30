#!/bin/sh
set -e

echo "Aplicando migrations..."
npx prisma migrate deploy

if [ "$SEED" = "true" ]; then
  echo "SEED=true: rodando seed (apaga e recria os dados de exemplo)..."
  npx prisma db seed
fi

exec node dist/main.js
