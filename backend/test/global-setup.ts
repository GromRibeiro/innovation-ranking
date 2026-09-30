/**
 * Executado uma vez antes da suíte E2E:
 * 1. cria o banco `<nome>_test` se não existir (mesmo servidor Postgres);
 * 2. aplica as migrations (`prisma migrate deploy`);
 * 3. roda o seed determinístico (seed 42, referência 2026-09-28), que limpa
 *    e recria todos os dados — cada execução começa do mesmo estado.
 * Pré-requisito: `docker compose up -d db`.
 */
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { databaseName, e2eDatabaseUrl } from './e2e-database';

async function ensureDatabase(url: string): Promise<void> {
  const name = databaseName(url);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  admin.search = '';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (!rowCount) {
      // Identificador validado em e2eDatabaseUrl (termina em _test); aspas
      // duplas escapadas por segurança.
      await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    }
  } finally {
    await client.end();
  }
}

export default async function globalSetup(): Promise<void> {
  const url = e2eDatabaseUrl();
  await ensureDatabase(url);

  const env = { ...process.env, DATABASE_URL: url };
  const cwd = resolve(__dirname, '..');
  execSync('npx prisma migrate deploy', { cwd, env, stdio: 'pipe' });
  execSync('npx prisma db seed', { cwd, env, stdio: 'pipe' });

  process.env['DATABASE_URL'] = url;
}
