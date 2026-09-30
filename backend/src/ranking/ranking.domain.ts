import { InvalidRequestError } from '../common/errors/domain-errors';
import type {
  AvailablePeriods,
  MonthKey,
  RankingItem,
  RankingPeriod,
  RankingQuery,
  StandingRow,
} from './ranking.types';

/**
 * Regras puras do ranking (sem I/O): resolução do período, ordenação com
 * desempate e numeração das posições.
 */

const nameCollator = new Intl.Collator('pt-BR', { sensitivity: 'base' });

/**
 * Resolve o filtro em um período UTC [start, end).
 * - month: year+month juntos, ou nenhum dos dois (mês atual UTC);
 * - year: year opcional (ano atual UTC); month não é aceito.
 * @throws InvalidRequestError quando a combinação de filtros é ambígua.
 */
export function resolveRankingPeriod(
  query: RankingQuery,
  now: Date,
): RankingPeriod {
  const type = query.period ?? 'month';

  if (type === 'year') {
    if (query.month !== undefined) {
      throw new InvalidRequestError(
        'O filtro month só pode ser usado com period=month.',
        'INVALID_PERIOD_FILTER',
        { period: type },
      );
    }
    const year = query.year ?? now.getUTCFullYear();
    return {
      type,
      year,
      month: null,
      start: new Date(Date.UTC(year, 0, 1)),
      end: new Date(Date.UTC(year + 1, 0, 1)),
    };
  }

  const hasYear = query.year !== undefined;
  const hasMonth = query.month !== undefined;
  if (hasYear !== hasMonth) {
    throw new InvalidRequestError(
      'Para period=month informe year e month juntos (ou nenhum dos dois para o mês atual).',
      'INCOMPLETE_PERIOD_FILTER',
      { period: type },
    );
  }
  const year = query.year ?? now.getUTCFullYear();
  const month = query.month ?? now.getUTCMonth() + 1;
  return {
    type,
    year,
    month,
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

/** Ids de usuários que dividem a mesma pontuação com alguém (precisam de desempate). */
export function findTiedUserIds(rows: readonly StandingRow[]): number[] {
  const countByPoints = new Map<number, number>();
  for (const row of rows) {
    countByPoints.set(row.points, (countByPoints.get(row.points) ?? 0) + 1);
  }
  return rows
    .filter((row) => (countByPoints.get(row.points) ?? 0) > 1)
    .map((row) => row.userId);
}

/**
 * Ordem do ranking:
 * 1. pontos DESC;
 * 2. quem alcançou o total final primeiro (`reachedAt` ASC). Só existe para
 *    usuários empatados; ausência = fim da fila do grupo;
 * 3. nome ASC (collation pt-BR, sem diferenciar acentos/maiúsculas);
 * 4. userId ASC (garante ordem total e estável).
 */
export function orderStandings(
  rows: readonly StandingRow[],
  reachedAt: ReadonlyMap<number, Date>,
): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    const ra = reachedAt.get(a.userId)?.getTime() ?? Number.POSITIVE_INFINITY;
    const rb = reachedAt.get(b.userId)?.getTime() ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra < rb ? -1 : 1;
    const byName = nameCollator.compare(a.name, b.name);
    if (byName !== 0) return byName;
    return a.userId - b.userId;
  });
}

/** Posição sequencial (1..N): depois do desempate não há posições repetidas. */
export function assignRanks(ordered: readonly StandingRow[]): RankingItem[] {
  return ordered.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    name: row.name,
    department: row.department,
    points: row.points,
  }));
}

/** Agrupa (ano, mês) disponíveis por ano, ambos em ordem decrescente. */
export function groupAvailablePeriods(
  periods: readonly MonthKey[],
  now: Date,
): AvailablePeriods {
  const byYear = new Map<number, Set<number>>();
  for (const { year, month } of periods) {
    const months = byYear.get(year) ?? new Set<number>();
    months.add(month);
    byYear.set(year, months);
  }
  return {
    current: { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 },
    years: [...byYear.entries()]
      .sort(([a], [b]) => b - a)
      .map(([year, months]) => ({
        year,
        months: [...months].sort((a, b) => b - a),
      })),
  };
}
