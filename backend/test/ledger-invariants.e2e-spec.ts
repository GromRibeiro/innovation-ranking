/**
 * E2E das invariantes do ledger e de casos de borda obrigatórios:
 * - ledger × agregado: após ideia, ajuste, estorno e mudança de peso, a mesma
 *   consulta de prisma/sql/check-ledger-vs-aggregate.sql devolve 0 divergências;
 * - evento duplicado concorrente (idempotência sob corrida);
 * - alteração de peso após eventos registrados não muda o ranking passado;
 * - empate: quem alcançou o total primeiro e, depois, nome (sem acento);
 * - período sem dados (ano inteiro sem eventos).
 *
 * Dados próprios ficam em 2019 (ano sem dados no seed) e usam as factories do
 * db-architect, que gravam evento + agregado + auditoria na mesma transação.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import {
  createIdea,
  createManualAdjustment,
  createUser,
} from '../prisma/factories';
import { SEED, bearer, createE2eApp, loginAs, type E2eContext } from './e2e-app';

interface RankingItem {
  userId: number;
  name: string;
  points: number;
  rank: number;
}

interface RankingBody {
  items: RankingItem[];
  totalParticipants: number;
}

interface DivergenceRow {
  user_id: number;
  year: number;
  month: number;
  ledger_points: number | null;
  aggregate_points: number | null;
}

const CHECK_SQL = readFileSync(
  resolve(__dirname, '..', 'prisma', 'sql', 'check-ledger-vs-aggregate.sql'),
  'utf8',
);
const JUSTIFICATION = 'Ajuste do teste de invariantes do ledger';
/** Ano sem nenhum dado no seed: isolamento dos dados criados aqui. */
const FIXTURE_YEAR = 2019;

describe('Invariantes do ledger (e2e)', () => {
  let ctx: E2eContext;
  let adminToken: string;

  async function ranking(query: string): Promise<RankingBody> {
    const res = await request(ctx.server).get(`/api/ranking?${query}`).expect(200);
    return res.body as RankingBody;
  }

  function divergences(): Promise<DivergenceRow[]> {
    return ctx.prisma.$queryRawUnsafe<DivergenceRow[]>(CHECK_SQL);
  }

  async function setWeight(eventType: string, points: number): Promise<void> {
    await request(ctx.server)
      .put(`/api/admin/scoring-rules/${eventType}`)
      .set(bearer(adminToken))
      .send({ points, justification: 'Mudança de peso no teste E2E' })
      .expect(200);
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    adminToken = await loginAs(ctx.server, SEED.adminId);
  });

  afterAll(async () => {
    // Restaura os pesos padrão para não afetar outras suítes.
    for (const [eventType, points] of [
      ['IDEA_SUBMITTED', 10],
      ['IDEA_APPROVED', 50],
      ['IDEA_IMPLEMENTED', 200],
    ] as const) {
      await ctx.prisma.scoringRule.update({ where: { eventType }, data: { points } });
    }
    await ctx.app.close();
  });

  it('deve manter o agregado igual ao ledger quando há ideia, ajuste, estorno e mudança de peso', async () => {
    // Arrange
    expect(await divergences()).toEqual([]);
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
    });
    const userToken = await loginAs(ctx.server, user.id);

    // Act: ciclo da ideia
    const idea = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(userToken))
      .send({ title: 'Ideia do teste de invariantes', description: 'Ciclo completo com estornos.' })
      .expect(201);
    const ideaId = idea.body.idea.id as number;
    const approved = await request(ctx.server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(userToken))
      .send({ status: 'APPROVED_FOR_EVALUATION' })
      .expect(200);
    // Act: ajustes e estornos (inclusive de evento automático)
    const bonus = await request(ctx.server)
      .post(`/api/admin/users/${user.id}/adjustments`)
      .set(bearer(adminToken))
      .send({ points: 35, justification: JUSTIFICATION })
      .expect(201);
    await request(ctx.server)
      .post(`/api/admin/users/${user.id}/adjustments`)
      .set(bearer(adminToken))
      .send({ points: -12, justification: JUSTIFICATION })
      .expect(201);
    await request(ctx.server)
      .post(`/api/admin/events/${bonus.body.event.id as number}/revert`)
      .set(bearer(adminToken))
      .send({ justification: JUSTIFICATION })
      .expect(201);
    await request(ctx.server)
      .post(`/api/admin/events/${approved.body.scoreEvent.id as number}/revert`)
      .set(bearer(adminToken))
      .send({ justification: JUSTIFICATION })
      .expect(201);
    // Act: mudança de peso e evento com o peso novo
    await setWeight('IDEA_IMPLEMENTED', 275);
    const implemented = await request(ctx.server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(userToken))
      .send({ status: 'IMPLEMENTED' })
      .expect(200);

    // Assert
    expect(implemented.body.scoreEvent).toMatchObject({ eventType: 'IDEA_IMPLEMENTED', points: 275 });
    const ideaEvents = await ctx.prisma.scoreEvent.findMany({
      where: { ideaId },
      orderBy: { id: 'asc' },
      select: { eventType: true, points: true },
    });
    expect(ideaEvents).toEqual([
      { eventType: 'IDEA_SUBMITTED', points: 10 },
      { eventType: 'IDEA_APPROVED', points: 50 },
      { eventType: 'REVERSAL', points: -50 },
      { eventType: 'IDEA_IMPLEMENTED', points: 275 },
    ]);
    expect(await divergences()).toEqual([]);
    const [totals] = await ctx.prisma.$queryRaw<{ ledger: number; aggregate: number }[]>`
      SELECT (SELECT COALESCE(SUM(points), 0) FROM score_events)::int AS ledger,
             (SELECT COALESCE(SUM(total_points), 0) FROM user_monthly_scores)::int AS aggregate`;
    expect(totals.aggregate).toBe(totals.ledger);
  });

  it('deve gravar um único evento e somar os pontos uma vez quando o mesmo evento chega em paralelo', async () => {
    // Arrange: ideia já aprovada, ainda sem o evento IDEA_APPROVED
    const author = await createUser(ctx.prisma, { name: 'Autor Concorrência E2E' });
    const approvedAt = new Date(Date.UTC(FIXTURE_YEAR, 5, 10, 12));
    const idea = await createIdea(ctx.prisma, {
      authorId: author.id,
      status: 'APPROVED_FOR_EVALUATION',
      submittedAt: new Date(Date.UTC(FIXTURE_YEAR, 5, 1, 12)),
      approvedAt,
    });

    // Act
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(ctx.server)
          .post('/api/events')
          .send({ ideaId: idea.id, eventType: 'IDEA_APPROVED' }),
      ),
    );

    // Assert
    expect(responses.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 200, 200, 200, 201]);
    const eventIds = new Set(responses.map((r) => (r.body as { event: { id: number } }).event.id));
    expect(eventIds.size).toBe(1);
    expect(await ctx.prisma.scoreEvent.count({ where: { ideaId: idea.id } })).toBe(1);
    const aggregate = await ctx.prisma.userMonthlyScore.findUniqueOrThrow({
      where: { userId_year_month: { userId: author.id, year: FIXTURE_YEAR, month: 6 } },
    });
    expect(aggregate.totalPoints).toBe(50);
    expect(await divergences()).toEqual([]);
  });

  it('deve manter o ranking de períodos passados quando o admin altera os pesos depois dos eventos', async () => {
    // Arrange
    const { tie } = SEED;
    const query = `period=month&year=${tie.year}&month=${tie.month}&limit=100`;
    const before = await ranking(query);
    const annualBefore = await ranking('period=year&year=2025&limit=100');

    // Act
    await setWeight('IDEA_SUBMITTED', 1);
    await setWeight('IDEA_APPROVED', 500);
    const after = await ranking(query);
    const annualAfter = await ranking('period=year&year=2025&limit=100');

    // Assert
    expect(after.items).toEqual(before.items);
    expect(after.items.slice(0, 2)).toEqual([
      expect.objectContaining({ userId: tie.firstUserId, points: tie.points, rank: 1 }),
      expect.objectContaining({ userId: tie.secondUserId, points: tie.points, rank: 2 }),
    ]);
    expect(annualAfter.items).toEqual(annualBefore.items);
    expect(annualAfter.items.length).toBeGreaterThan(0);
    expect(await divergences()).toEqual([]);
  });

  it('deve desempatar por quem alcançou o total primeiro e depois por nome sem acento quando os pontos são iguais', async () => {
    // Arrange: três usuários com 30 pontos em mar/2019. "Adão" é criado antes
    // de "Ábner" (id menor): só a ordenação por nome sem acento põe Ábner antes.
    const early = new Date(Date.UTC(FIXTURE_YEAR, 2, 5, 9));
    const sameInstant = new Date(Date.UTC(FIXTURE_YEAR, 2, 20, 9));
    const carla = await createUser(ctx.prisma, { name: 'Carla Empate E2E' });
    const adao = await createUser(ctx.prisma, { name: 'Adão Empate E2E' });
    const abner = await createUser(ctx.prisma, { name: 'Ábner Empate E2E' });
    await createManualAdjustment(ctx.prisma, {
      userId: carla.id,
      points: 30,
      adminId: SEED.adminId,
      occurredAt: early,
    });
    for (const user of [adao, abner]) {
      await createManualAdjustment(ctx.prisma, {
        userId: user.id,
        points: 30,
        adminId: SEED.adminId,
        occurredAt: sameInstant,
      });
    }

    // Act
    const body = await ranking(`period=month&year=${FIXTURE_YEAR}&month=3`);

    // Assert
    expect(body.items.map((i) => [i.rank, i.name, i.points])).toEqual([
      [1, 'Carla Empate E2E', 30],
      [2, 'Ábner Empate E2E', 30],
      [3, 'Adão Empate E2E', 30],
    ]);
    expect(await divergences()).toEqual([]);
  });

  it('deve devolver ranking e insights vazios quando o ano inteiro não tem dados', async () => {
    // Act
    const body = await ranking('period=year&year=2018');
    const insights = await request(ctx.server)
      .get('/api/ranking/insights?period=year&year=2018')
      .expect(200);

    // Assert
    expect(body).toMatchObject({ items: [], totalParticipants: 0 });
    expect(insights.body).toMatchObject({
      provider: 'heuristic',
      insights: { headline: 'Nenhuma atividade no período' },
      stats: { totals: { points: 0, participants: 0, events: 0 } },
    });
  });
});
