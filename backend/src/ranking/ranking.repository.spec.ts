import type { PrismaService } from '../prisma/prisma.service';
import { RankingRepository } from './ranking.repository';
import type { RankingPeriod } from './ranking.types';

const MONTH: RankingPeriod = {
  type: 'month',
  year: 2026,
  month: 8,
  start: new Date('2026-08-01T00:00:00.000Z'),
  end: new Date('2026-09-01T00:00:00.000Z'),
};

const YEAR: RankingPeriod = {
  type: 'year',
  year: 2026,
  month: null,
  start: new Date('2026-01-01T00:00:00.000Z'),
  end: new Date('2027-01-01T00:00:00.000Z'),
};

/** SQL final (com fragmentos Prisma.sql aninhados) em uma linha. */
function sqlOf(mock: jest.Mock): string {
  const [strings, ...values] = mock.mock.calls[0] as [
    TemplateStringsArray,
    ...unknown[]
  ];
  const parts = strings.map((s, i) => {
    const value = values[i] as { sql?: string } | undefined;
    return s + (value && typeof value === 'object' && 'sql' in value ? value.sql : '?');
  });
  return parts.join('').replace(/\s+/g, ' ');
}

describe('RankingRepository', () => {
  function setup(result: unknown[] = []) {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue(result) };
    return {
      prisma,
      repository: new RankingRepository(prisma as unknown as PrismaService),
    };
  }

  describe('findStandings', () => {
    it('deve ler o agregado do mês sem admins e mapear as linhas quando period=month', async () => {
      // Arrange
      const { prisma, repository } = setup([
        { user_id: 6, name: 'Bruno', department: 'Engenharia', points: 230, total_participants: 11 },
      ]);

      // Act
      const result = await repository.findStandings(MONTH, 10);

      // Assert
      expect(result).toEqual({
        rows: [{ userId: 6, name: 'Bruno', department: 'Engenharia', points: 230 }],
        totalParticipants: 11,
      });
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('FROM "user_monthly_scores" m');
      expect(sql).toContain('m."month" =');
      expect(sql).toContain(`u."role" <> 'ADMIN'`);
      expect(sql).not.toContain('score_events');
      expect(sql).toContain('OFFSET');
    });

    it('deve somar os meses do ano quando period=year', async () => {
      const { prisma, repository } = setup();

      await repository.findStandings(YEAR, 50);

      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('SUM(m."total_points")');
      expect(sql).toContain('GROUP BY m."user_id"');
      expect(sql).not.toContain('m."month" =');
    });

    it('deve passar limit - 1 como OFFSET do corte quando busca os empatados na fronteira', async () => {
      const { prisma, repository } = setup();

      await repository.findStandings(MONTH, 10);

      expect(prisma.$queryRaw.mock.calls[0]).toContain(9);
    });

    it('deve devolver zero participantes quando o período não tem dados', async () => {
      const { repository } = setup([]);

      await expect(repository.findStandings(MONTH, 10)).resolves.toEqual({
        rows: [],
        totalParticipants: 0,
      });
    });
  });

  describe('findReachedTotalAt', () => {
    it('não deve consultar o banco quando não há usuários empatados', async () => {
      const { prisma, repository } = setup();

      const result = await repository.findReachedTotalAt([], MONTH.start, MONTH.end);

      expect(result.size).toBe(0);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('deve filtrar pelos usuários e pelo intervalo do período no ledger quando há empate', async () => {
      // Arrange
      const { prisma, repository } = setup([
        { user_id: 6, reached_at: new Date('2026-08-22T11:15:00.000Z') },
      ]);

      // Act
      const result = await repository.findReachedTotalAt(
        [5, 6],
        MONTH.start,
        MONTH.end,
      );

      // Assert
      expect(result.get(6)).toEqual(new Date('2026-08-22T11:15:00.000Z'));
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('FROM "score_events" e');
      expect(sql).toContain('running >= total');
      expect(prisma.$queryRaw.mock.calls[0]).toEqual(
        expect.arrayContaining([[5, 6], MONTH.start, MONTH.end]),
      );
    });
  });

  describe('findAvailablePeriods', () => {
    it('deve listar (ano, mês) distintos do agregado sem admins quando busca os períodos', async () => {
      const periods = [{ year: 2026, month: 9 }];
      const { prisma, repository } = setup(periods);

      const result = await repository.findAvailablePeriods();

      expect(result).toBe(periods);
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('SELECT DISTINCT m."year", m."month"');
      expect(sql).toContain(`u."role" <> 'ADMIN'`);
    });
  });
});
