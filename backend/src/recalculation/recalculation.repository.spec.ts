import type { TransactionContext } from '../prisma/transaction';
import { RecalculationRepository } from './recalculation.repository';

function sqlOf(mock: jest.Mock, call = 0): string {
  const [strings] = mock.mock.calls[call] as [TemplateStringsArray];
  return strings.join('?').replace(/\s+/g, ' ');
}

describe('RecalculationRepository', () => {
  const repository = new RecalculationRepository();
  let tx: { $queryRaw: jest.Mock; $executeRaw: jest.Mock };

  beforeEach(() => {
    tx = { $queryRaw: jest.fn(), $executeRaw: jest.fn() };
  });

  const asTx = () => tx as unknown as TransactionContext;

  it('deve bloquear o agregado em modo EXCLUSIVE quando inicia o recálculo', async () => {
    await repository.lockAggregate(asTx());

    expect(sqlOf(tx.$executeRaw)).toBe(
      'LOCK TABLE "user_monthly_scores" IN EXCLUSIVE MODE',
    );
  });

  it('deve contar eventos e somar pontos do ledger quando lê as estatísticas', async () => {
    tx.$queryRaw.mockResolvedValue([{ events: 300, points: 12415 }]);

    await expect(repository.ledgerStats(asTx())).resolves.toEqual({
      events: 300,
      points: 12415,
    });
    expect(sqlOf(tx.$queryRaw)).toContain('FROM "score_events"');
  });

  it('deve agrupar o ledger por usuário e mês em UTC quando soma por mês', async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await repository.sumLedgerByMonth(asTx());

    const sql = sqlOf(tx.$queryRaw);
    expect(sql).toContain(`"occurred_at" AT TIME ZONE 'UTC'`);
    expect(sql).toContain('GROUP BY 1, 2, 3');
  });

  it('deve ler o agregado atual quando compara', async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await repository.findAggregate(asTx());

    expect(sqlOf(tx.$queryRaw)).toContain('FROM "user_monthly_scores"');
  });

  it('deve apagar o agregado e reinseri-lo a partir do ledger sem tocar em score_events quando reconstrói', async () => {
    // Arrange
    const recordedAt = new Date('2026-09-29T12:00:00.000Z');
    tx.$executeRaw.mockResolvedValueOnce(133).mockResolvedValueOnce(133);

    // Act
    const inserted = await repository.rebuildAggregate(asTx(), recordedAt);

    // Assert
    expect(inserted).toBe(133);
    expect(sqlOf(tx.$executeRaw, 0)).toBe('DELETE FROM "user_monthly_scores"');
    const insert = sqlOf(tx.$executeRaw, 1);
    expect(insert).toContain('INSERT INTO "user_monthly_scores"');
    expect(insert).toContain('FROM "score_events"');
    expect(insert).not.toMatch(/UPDATE "score_events"|DELETE FROM "score_events"/);
    expect(tx.$executeRaw.mock.calls[1]).toContain(recordedAt);
  });
});
