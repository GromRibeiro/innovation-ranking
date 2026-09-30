/**
 * Banco isolado dos testes E2E.
 *
 * URL: E2E_DATABASE_URL, ou a DATABASE_URL do backend/.env com o nome do banco
 * trocado para `<nome>_test` (ex.: innovation_ranking_test, no mesmo
 * container do Postgres de desenvolvimento). Por segurança, a suíte só roda
 * contra bancos cujo nome termina em `_test`: o globalSetup recria os dados
 * com o seed (TRUNCATE), o que apagaria um banco de desenvolvimento.
 */
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(__dirname, '..', '.env'), quiet: true });

export function e2eDatabaseUrl(): string {
  const explicit = process.env['E2E_DATABASE_URL'];
  const base = explicit ?? process.env['DATABASE_URL'];
  if (!base) {
    throw new Error(
      'Defina E2E_DATABASE_URL ou DATABASE_URL (backend/.env) para rodar os testes E2E.',
    );
  }
  const url = new URL(base);
  if (!explicit) {
    url.pathname = `${url.pathname.replace(/_test$/, '')}_test`;
  }
  const name = databaseName(url.toString());
  if (!name.endsWith('_test')) {
    throw new Error(
      `Banco E2E "${name}" recusado: o nome precisa terminar em _test (o seed apaga os dados).`,
    );
  }
  return url.toString();
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}
