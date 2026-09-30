import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../common/clock/clock';
import { TransactionRunner } from '../prisma/transaction';
import { findDivergences, sumPoints } from './recalculation.domain';
import { RecalculationRepository } from './recalculation.repository';
import type { RecalculationSummary } from './recalculation.types';

/** Tempo máximo da transação de reconstrução (lote maior que o padrão de 5 s). */
export const RECALCULATION_TIMEOUT_MS = 120_000;

@Injectable()
export class RecalculationService {
  private readonly logger = new Logger(RecalculationService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly repository: RecalculationRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * Reconstrói user_monthly_scores a partir do ledger numa única transação
   * (tudo ou nada). Com `dryRun`, só compara e informa as divergências.
   */
  async recalculate(options: {
    dryRun: boolean;
  }): Promise<RecalculationSummary> {
    const startedAt = this.clock.now();

    const summary = await this.transactions.run(
      async (tx) => {
        await this.repository.lockAggregate(tx);
        const ledgerStats = await this.repository.ledgerStats(tx);
        const ledger = await this.repository.sumLedgerByMonth(tx);
        const before = await this.repository.findAggregate(tx);
        const divergences = findDivergences(ledger, before);

        let rowsAfter = ledger.length;
        if (!options.dryRun) {
          rowsAfter = await this.repository.rebuildAggregate(tx, startedAt);
        }
        return {
          dryRun: options.dryRun,
          ledger: ledgerStats,
          aggregateBefore: { rows: before.length, points: sumPoints(before) },
          aggregateAfter: { rows: rowsAfter, points: sumPoints(ledger) },
          divergences: { count: divergences.length, items: divergences },
        };
      },
      { timeoutMs: RECALCULATION_TIMEOUT_MS },
    );

    const result: RecalculationSummary = {
      dryRun: summary.dryRun,
      startedAt: startedAt.toISOString(),
      finishedAt: this.clock.now().toISOString(),
      ledger: summary.ledger,
      aggregateBefore: summary.aggregateBefore,
      aggregateAfter: summary.aggregateAfter,
      divergences: summary.divergences,
    };
    this.logger.log({
      event: 'scores.recalculated',
      dryRun: result.dryRun,
      rowsBefore: result.aggregateBefore.rows,
      rowsAfter: result.aggregateAfter.rows,
      divergences: result.divergences.count,
    });
    return result;
  }
}
