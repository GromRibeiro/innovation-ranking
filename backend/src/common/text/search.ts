import { Prisma } from '../../generated/prisma/client';

/**
 * Utilitários de busca textual case/acento-insensitive e ordenação pt-BR.
 *
 * O banco não tem a extensão `unaccent` (mudança de schema fora do escopo), então
 * o texto do banco é normalizado com `translate(lower(col), ACCENTED, PLAIN)` e o
 * termo buscado com `normalizeSearchTerm` (mesma normalização, em TypeScript).
 */
export const ACCENTED_CHARS = 'áàâãäåéèêëíìîïóòôõöúùûüçñý';
export const PLAIN_CHARS = 'aaaaaaeeeeiiiiooooouuuucny';

/**
 * Collation ICU pt-BR (disponível no postgres:16 oficial, inclusive alpine):
 * ordena "Débora" antes de "Diego", o que a collation libc do alpine não faz.
 */
export const PT_BR_COLLATION = Prisma.raw('"pt-BR-x-icu"');

/** Minúsculas, sem acentos (NFD sem marcas combinantes), espaços colapsados. */
export function normalizeSearchTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Escapa curingas do LIKE (`\`, `%`, `_`) com a barra invertida padrão do Postgres. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Padrão `%termo%` normalizado e escapado; null quando o termo fica vazio. */
export function containsPattern(search: string | undefined): string | null {
  const term = normalizeSearchTerm(search ?? '');
  return term === '' ? null : `%${escapeLikePattern(term)}%`;
}

/** Expressão SQL `translate(lower(<column>), ...)` para comparar com o padrão. */
export function unaccentedLower(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`translate(lower(${column}), ${ACCENTED_CHARS}, ${PLAIN_CHARS})`;
}
