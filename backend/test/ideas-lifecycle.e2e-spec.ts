/**
 * E2E do ciclo da ideia contra o banco isolado de testes (ver global-setup.ts):
 * migrations + seed determinístico antes da suíte. Os asserts sobre o mês
 * atual são relativos (antes/depois), pois outros testes também pontuam nele.
 */
import request from 'supertest';
import {
  SEED,
  bearer,
  createE2eApp,
  loginAs,
  type E2eContext,
} from './e2e-app';

interface RankingBody {
  items: { userId: number; points: number; rank: number }[];
}

describe('Ciclo da ideia (e2e)', () => {
  let ctx: E2eContext;
  let authorId: number;
  let authorToken: string;
  let otherToken: string;
  let otherId: number;
  let adminToken: string;

  async function monthlyTotal(userId: number): Promise<number> {
    const now = new Date();
    const row = await ctx.prisma.userMonthlyScore.findUnique({
      where: {
        userId_year_month: {
          userId,
          year: now.getUTCFullYear(),
          month: now.getUTCMonth() + 1,
        },
      },
    });
    return row?.totalPoints ?? 0;
  }

  async function rankingPoints(userId: number): Promise<number> {
    const res = await request(ctx.server)
      .get('/api/ranking?limit=100')
      .expect(200);
    const item = (res.body as RankingBody).items.find(
      (i) => i.userId === userId,
    );
    return item?.points ?? 0;
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    const author = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
    });
    authorId = author.id;
    const other = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER', id: { not: authorId } },
      orderBy: { id: 'asc' },
    });
    authorToken = await loginAs(ctx.server, authorId);
    otherId = other.id;
    otherToken = await loginAs(ctx.server, otherId);
    adminToken = await loginAs(ctx.server, SEED.adminId);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('deve responder 200 em GET /health quando o banco está disponível', async () => {
    const res = await request(ctx.server).get('/health').expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      checks: { database: 'up' },
    });
  });

  it('deve gravar 10 → 50 → 200 no ledger, no agregado, no ranking e no histórico quando a ideia percorre o ciclo completo', async () => {
    // Arrange
    const server = ctx.server;
    const aggregateBefore = await monthlyTotal(authorId);
    const rankingBefore = await rankingPoints(authorId);

    // Act
    const created = await request(server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({
        title: 'Ideia E2E do ciclo completo',
        description: 'Criada pelo teste E2E para validar 10/50/200.',
      })
      .expect(201);
    const ideaId = created.body.idea.id as number;
    const approved = await request(server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(authorToken))
      .send({ status: 'APPROVED_FOR_EVALUATION' })
      .expect(200);
    const implemented = await request(server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(authorToken))
      .send({ status: 'IMPLEMENTED' })
      .expect(200);

    // Assert: respostas
    expect(created.body.scoreEvent).toMatchObject({
      eventType: 'IDEA_SUBMITTED',
      points: 10,
    });
    expect(approved.body.scoreEvent).toMatchObject({
      eventType: 'IDEA_APPROVED',
      points: 50,
    });
    expect(implemented.body.scoreEvent).toMatchObject({
      eventType: 'IDEA_IMPLEMENTED',
      points: 200,
    });
    expect(implemented.body.idea.status).toBe('IMPLEMENTED');

    // Assert: ledger (um evento por etapa, com o snapshot do peso)
    const ledger = await ctx.prisma.scoreEvent.findMany({
      where: { ideaId },
      orderBy: { id: 'asc' },
      select: { eventType: true, points: true, userId: true },
    });
    expect(ledger).toEqual([
      { eventType: 'IDEA_SUBMITTED', points: 10, userId: authorId },
      { eventType: 'IDEA_APPROVED', points: 50, userId: authorId },
      { eventType: 'IDEA_IMPLEMENTED', points: 200, userId: authorId },
    ]);

    // Assert: agregado e ranking do mês atual
    expect(await monthlyTotal(authorId)).toBe(aggregateBefore + 260);
    expect(await rankingPoints(authorId)).toBe(rankingBefore + 260);

    // Assert: histórico do próprio usuário (eventos mais recentes primeiro)
    const history = await request(server)
      .get(`/api/users/${authorId}/history?pageSize=3`)
      .set(bearer(authorToken))
      .expect(200);
    expect(
      history.body.events.items.map(
        (e: { eventType: string; points: number; ideaId: number }) => [
          e.eventType,
          e.points,
          e.ideaId,
        ],
      ),
    ).toEqual([
      ['IDEA_IMPLEMENTED', 200, ideaId],
      ['IDEA_APPROVED', 50, ideaId],
      ['IDEA_SUBMITTED', 10, ideaId],
    ]);
  });

  it('deve responder 200 sem somar pontos quando o mesmo evento é enviado de novo', async () => {
    // Arrange
    const created = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({
        title: 'Ideia E2E idempotência',
        description: 'Evento repetido não soma pontos.',
      })
      .expect(201);
    const before = await monthlyTotal(authorId);

    // Act
    const res = await request(ctx.server)
      .post('/api/events')
      .send({ ideaId: created.body.idea.id, eventType: 'IDEA_SUBMITTED' })
      .expect(200);

    // Assert
    expect(res.body).toMatchObject({
      created: false,
      event: { id: created.body.scoreEvent.id },
    });
    expect(await monthlyTotal(authorId)).toBe(before);
  });

  it('deve responder 422 EVENT_BEFORE_STAGE sem gravar quando occurredAt é anterior à data da etapa', async () => {
    // Arrange
    const created = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({
        title: 'Ideia E2E data anterior',
        description: 'Evento não pode ser anterior à etapa.',
      })
      .expect(201);
    const ideaId = created.body.idea.id as number;
    await request(ctx.server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(authorToken))
      .send({ status: 'APPROVED_FOR_EVALUATION' })
      .expect(200);
    const idea = await ctx.prisma.idea.findUniqueOrThrow({ where: { id: ideaId } });
    const eventsBefore = await ctx.prisma.scoreEvent.count({ where: { ideaId } });
    const before = await monthlyTotal(authorId);

    // Act
    const res = await request(ctx.server)
      .post('/api/events')
      .send({
        ideaId,
        eventType: 'IDEA_APPROVED',
        occurredAt: new Date(idea.approvedAt!.getTime() - 60_000).toISOString(),
      })
      .expect(422);

    // Assert
    expect(res.body).toMatchObject({
      code: 'EVENT_BEFORE_STAGE',
      details: {
        ideaId,
        eventType: 'IDEA_APPROVED',
        stageDate: idea.approvedAt!.toISOString(),
      },
    });
    expect(await ctx.prisma.scoreEvent.count({ where: { ideaId } })).toBe(
      eventsBefore,
    );
    expect(await monthlyTotal(authorId)).toBe(before);
  });

  it('deve responder 422 EVENT_BEFORE_STAGE quando occurredAt é anterior ao envio da ideia', async () => {
    // Arrange
    const created = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({
        title: 'Ideia E2E envio antigo',
        description: 'Envio retroativo não é permitido.',
      })
      .expect(201);

    // Act
    const res = await request(ctx.server)
      .post('/api/events')
      .send({
        ideaId: created.body.idea.id,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: '2020-01-01T00:00:00.000Z',
      })
      .expect(422);

    // Assert
    expect(res.body.code).toBe('EVENT_BEFORE_STAGE');
  });

  it('deve responder 400 quando a transição de status é inválida', async () => {
    const created = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({
        title: 'Ideia E2E transição',
        description: 'Não pode pular a aprovação.',
      })
      .expect(201);

    const res = await request(ctx.server)
      .patch(`/api/ideas/${created.body.idea.id}/status`)
      .set(bearer(authorToken))
      .send({ status: 'IMPLEMENTED' })
      .expect(400);

    expect(res.body).toMatchObject({
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  });

  it('deve responder 404 quando a ideia não existe', async () => {
    const res = await request(ctx.server)
      .patch('/api/ideas/2147483647/status')
      .set(bearer(authorToken))
      .send({ status: 'REJECTED' })
      .expect(404);

    expect(res.body.code).toBe('IDEA_NOT_FOUND');
  });

  describe('autoria e autenticação', () => {
    async function createIdea(token: string, title: string) {
      const res = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(token))
        .send({ title, description: 'Ideia criada pelo teste E2E de autoria.' })
        .expect(201);
      return res.body as {
        idea: { id: number; authorId: number };
        scoreEvent: { points: number };
      };
    }

    it.each([
      ['get', '/api/ideas/mine'],
      ['post', '/api/ideas'],
      ['patch', '/api/ideas/1/status'],
    ] as const)(
      'deve responder 401 sem token em %s %s',
      async (method, path) => {
        const res = await request(ctx.server)
          [method](path)
          .send({})
          .expect(401);

        expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
      },
    );

    it('deve usar o usuário do token como autor quando cria a ideia', async () => {
      const created = await createIdea(otherToken, 'Ideia do outro usuário');

      const stored = await ctx.prisma.idea.findUniqueOrThrow({
        where: { id: created.idea.id },
      });
      expect(created.idea.authorId).toBe(otherId);
      expect(stored.authorId).toBe(otherId);
    });

    it('deve responder 400 sem criar a ideia quando o body envia authorId', async () => {
      // Arrange
      const before = await ctx.prisma.idea.count();

      // Act
      const res = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(authorToken))
        .send({
          authorId,
          title: 'Ideia com autor no body',
          description: 'O autor deve vir somente do token.',
        })
        .expect(400);

      // Assert
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(await ctx.prisma.idea.count()).toBe(before);
    });

    it('deve responder 403 sem pontuar quando um usuário avança a ideia de outro', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Ideia alheia para 403');
      const before = await monthlyTotal(authorId);

      // Act
      const res = await request(ctx.server)
        .patch(`/api/ideas/${created.idea.id}/status`)
        .set(bearer(otherToken))
        .send({ status: 'APPROVED_FOR_EVALUATION' })
        .expect(403);

      // Assert
      expect(res.body.code).toBe('FORBIDDEN_IDEA');
      const idea = await ctx.prisma.idea.findUniqueOrThrow({
        where: { id: created.idea.id },
      });
      expect(idea.status).toBe('SUBMITTED');
      expect(await monthlyTotal(authorId)).toBe(before);
    });

    async function unchangedState(ideaId: number) {
      const [idea, events, audits] = await Promise.all([
        ctx.prisma.idea.findUniqueOrThrow({ where: { id: ideaId } }),
        ctx.prisma.scoreEvent.count({ where: { ideaId } }),
        ctx.prisma.auditLog.count({
          where: { targetType: 'IDEA', targetId: ideaId },
        }),
      ]);
      return { status: idea.status, events, audits };
    }

    it('deve responder 400 sem mudar status, ledger nem auditoria quando o ADMIN avança a ideia sem justificativa', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Admin sem justificativa');
      const before = await monthlyTotal(authorId);

      // Act
      const res = await request(ctx.server)
        .patch(`/api/ideas/${created.idea.id}/status`)
        .set(bearer(adminToken))
        .send({ status: 'APPROVED_FOR_EVALUATION' })
        .expect(400);

      // Assert
      expect(res.body.code).toBe('INVALID_JUSTIFICATION');
      expect(await unchangedState(created.idea.id)).toEqual({
        status: 'SUBMITTED',
        events: 1,
        audits: 0,
      });
      expect(await monthlyTotal(authorId)).toBe(before);
    });

    it('deve responder 400 sem mudar nada quando o ADMIN envia justificativa curta', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Admin justificativa curta');
      const before = await monthlyTotal(authorId);

      // Act
      const res = await request(ctx.server)
        .patch(`/api/ideas/${created.idea.id}/status`)
        .set(bearer(adminToken))
        .send({ status: 'APPROVED_FOR_EVALUATION', justification: '  curta  ' })
        .expect(400);

      // Assert
      expect(res.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'justification' }],
      });
      expect(await unchangedState(created.idea.id)).toEqual({
        status: 'SUBMITTED',
        events: 1,
        audits: 0,
      });
      expect(await monthlyTotal(authorId)).toBe(before);
    });

    it('deve pontuar o autor e gravar IDEA_STATUS_CHANGE quando o ADMIN avança a ideia com justificativa', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Ideia aprovada pelo admin');
      const before = await monthlyTotal(authorId);

      // Act
      const res = await request(ctx.server)
        .patch(`/api/ideas/${created.idea.id}/status`)
        .set(bearer(adminToken))
        .send({
          status: 'APPROVED_FOR_EVALUATION',
          justification: '  Aprovada pelo comitê de inovação.  ',
        })
        .expect(200);

      // Assert
      expect(res.body.scoreEvent).toMatchObject({
        eventType: 'IDEA_APPROVED',
        points: 50,
        userId: authorId,
      });
      expect(await monthlyTotal(authorId)).toBe(before + 50);
      const audits = await ctx.prisma.auditLog.findMany({
        where: { targetType: 'IDEA', targetId: created.idea.id },
      });
      expect(audits).toHaveLength(1);
      expect(audits[0]).toMatchObject({
        actorId: SEED.adminId,
        action: 'IDEA_STATUS_CHANGE',
        targetType: 'IDEA',
        targetId: created.idea.id,
        justification: 'Aprovada pelo comitê de inovação.',
        payload: {
          from: 'SUBMITTED',
          to: 'APPROVED_FOR_EVALUATION',
          authorId,
          scoreEventId: res.body.scoreEvent.id,
        },
      });
    });

    it('deve listar a mudança do ADMIN em GET /api/admin/audit-logs quando filtrada por IDEA_STATUS_CHANGE', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Ideia rejeitada pelo admin');
      await request(ctx.server)
        .patch(`/api/ideas/${created.idea.id}/status`)
        .set(bearer(adminToken))
        .send({ status: 'REJECTED', justification: 'Fora do escopo do programa.' })
        .expect(200);

      // Act
      const res = await request(ctx.server)
        .get(
          `/api/admin/audit-logs?action=IDEA_STATUS_CHANGE&targetType=IDEA&targetId=${created.idea.id}`,
        )
        .set(bearer(adminToken))
        .expect(200);

      // Assert
      expect(res.body.items).toEqual([
        expect.objectContaining({
          action: 'IDEA_STATUS_CHANGE',
          payload: {
            from: 'SUBMITTED',
            to: 'REJECTED',
            authorId,
            scoreEventId: null,
          },
        }),
      ]);
    });

    it('deve responder 422 ADMIN_NOT_SCORABLE sem criar ideia nem evento quando o ADMIN envia uma ideia', async () => {
      // Arrange
      const [ideas, events] = await Promise.all([
        ctx.prisma.idea.count(),
        ctx.prisma.scoreEvent.count(),
      ]);

      // Act
      const res = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(adminToken))
        .send({
          title: 'Ideia do administrador',
          description: 'Administradores não participam do ranking.',
        })
        .expect(422);

      // Assert
      expect(res.body.code).toBe('ADMIN_NOT_SCORABLE');
      expect(await ctx.prisma.idea.count()).toBe(ideas);
      expect(await ctx.prisma.scoreEvent.count()).toBe(events);
    });

    it('deve devolver allowedTransitions por ideia quando a auto-avaliação está ligada', async () => {
      // Arrange
      const created = await createIdea(authorToken, 'Ideia com transições');

      // Act
      const res = await request(ctx.server)
        .get('/api/ideas/mine')
        .set(bearer(authorToken))
        .expect(200);

      // Assert
      const items = res.body as {
        id: number;
        status: string;
        allowedTransitions: string[];
      }[];
      expect(items.find((i) => i.id === created.idea.id)).toMatchObject({
        allowedTransitions: ['APPROVED_FOR_EVALUATION', 'REJECTED'],
      });
      for (const item of items) {
        if (item.status === 'IMPLEMENTED' || item.status === 'REJECTED') {
          expect(item.allowedTransitions).toEqual([]);
        }
      }
    });

    it('deve listar só as ideias do usuário, mais recentes primeiro, com os pontos do ledger por ideia', async () => {
      // Arrange
      const approved = await createIdea(authorToken, 'Ideia mine aprovada');
      await request(ctx.server)
        .patch(`/api/ideas/${approved.idea.id}/status`)
        .set(bearer(authorToken))
        .send({ status: 'APPROVED_FOR_EVALUATION' })
        .expect(200);
      const latest = await createIdea(authorToken, 'Ideia mine mais recente');

      // Act
      const res = await request(ctx.server)
        .get('/api/ideas/mine')
        .set(bearer(authorToken))
        .expect(200);

      // Assert
      const items = res.body as {
        id: number;
        status: string;
        points: number;
        submittedAt: string;
      }[];
      expect(items).toHaveLength(
        await ctx.prisma.idea.count({ where: { authorId } }),
      );
      expect(items[0]).toMatchObject({
        id: latest.idea.id,
        status: 'SUBMITTED',
        points: 10,
      });
      expect(items.find((i) => i.id === approved.idea.id)).toMatchObject({
        status: 'APPROVED_FOR_EVALUATION',
        points: 60,
      });
      const dates = items.map((i) => Date.parse(i.submittedAt));
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
      expect(items[0]).not.toHaveProperty('authorId');
    });
  });
});
