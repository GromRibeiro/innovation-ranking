import { Injectable } from '@nestjs/common';
import type { TransactionContext } from '../prisma/transaction';
import type { MonthlyAggregateRow } from './recalculation.types';

interface LedgerStatsRow {
  events: number;
  points: number;
}

/**
 * Reconstrução de user_monthly_scores a partir do ledger. UPDATE/DELETE no
 * agregado é permitido (só score_events é imutável). Todas as operações rodam
 * dentro da transação recebida.
 */
@Injectable()
export class RecalculationRepository {
  /**
   * Bloqueia escritas no agregado até o fim da transação (EXCLUSIVE permite
   * leituras). Toda gravação de evento faz upsert no agregado na mesma
   * transação, então novos eventos esperam a reconstrução terminar e são
   * somados sobre o agregado já reconstruído.
   */
  async lockAggregate(tx: TransactionContext): Promise<void> {
    await tx.$executeRaw`LOCK TABLE "user_monthly_scores" IN EXCLUSIVE MODE`;
  }

  async ledgerStats(tx: TransactionContext): Promise<LedgerStatsRow> {
    const [row] = await tx.$queryRaw<LedgerStatsRow[]>`
      SELECT COUNT(*)::int AS events, COALESCE(SUM("points"), 0)::int AS points
      FROM "score_events"`;
    return row;
  }

  /** Soma do ledger por (usuário, ano, mês) em UTC. */
  sumLedgerByMonth(tx: TransactionContext): Promise<MonthlyAggregateRow[]> {
    return tx.$queryRaw<MonthlyAggregateRow[]>`
      SELECT "user_id" AS "userId",
             EXTRACT(YEAR  FROM "occurred_at" AT TIME ZONE 'UTC')::int AS "year",
             EXTRACT(MONTH FROM "occurred_at" AT TIME ZONE 'UTC')::int AS "month",
             SUM("points")::int AS "points"
      FROM "score_events"
      GROUP BY 1, 2, 3
      ORDER BY 1, 2, 3`;
  }

  findAggregate(tx: TransactionContext): Promise<MonthlyAggregateRow[]> {
    return tx.$queryRaw<MonthlyAggregateRow[]>`
      SELECT "user_id" AS "userId", "year", "month", "total_points" AS "points"
      FROM "user_monthly_scores"
      ORDER BY 1, 2, 3`;
  }

  /** Apaga o agregado e o recria a partir do ledger. Devolve as linhas inseridas. */
  async rebuildAggregate(
    tx: TransactionContext,
    recordedAt: Date,
  ): Promise<number> {
    await tx.$executeRaw`DELETE FROM "user_monthly_scores"`;
    return tx.$executeRaw`
      INSERT INTO "user_monthly_scores" ("user_id", "year", "month", "total_points", "updated_at")
      SELECT "user_id",
             EXTRACT(YEAR  FROM "occurred_at" AT TIME ZONE 'UTC')::int,
             EXTRACT(MONTH FROM "occurred_at" AT TIME ZONE 'UTC')::int,
             SUM("points")::int,
             ${recordedAt}
      FROM "score_events"
      GROUP BY 1, 2, 3`;
  }
}
