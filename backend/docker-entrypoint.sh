#!/bin/sh
set -e

echo "Aplicando migrations..."
npx prisma migrate deploy

if [ "$SEED" = "true" ]; then
  echo "Rodando seed..."
  npx prisma db seed
fi

exec node dist/main.js