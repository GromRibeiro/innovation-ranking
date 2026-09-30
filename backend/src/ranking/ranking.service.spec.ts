import type { Clock } from '../common/clock/clock';
import { InvalidRequestError } from '../common/errors/domain-errors';
import type { RankingRepository } from './ranking.repository';
import { RankingService } from './ranking.service';
import type { StandingRow } from './ranking.types';

const NOW = new Date('2026-09-29T12:00:00.000Z');

function row(userId: number, points: number, name: string): StandingRow {
  return { userId, name, department: 'Produto', points };
}

describe('RankingService', () => {
  let repository: jest.Mocked<
    Pick<
      RankingRepository,
      'findStandings' | 'findReachedTotalAt' | 'findAvailablePeriods'
    >
  >;
  let service: RankingService;

  beforeEach(() => {
    repository = {
      findStandings: jest.fn(),
      findReachedTotalAt: jest.fn().mockResolvedValue(new Map()),
      findAvailablePeriods: jest.fn(),
    };
    const clock: Clock = { now: () => NOW };
    service = new RankingService(
      repository as unknown as RankingRepository,
      clock,
    );
  });

  describe('getRanking', () => {
    it('deve devolver o ranking do mês atual com metadados quando não há filtros', async () => {
      // Arrange
      repository.findStandings.mockResolvedValue({
        rows: [row(5, 600, 'Rafael'), row(1, 560, 'Helena')],
        totalParticipants: 14,
      });

      // Act
      const result = await service.getRanking({});

      // Assert
      expect(result).toEqual({
        period: 'month',
        year: 2026,
        month: 9,
        range: {
          start: '2026-09-01T00:00:00.000Z',
          end: '2026-10-01T00:00:00.000Z',
        },
        generatedAt: NOW.toISOString(),
        limit: 50,
        totalParticipants: 14,
        items: [
          { rank: 1, userId: 5, name: 'Rafael', department: 'Produto', points: 600 },
          { rank: 2, userId: 1, name: 'Helena', department: 'Produto', points: 560 },
        ],
      });
      expect(repository.findStandings).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'month', year: 2026, month: 9 }),
        50,
      );
    });

    it('não deve consultar o ledger quando não há empate', async () => {
      repository.findStandings.mockResolvedValue({
        rows: [row(1, 30, 'A'), row(2, 20, 'B')],
        totalParticipants: 2,
      });

      await service.getRanking({});

      expect(repository.findReachedTotalAt).not.toHaveBeenCalled();
    });

    it('deve consultar o ledger só dos empatados e ordenar por quem alcançou o total primeiro quando há empate', async () => {
      // Arrange
      repository.findStandings.mockResolvedValue({
        rows: [row(5, 230, 'Rafael'), row(6, 230, 'Bruno'), row(9, 100, 'Zeca')],
        totalParticipants: 3,
      });
      repository.findReachedTotalAt.mockResolvedValue(
        new Map([
          [5, new Date('2026-08-30T13:44:00.000Z')],
          [6, new Date('2026-08-22T11:15:00.000Z')],
        ]),
      );

      // Act
      const result = await service.getRanking({
        period: 'month',
        year: 2026,
        month: 8,
      });

      // Assert
      expect(repository.findReachedTotalAt).toHaveBeenCalledWith(
        [5, 6],
        new Date('2026-08-01T00:00:00.000Z'),
        new Date('2026-09-01T00:00:00.000Z'),
      );
      expect(result.items.map((i) => [i.rank, i.userId])).toEqual([
        [1, 6],
        [2, 5],
        [3, 9],
      ]);
    });

    it('deve aplicar o limit depois do desempate quando o corte cai num empate', async () => {
      // Arrange: repositório devolve os 2 empatados no corte de limit=1
      repository.findStandings.mockResolvedValue({
        rows: [row(5, 230, 'Rafael'), row(6, 230, 'Bruno')],
        totalParticipants: 10,
      });
      repository.findReachedTotalAt.mockResolvedValue(
        new Map([
          [5, new Date('2026-08-30T00:00:00.000Z')],
          [6, new Date('2026-08-22T00:00:00.000Z')],
        ]),
      );

      // Act
      const result = await service.getRanking({ limit: 1 });

      // Assert
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toMatchObject({ rank: 1, userId: 6 });
      expect(result.totalParticipants).toBe(10);
    });

    it('deve somar o ano inteiro quando period=year', async () => {
      repository.findStandings.mockResolvedValue({ rows: [], totalParticipants: 0 });

      const result = await service.getRanking({ period: 'year', year: 2025 });

      expect(repository.findStandings).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'year', year: 2025, month: null }),
        50,
      );
      expect(result).toMatchObject({ period: 'year', year: 2025, month: null });
    });

    it('deve devolver lista vazia quando o período não tem dados', async () => {
      repository.findStandings.mockResolvedValue({ rows: [], totalParticipants: 0 });

      const result = await service.getRanking({
        period: 'month',
        year: 2025,
        month: 12,
      });

      expect(result.items).toEqual([]);
      expect(result.totalParticipants).toBe(0);
    });

    it('deve lançar erro sem consultar o banco quando o filtro de período é ambíguo', async () => {
      await expect(
        service.getRanking({ period: 'month', year: 2026 }),
      ).rejects.toBeInstanceOf(InvalidRequestError);
      expect(repository.findStandings).not.toHaveBeenCalled();
    });
  });

  describe('getAvailablePeriods', () => {
    it('deve agrupar os períodos do agregado por ano quando há dados', async () => {
      repository.findAvailablePeriods.mockResolvedValue([
        { year: 2026, month: 9 },
        { year: 2025, month: 11 },
      ]);

      const result = await service.getAvailablePeriods();

      expect(result).toEqual({
        current: { year: 2026, month: 9 },
        years: [
          { year: 2026, months: [9] },
          { year: 2025, months: [11] },
        ],
      });
    });
  });
});
