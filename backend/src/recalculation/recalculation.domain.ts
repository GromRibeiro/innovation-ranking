import type {
  AggregateDivergence,
  MonthlyAggregateRow,
} from './recalculation.types';

/** Comparação pura ledger x agregado (mesma regra de check-ledger-vs-aggregate.sql). */

function keyOf(row: { userId: number; year: number; month: number }): string {
  return `${row.userId}:${row.year}:${row.month}`;
}

/**
 * Linhas em que a soma do ledger difere do agregado, inclusive linhas que só
 * existem de um dos lados. Ordenadas por usuário, ano e mês.
 */
export function findDivergences(
  ledger: readonly MonthlyAggregateRow[],
  aggregate: readonly MonthlyAggregateRow[],
): AggregateDivergence[] {
  const merged = new Map<string, AggregateDivergence>();
  for (const row of ledger) {
    merged.set(keyOf(row), {
      userId: row.userId,
      year: row.year,
      month: row.month,
      ledgerPoints: row.points,
      aggregatePoints: null,
    });
  }
  for (const row of aggregate) {
    const existing = merged.get(keyOf(row));
    if (existing) {
      existing.aggregatePoints = row.points;
    } else {
      merged.set(keyOf(row), {
        userId: row.userId,
        year: row.year,
        month: row.month,
        ledgerPoints: null,
        aggregatePoints: row.points,
      });
    }
  }
  return [...merged.values()]
    .filter((d) => d.ledgerPoints !== d.aggregatePoints)
    .sort(
      (a, b) => a.userId - b.userId || a.year - b.year || a.month - b.month,
    );
}

export function sumPoints(rows: readonly { points: number }[]): number {
  return rows.reduce((sum, row) => sum + row.points, 0);
}
