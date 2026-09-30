/**
 * E2E do ranking sobre o seed determinístico (seed 42, referência 2026-09-28).
 * Só usa meses passados do seed (ago/2026, dez/2025) e o ano de 2025, que os
 * demais testes não alteram (eles pontuam no mês atual).
 */
import request from 'supertest';
import { SEED, createE2eApp, type E2eContext } from './e2e-app';

interface RankingItem {
  rank: number;
  userId: number;
  name: string;
  department: string;
  points: number;
}

interface RankingBody {
  period: string;
  year: number;
  month: number | null;
  totalParticipants: number;
  items: RankingItem[];
}

describe('Ranking (e2e)', () => {
  let ctx: E2eContext;

  beforeAll(async () => {
    ctx = await createE2eApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function ranking(query: string): Promise<RankingBody> {
    const res = await request(ctx.server)
      .get(`/api/ranking?${query}`)
      .expect(200);
    return res.body as RankingBody;
  }

  it('deve ser público e ordenado por pontos DESC com posições sequenciais', async () => {
    const body = await ranking('period=month&year=2026&month=8&limit=100');

    const points = body.items.map((i) => i.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(body.items.map((i) => i.rank)).toEqual(
      body.items.map((_, index) => index + 1),
    );
    expect(body.totalParticipants).toBe(body.items.length);
  });

  it('deve colocar primeiro quem alcançou o total antes quando há empate de pontos', async () => {
    // Arrange
    const { tie } = SEED;

    // Act
    const body = await ranking(
      `period=month&year=${tie.year}&month=${tie.month}&limit=5`,
    );

    // Assert
    expect(body.items.slice(0, 2)).toEqual([
      expect.objectContaining({ rank: 1, userId: tie.firstUserId, points: tie.points }),
      expect.objectContaining({ rank: 2, userId: tie.secondUserId, points: tie.points }),
    ]);
  });

  it('deve incluir os empatados na fronteira do limit e cortar pelo desempate', async () => {
    const { tie } = SEED;

    const body = await ranking(
      `period=month&year=${tie.year}&month=${tie.month}&limit=1`,
    );

    expect(body.items).toHaveLength(1);
    expect(body.items[0].userId).toBe(tie.firstUserId);
  });

  it('deve somar os meses no ranking anual e diferir do ranking mensal', async () => {
    // Arrange
    const monthly = await ranking('period=month&year=2025&month=11&limit=100');

    // Act
    const annual = await ranking('period=year&year=2025&limit=100');

    // Assert
    expect(annual).toMatchObject({ period: 'year', year: 2025, month: null });
    expect(annual.items).not.toEqual(monthly.items);
    const monthlyRows = await ctx.prisma.userMonthlyScore.groupBy({
      by: ['userId'],
      where: { year: 2025 },
      _sum: { totalPoints: true },
    });
    for (const item of annual.items) {
      const row = monthlyRows.find((r) => r.userId === item.userId);
      expect(item.points).toBe(row?._sum.totalPoints);
    }
    expect(annual.totalParticipants).toBeGreaterThanOrEqual(
      monthly.totalParticipants,
    );
  });

  it('não deve expor e-mail nem incluir administradores', async () => {
    const body = await ranking('period=year&year=2026&limit=100');

    expect(JSON.stringify(body)).not.toContain('@');
    expect(body.items.some((i) => i.userId === SEED.adminId)).toBe(false);
  });

  it('deve devolver lista vazia quando o período não tem dados', async () => {
    const { emptyMonth } = SEED;

    const body = await ranking(
      `period=month&year=${emptyMonth.year}&month=${emptyMonth.month}`,
    );

    expect(body.items).toEqual([]);
    expect(body.totalParticipants).toBe(0);
  });

  it('deve listar os períodos com dados sem o mês vazio', async () => {
    const res = await request(ctx.server).get('/api/ranking/periods').expect(200);

    const y2025 = (res.body.years as { year: number; months: number[] }[]).find(
      (y) => y.year === 2025,
    );
    expect(y2025?.months).toEqual([11, 10]);
    expect(res.body.current).toEqual({
      year: new Date().getUTCFullYear(),
      month: new Date().getUTCMonth() + 1,
    });
  });

  it.each([
    ['period=month&year=2026', 'INCOMPLETE_PERIOD_FILTER'],
    ['period=year&month=3', 'INVALID_PERIOD_FILTER'],
    ['limit=500', 'VALIDATION_ERROR'],
    ['period=week', 'VALIDATION_ERROR'],
  ])('deve responder 400 quando a query é %s', async (query, code) => {
    const res = await request(ctx.server).get(`/api/ranking?${query}`).expect(400);

    expect(res.body.code).toBe(code);
  });
});
