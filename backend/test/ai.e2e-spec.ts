/**
 * E2E da IA (sem AI_API_KEY → provider heurístico; ver setup-env.ts):
 * classificação assíncrona na criação da ideia e insights do ranking.
 */
import request from 'supertest';
import { SEED, bearer, createE2eApp, loginAs, type E2eContext } from './e2e-app';

interface MineItem {
  id: number;
  category: string | null;
  summary: string | null;
  aiStatus: 'PENDING' | 'COMPLETED' | 'FAILED';
  aiProvider: string | null;
  aiProcessedAt: string | null;
}

interface InsightsBody {
  period: 'month' | 'year';
  year: number;
  month: number | null;
  provider: string;
  generatedAt: string;
  insights: { headline: string; highlights: string[] };
  stats: {
    periodLabel: string;
    totals: { points: number; participants: number; events: number };
    topParticipants: { alias: string; points: number }[];
  };
}

const POLL_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 100;

describe('IA (e2e, heurístico)', () => {
  let ctx: E2eContext;
  let userToken: string;

  beforeAll(async () => {
    ctx = await createE2eApp();
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
    });
    userToken = await loginAs(ctx.server, user.id);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function waitForAi(ideaId: number): Promise<MineItem> {
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    for (;;) {
      const res = await request(ctx.server)
        .get('/api/ideas/mine')
        .set(bearer(userToken))
        .expect(200);
      const item = (res.body as MineItem[]).find((i) => i.id === ideaId);
      if (item && item.aiStatus !== 'PENDING') return item;
      if (Date.now() > deadline) {
        throw new Error(`Ideia ${ideaId} continuou PENDING após ${POLL_TIMEOUT_MS} ms`);
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  it('deve responder 201 com aiStatus PENDING quando a ideia é criada', async () => {
    const res = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(userToken))
      .send({
        title: 'Painéis solares no estacionamento',
        description: 'Reduzir o consumo de energia com geração solar própria.',
      })
      .expect(201);

    expect(res.body).toMatchObject({
      idea: {
        aiStatus: 'PENDING',
        category: null,
        summary: null,
        aiProvider: null,
        aiProcessedAt: null,
      },
    });
  });

  it('deve classificar em segundo plano com o heurístico quando não há AI_API_KEY', async () => {
    // Arrange / Act
    const created = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(userToken))
      .send({
        title: 'Reduzir despesas com estoque parado',
        description: 'Evitar compras duplicadas. Contato: fulano@empresa.com',
      })
      .expect(201);
    const ideaId = (created.body as { idea: { id: number } }).idea.id;

    // Assert
    const item = await waitForAi(ideaId);
    expect(item).toMatchObject({
      aiStatus: 'COMPLETED',
      category: 'COST',
      aiProvider: 'heuristic',
      summary: 'Redução de custos: reduzir despesas com estoque parado.',
    });
    expect(item.aiProcessedAt).not.toBeNull();
  });

  it('deve devolver os campos de IA em /api/ideas/mine quando lista as ideias', async () => {
    const res = await request(ctx.server)
      .get('/api/ideas/mine')
      .set(bearer(userToken))
      .expect(200);

    const items = res.body as MineItem[];
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(['PENDING', 'COMPLETED', 'FAILED']).toContain(item.aiStatus);
      // Coerência com o CHECK ideas_ai_state_chk.
      if (item.aiStatus === 'COMPLETED') {
        expect(item).toEqual(
          expect.objectContaining({
            category: expect.any(String),
            summary: expect.any(String),
            aiProvider: expect.any(String),
            aiProcessedAt: expect.any(String),
          }),
        );
      } else if (item.aiStatus === 'PENDING') {
        expect(item).toMatchObject({
          category: null,
          summary: null,
          aiProvider: null,
          aiProcessedAt: null,
        });
      } else {
        expect(item).toMatchObject({ category: null, summary: null });
      }
    }
  });

  describe('GET /api/ranking/insights', () => {
    it('deve gerar insights heurísticos do mês com participantes pseudonimizados quando há dados', async () => {
      const res = await request(ctx.server)
        .get(`/api/ranking/insights?period=month&year=${SEED.tie.year}&month=${SEED.tie.month}`)
        .expect(200);

      const body = res.body as InsightsBody;
      expect(body).toMatchObject({
        period: 'month',
        year: 2026,
        month: 8,
        provider: 'heuristic',
      });
      expect(body.stats.periodLabel).toBe('agosto de 2026');
      expect(body.stats.totals.participants).toBeGreaterThan(0);
      expect(body.stats.topParticipants[0]).toEqual({
        alias: 'Participante A',
        points: SEED.tie.points,
      });
      expect(body.insights.highlights.length).toBeGreaterThan(0);
      expect(JSON.stringify(body.stats)).not.toMatch(/userId|"name"|email|@/);
    });

    it('deve gerar insights do ano quando period=year', async () => {
      const res = await request(ctx.server)
        .get('/api/ranking/insights?period=year&year=2026')
        .expect(200);

      const body = res.body as InsightsBody;
      expect(body).toMatchObject({ period: 'year', year: 2026, month: null });
      expect(body.stats.periodLabel).toBe('ano de 2026');
      expect(body.insights.headline).toMatch(/^Ano de 2026: /);
    });

    it('deve responder nenhuma atividade quando o período não tem dados', async () => {
      const { year, month } = SEED.emptyMonth;
      const res = await request(ctx.server)
        .get(`/api/ranking/insights?period=month&year=${year}&month=${month}`)
        .expect(200);

      const body = res.body as InsightsBody;
      expect(body.provider).toBe('heuristic');
      expect(body.insights.headline).toBe('Nenhuma atividade no período');
      expect(body.stats.totals).toEqual({ points: 0, participants: 0, events: 0 });
    });

    it('deve responder 400 quando o filtro de período é incompleto', async () => {
      const res = await request(ctx.server)
        .get('/api/ranking/insights?period=month&year=2026')
        .expect(400);

      expect(res.body).toMatchObject({ code: 'INCOMPLETE_PERIOD_FILTER' });
    });

    it('deve responder 400 quando recebe limit, que não é filtro dos insights', async () => {
      const res = await request(ctx.server)
        .get('/api/ranking/insights?limit=5')
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details).toEqual([
        expect.objectContaining({ field: 'limit' }),
      ]);
    });
  });
});
