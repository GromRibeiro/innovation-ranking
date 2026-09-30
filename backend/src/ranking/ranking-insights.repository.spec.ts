import { sqlOf, sqlParams } from '../common/testing/sql.test-utils';
import type { PrismaService } from '../prisma/prisma.service';
import { RankingInsightsRepository } from './ranking-insights.repository';
import type { RankingPeriod } from './ranking.types';

const MONTH: RankingPeriod = {
  type: 'month',
  year: 2026,
  month: 9,
  start: new Date('2026-09-01T00:00:00.000Z'),
  end: new Date('2026-10-01T00:00:00.000Z'),
};

const YEAR: RankingPeriod = {
  type: 'year',
  year: 2026,
  month: null,
  start: new Date('2026-01-01T00:00:00.000Z'),
  end: new Date('2027-01-01T00:00:00.000Z'),
};

describe('RankingInsightsRepository', () => {
  function setup(rows: unknown[] = [], groups: unknown[] = []) {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue(rows),
      idea: { groupBy: jest.fn().mockResolvedValue(groups) },
    };
    return {
      prisma,
      repository: new RankingInsightsRepository(
        prisma as unknown as PrismaService,
      ),
    };
  }

  describe('findPeriodTotals', () => {
    it('deve somar o agregado do mês sem admins quando period=month', async () => {
      const { prisma, repository } = setup([{ points: 900, participants: 7 }]);

      const totals = await repository.findPeriodTotals(MONTH);

      expect(totals).toEqual({ points: 900, participants: 7 });
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('FROM "user_monthly_scores" m');
      expect(sql).toContain('m."year" = ? AND m."month" = ?');
      expect(sql).toContain(`u."role" <> 'ADMIN'`);
      expect(sqlParams(prisma.$queryRaw)).toEqual([2026, 9]);
    });

    it('deve filtrar só pelo ano quando period=year', async () => {
      const { prisma, repository } = setup([{ points: 0, participants: 0 }]);

      await repository.findPeriodTotals(YEAR);

      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('m."year" = ?');
      expect(sql).not.toContain('m."month"');
      expect(sqlParams(prisma.$queryRaw)).toEqual([2026]);
    });

    it('deve devolver zeros quando a consulta não retorna linhas', async () => {
      const { repository } = setup([]);

      await expect(repository.findPeriodTotals(MONTH)).resolves.toEqual({
        points: 0,
        participants: 0,
      });
    });
  });

  describe('findPointsByEventType', () => {
    it('deve agrupar o ledger do intervalo por tipo quando consulta', async () => {
      const { prisma, repository } = setup([
        { event_type: 'IDEA_SUBMITTED', events: 3, points: 30 },
      ]);

      const rows = await repository.findPointsByEventType(MONTH);

      expect(rows).toEqual([
        { eventType: 'IDEA_SUBMITTED', events: 3, points: 30 },
      ]);
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('FROM "score_events" e');
      expect(sql).toContain('e."occurred_at" >= ? AND e."occurred_at" < ?');
      expect(sql).toContain('GROUP BY e."event_type"');
      expect(sqlParams(prisma.$queryRaw)).toEqual([MONTH.start, MONTH.end]);
    });
  });

  describe('findIdeaBreakdown', () => {
    it('deve agrupar ideias enviadas no intervalo por categoria e status sem admins', async () => {
      const { prisma, repository } = setup(
        [],
        [{ category: 'COST', status: 'SUBMITTED', _count: { _all: 4 } }],
      );

      const rows = await repository.findIdeaBreakdown(MONTH);

      expect(rows).toEqual([{ category: 'COST', status: 'SUBMITTED', count: 4 }]);
      expect(prisma.idea.groupBy).toHaveBeenCalledWith({
        by: ['category', 'status'],
        where: {
          submittedAt: { gte: MONTH.start, lt: MONTH.end },
          author: { role: { not: 'ADMIN' } },
        },
        _count: { _all: true },
      });
    });
  });

  describe('findDepartmentTotals', () => {
    it('deve somar pontos e participantes por departamento quando consulta', async () => {
      const { prisma, repository } = setup([
        { department: 'TI', points: 500, participants: 3 },
      ]);

      const rows = await repository.findDepartmentTotals(YEAR);

      expect(rows).toEqual([{ department: 'TI', points: 500, participants: 3 }]);
      const sql = sqlOf(prisma.$queryRaw);
      expect(sql).toContain('GROUP BY u."department"');
      expect(sql).toContain('ORDER BY points DESC, u."department" ASC');
      expect(sql).not.toContain('u."name"');
      expect(sql).not.toContain('u."email"');
    });
  });
});
