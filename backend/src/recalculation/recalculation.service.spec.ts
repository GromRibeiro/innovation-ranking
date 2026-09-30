import { Logger } from '@nestjs/common';
import type { Clock } from '../common/clock/clock';
import type {
  TransactionContext,
  TransactionRunner,
} from '../prisma/transaction';
import type { RecalculationRepository } from './recalculation.repository';
import {
  RECALCULATION_TIMEOUT_MS,
  RecalculationService,
} from './recalculation.service';

const STARTED = new Date('2026-09-29T12:00:00.000Z');
const FINISHED = new Date('2026-09-29T12:00:02.000Z');
const TX = { __tx: true } as unknown as TransactionContext;

describe('RecalculationService', () => {
  let repository: jest.Mocked<
    Pick<
      RecalculationRepository,
      | 'lockAggregate'
      | 'ledgerStats'
      | 'sumLedgerByMonth'
      | 'findAggregate'
      | 'rebuildAggregate'
    >
  >;
  let runner: { run: jest.Mock };
  let service: RecalculationService;

  beforeEach(() => {
    repository = {
      lockAggregate: jest.fn().mockResolvedValue(undefined),
      ledgerStats: jest.fn().mockResolvedValue({ events: 5, points: 250 }),
      sumLedgerByMonth: jest.fn().mockResolvedValue([
        { userId: 1, year: 2026, month: 8, points: 230 },
        { userId: 2, year: 2026, month: 9, points: 20 },
      ]),
      findAggregate: jest.fn().mockResolvedValue([
        { userId: 1, year: 2026, month: 8, points: 240 },
        { userId: 3, year: 2026, month: 9, points: 5 },
      ]),
      rebuildAggregate: jest.fn().mockResolvedValue(2),
    };
    runner = {
      run: jest.fn((work: (tx: TransactionContext) => Promise<unknown>) =>
        work(TX),
      ),
    };
    const now = jest
      .fn<Date, []>()
      .mockReturnValueOnce(STARTED)
      .mockReturnValue(FINISHED);
    const clock: Clock = { now };
    service = new RecalculationService(
      runner as unknown as TransactionRunner,
      repository as unknown as RecalculationRepository,
      clock,
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('deve bloquear o agregado, reconstruir a partir do ledger e resumir antes/depois quando aplica', async () => {
    // Act
    const summary = await service.recalculate({ dryRun: false });

    // Assert
    expect(repository.lockAggregate).toHaveBeenCalledWith(TX);
    expect(repository.rebuildAggregate).toHaveBeenCalledWith(TX, STARTED);
    expect(summary).toEqual({
      dryRun: false,
      startedAt: STARTED.toISOString(),
      finishedAt: FINISHED.toISOString(),
      ledger: { events: 5, points: 250 },
      aggregateBefore: { rows: 2, points: 245 },
      aggregateAfter: { rows: 2, points: 250 },
      divergences: {
        count: 3,
        items: [
          { userId: 1, year: 2026, month: 8, ledgerPoints: 230, aggregatePoints: 240 },
          { userId: 2, year: 2026, month: 9, ledgerPoints: 20, aggregatePoints: null },
          { userId: 3, year: 2026, month: 9, ledgerPoints: null, aggregatePoints: 5 },
        ],
      },
    });
  });

  it('deve travar o agregado antes de ler o ledger quando inicia', async () => {
    await service.recalculate({ dryRun: false });

    expect(repository.lockAggregate.mock.invocationCallOrder[0]).toBeLessThan(
      repository.sumLedgerByMonth.mock.invocationCallOrder[0],
    );
  });

  it('não deve gravar nada quando é dry run', async () => {
    const summary = await service.recalculate({ dryRun: true });

    expect(repository.rebuildAggregate).not.toHaveBeenCalled();
    expect(summary.dryRun).toBe(true);
    expect(summary.aggregateAfter).toEqual({ rows: 2, points: 250 });
    expect(summary.divergences.count).toBe(3);
  });

  it('deve rodar numa única transação com timeout estendido', async () => {
    await service.recalculate({ dryRun: false });

    expect(runner.run).toHaveBeenCalledTimes(1);
    expect(runner.run).toHaveBeenCalledWith(expect.any(Function), {
      timeoutMs: RECALCULATION_TIMEOUT_MS,
    });
  });

  it('deve informar zero divergências quando o agregado já está correto', async () => {
    repository.findAggregate.mockResolvedValue(
      await repository.sumLedgerByMonth(TX),
    );

    const summary = await service.recalculate({ dryRun: true });

    expect(summary.divergences).toEqual({ count: 0, items: [] });
  });

  it('deve propagar a falha (rollback) quando a reconstrução falha', async () => {
    repository.rebuildAggregate.mockRejectedValue(new Error('lock timeout'));

    await expect(service.recalculate({ dryRun: false })).rejects.toThrow(
      'lock timeout',
    );
  });
});
