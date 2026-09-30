/**
 * E2E da área administrativa e do controle de acesso (banco isolado + seed).
 */
import request from 'supertest';
import {
  SEED,
  bearer,
  createE2eApp,
  loginAs,
  type E2eContext,
} from './e2e-app';

const JUSTIFICATION = 'Correção de pontos lançados em duplicidade';

describe('Admin e controle de acesso (e2e)', () => {
  let ctx: E2eContext;
  let adminToken: string;
  let userToken: string;
  let userId: number;

  async function currentMonthTotal(id: number): Promise<number> {
    const now = new Date();
    const row = await ctx.prisma.userMonthlyScore.findUnique({
      where: {
        userId_year_month: {
          userId: id,
          year: now.getUTCFullYear(),
          month: now.getUTCMonth() + 1,
        },
      },
    });
    return row?.totalPoints ?? 0;
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'desc' },
    });
    userId = user.id;
    adminToken = await loginAs(ctx.server, SEED.adminId);
    userToken = await loginAs(ctx.server, userId);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('autenticação', () => {
    it('deve devolver token e usuário sem e-mail quando o login é de um usuário do seed', async () => {
      const res = await request(ctx.server)
        .post('/api/auth/login')
        .send({ userId: SEED.adminId })
        .expect(200);

      expect(res.body).toMatchObject({
        tokenType: 'Bearer',
        user: { id: SEED.adminId, role: 'ADMIN' },
      });
      expect(res.body.user).not.toHaveProperty('email');
    });

    it('deve responder 401 quando o usuário do login não existe', async () => {
      const res = await request(ctx.server)
        .post('/api/auth/login')
        .send({ userId: 999_999 })
        .expect(401);

      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('acesso a /api/admin', () => {
    it.each([
      ['get', '/api/admin/scoring-rules'],
      ['get', '/api/admin/audit-logs'],
      ['get', '/api/admin/users'],
      ['post', '/api/admin/users/1/adjustments'],
      ['post', '/api/admin/events/1/revert'],
      ['put', '/api/admin/scoring-rules/IDEA_SUBMITTED'],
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

    it.each([
      ['get', '/api/admin/scoring-rules'],
      ['get', '/api/admin/users'],
      ['post', '/api/admin/users/1/adjustments'],
      ['post', '/api/admin/events/1/revert'],
    ] as const)(
      'deve responder 403 para usuário comum em %s %s',
      async (method, path) => {
        const res = await request(ctx.server)
          [method](path)
          .set(bearer(userToken))
          .send({ points: 10, justification: JUSTIFICATION })
          .expect(403);

        expect(res.body.code).toBe('FORBIDDEN_ROLE');
      },
    );

    it('deve responder 401 quando o token é inválido', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/scoring-rules')
        .set(bearer('abc.def.ghi'))
        .expect(401);

      expect(res.body.code).toBe('INVALID_TOKEN');
    });

    it('deve responder 200 para ADMIN quando lista as regras', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/scoring-rules')
        .set(bearer(adminToken))
        .expect(200);

      expect(
        (res.body as { eventType: string }[]).map((r) => r.eventType),
      ).toEqual(['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED']);
    });
  });

  describe('login mock: GET /api/auth/users', () => {
    it('deve listar todos os usuários sem token, sem e-mail e ordenados por nome em pt-BR', async () => {
      // Act
      const res = await request(ctx.server).get('/api/auth/users').expect(200);

      // Assert
      const users = res.body as Record<string, unknown>[];
      expect(users).toHaveLength(await ctx.prisma.user.count());
      expect(Object.keys(users[0]).sort()).toEqual([
        'department',
        'id',
        'name',
        'role',
      ]);
      const names = users.map((u) => u.name as string);
      expect(names).toEqual(
        [...names].sort(new Intl.Collator('pt-BR').compare),
      );
      expect(users).toContainEqual(
        expect.objectContaining({ id: SEED.adminId, role: 'ADMIN' }),
      );
    });
  });

  describe('GET /api/admin/users', () => {
    interface AdminUserBody {
      id: number;
      name: string;
      email: string;
      department: string;
      role: string;
      totalPoints: number;
    }

    it('deve paginar por nome em pt-BR com e-mail e total de pontos do agregado quando o admin lista', async () => {
      // Act
      const res = await request(ctx.server)
        .get('/api/admin/users?page=1&pageSize=5')
        .set(bearer(adminToken))
        .expect(200);

      // Assert
      const total = await ctx.prisma.user.count();
      expect(res.body).toMatchObject({
        page: 1,
        pageSize: 5,
        total,
        totalPages: Math.ceil(total / 5),
      });
      const items = res.body.items as AdminUserBody[];
      expect(items).toHaveLength(5);
      const names = items.map((u) => u.name);
      expect(names).toEqual(
        [...names].sort(new Intl.Collator('pt-BR').compare),
      );
      const first = items[0];
      const aggregate = await ctx.prisma.userMonthlyScore.aggregate({
        where: { userId: first.id },
        _sum: { totalPoints: true },
      });
      expect(first.totalPoints).toBe(aggregate._sum.totalPoints ?? 0);
      expect(first.email).toMatch(/@/);
    });

    it('deve encontrar o usuário ignorando maiúsculas e acentos quando busca por nome', async () => {
      // Arrange
      const target = await ctx.prisma.user.findFirstOrThrow({
        where: { name: { contains: 'é' } },
      });
      const accentless = target.name
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toUpperCase();

      // Act
      const res = await request(ctx.server)
        .get('/api/admin/users')
        .query({ search: accentless })
        .set(bearer(adminToken))
        .expect(200);

      // Assert
      expect((res.body.items as AdminUserBody[]).map((u) => u.id)).toContain(
        target.id,
      );
    });

    it('deve filtrar por departamento e por e-mail quando o termo corresponde a eles', async () => {
      // Arrange
      const target = await ctx.prisma.user.findFirstOrThrow({
        where: { role: 'USER' },
        orderBy: { id: 'asc' },
      });

      // Act
      const byDepartment = await request(ctx.server)
        .get('/api/admin/users')
        .query({ search: target.department.toLowerCase(), pageSize: 100 })
        .set(bearer(adminToken))
        .expect(200);
      const byEmail = await request(ctx.server)
        .get('/api/admin/users')
        .query({ search: target.email.toUpperCase() })
        .set(bearer(adminToken))
        .expect(200);

      // Assert
      const departmentItems = byDepartment.body.items as AdminUserBody[];
      expect(departmentItems.map((u) => u.id)).toContain(target.id);
      expect(
        departmentItems.every((u) => u.department === target.department),
      ).toBe(true);
      expect((byEmail.body.items as AdminUserBody[]).map((u) => u.id)).toEqual([
        target.id,
      ]);
    });

    it('deve devolver página vazia quando nenhum usuário corresponde à busca', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/users?search=%25zzz_inexistente')
        .set(bearer(adminToken))
        .expect(200);

      expect(res.body).toMatchObject({ items: [], total: 0, totalPages: 0 });
    });

    it('deve responder 400 quando pageSize passa do limite', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/users?pageSize=101')
        .set(bearer(adminToken))
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('histórico do usuário', () => {
    it('deve responder 200 quando o usuário consulta o próprio histórico', async () => {
      const res = await request(ctx.server)
        .get(`/api/users/${userId}/history`)
        .set(bearer(userToken))
        .expect(200);

      expect(res.body.user.id).toBe(userId);
    });

    it('deve responder 403 quando o usuário comum consulta outro usuário', async () => {
      const res = await request(ctx.server)
        .get('/api/users/1/history')
        .set(bearer(userToken))
        .expect(403);

      expect(res.body.code).toBe('FORBIDDEN_HISTORY');
    });

    it('deve responder 404 quando o ADMIN consulta usuário inexistente', async () => {
      const res = await request(ctx.server)
        .get('/api/users/999999/history')
        .set(bearer(adminToken))
        .expect(404);

      expect(res.body.code).toBe('USER_NOT_FOUND');
    });

    it('deve responder 401 sem token', async () => {
      const res = await request(ctx.server)
        .get(`/api/users/${userId}/history`)
        .expect(401);

      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
    });
  });

  describe('ajuste manual', () => {
    it('deve responder 400 sem gravar nada quando falta justificativa', async () => {
      // Arrange
      const eventsBefore = await ctx.prisma.scoreEvent.count();

      // Act
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 50 })
        .expect(400);

      // Assert
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details).toEqual([
        expect.objectContaining({ field: 'justification' }),
      ]);
      expect(await ctx.prisma.scoreEvent.count()).toBe(eventsBefore);
    });

    it('deve responder 400 quando a justificativa é curta', async () => {
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 50, justification: '  curta  ' })
        .expect(400);

      expect(res.body.details[0].field).toBe('justification');
    });

    it('deve gravar MANUAL_ADJUSTMENT, atualizar o agregado e auditar com o admin do token quando o ajuste é válido', async () => {
      // Arrange
      const before = await currentMonthTotal(userId);

      // Act
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: -15, justification: JUSTIFICATION })
        .expect(201);

      // Assert
      expect(res.body.event).toMatchObject({
        userId,
        eventType: 'MANUAL_ADJUSTMENT',
        points: -15,
        createdById: SEED.adminId,
        justification: JUSTIFICATION,
      });
      expect(await currentMonthTotal(userId)).toBe(before - 15);
      const audit = await ctx.prisma.auditLog.findUniqueOrThrow({
        where: { id: res.body.auditLogId as number },
      });
      expect(audit).toMatchObject({
        actorId: SEED.adminId,
        action: 'SCORE_ADJUSTMENT',
        targetType: 'USER',
        targetId: userId,
      });
    });

    it('deve responder 400 quando o body tenta definir o autor (actorId)', async () => {
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 5, justification: JUSTIFICATION, actorId: 1 })
        .expect(400);

      expect(res.body.details[0].field).toBe('actorId');
    });

    it('deve responder 404 quando o usuário não existe', async () => {
      const eventsBefore = await ctx.prisma.scoreEvent.count();

      const res = await request(ctx.server)
        .post('/api/admin/users/999999/adjustments')
        .set(bearer(adminToken))
        .send({ points: 5, justification: JUSTIFICATION })
        .expect(404);

      expect(res.body.code).toBe('USER_NOT_FOUND');
      expect(await ctx.prisma.scoreEvent.count()).toBe(eventsBefore);
    });
  });

  describe('estorno', () => {
    let eventId: number;

    beforeAll(async () => {
      const adjustment = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 40, justification: 'Bônus a ser estornado no teste' })
        .expect(201);
      eventId = adjustment.body.event.id as number;
    });

    it('deve gravar REVERSAL com pontos negados e zerar o efeito no agregado quando estorna', async () => {
      // Arrange
      const before = await currentMonthTotal(userId);

      // Act
      const res = await request(ctx.server)
        .post(`/api/admin/events/${eventId}/revert`)
        .set(bearer(adminToken))
        .send({ justification: 'Bônus lançado por engano no teste' })
        .expect(201);

      // Assert
      expect(res.body.event).toMatchObject({
        eventType: 'REVERSAL',
        points: -40,
        reversedEventId: eventId,
      });
      expect(await currentMonthTotal(userId)).toBe(before - 40);
      expect(
        await ctx.prisma.auditLog.count({
          where: {
            id: res.body.auditLogId as number,
            action: 'SCORE_REVERSAL',
          },
        }),
      ).toBe(1);
    });

    it('deve marcar o evento estornado e o REVERSAL no extrato quando o admin consulta o histórico', async () => {
      // Act
      const res = await request(ctx.server)
        .get(`/api/users/${userId}/history?pageSize=100`)
        .set(bearer(adminToken))
        .expect(200);

      // Assert
      const items = res.body.events.items as {
        id: number;
        eventType: string;
        reversedEventId: number | null;
        reversedByEventId: number | null;
      }[];
      const original = items.find((e) => e.id === eventId);
      const reversal = items.find((e) => e.reversedEventId === eventId);
      expect(reversal).toMatchObject({
        eventType: 'REVERSAL',
        reversedByEventId: null,
      });
      expect(original).toMatchObject({
        eventType: 'MANUAL_ADJUSTMENT',
        reversedEventId: null,
        reversedByEventId: reversal?.id,
      });
    });

    it('deve responder 409 sem alterar pontos quando o evento já foi estornado (estorno duplo)', async () => {
      // Arrange
      const before = await currentMonthTotal(userId);

      // Act
      const res = await request(ctx.server)
        .post(`/api/admin/events/${eventId}/revert`)
        .set(bearer(adminToken))
        .send({ justification: 'Tentativa de estorno duplicado' })
        .expect(409);

      // Assert
      expect(res.body.code).toBe('EVENT_ALREADY_REVERSED');
      expect(await currentMonthTotal(userId)).toBe(before);
    });

    it('deve aceitar um único estorno quando dois pedidos chegam ao mesmo tempo (corrida)', async () => {
      // Arrange
      const adjustment = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 7, justification: 'Ajuste para teste de concorrência' })
        .expect(201);
      const id = adjustment.body.event.id as number;

      // Act
      const results = await Promise.all(
        [1, 2, 3].map(() =>
          request(ctx.server)
            .post(`/api/admin/events/${id}/revert`)
            .set(bearer(adminToken))
            .send({ justification: 'Estorno concorrente no teste' }),
        ),
      );

      // Assert
      const statuses = results.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409, 409]);
      expect(
        await ctx.prisma.scoreEvent.count({ where: { reversedEventId: id } }),
      ).toBe(1);
    });

    it('deve responder 422 quando tenta estornar um estorno', async () => {
      const reversal = await ctx.prisma.scoreEvent.findUniqueOrThrow({
        where: { reversedEventId: eventId },
      });

      const res = await request(ctx.server)
        .post(`/api/admin/events/${reversal.id}/revert`)
        .set(bearer(adminToken))
        .send({ justification: 'Desfazer estorno não é permitido' })
        .expect(422);

      expect(res.body.code).toBe('CANNOT_REVERSE_REVERSAL');
    });

    it('deve responder 404 quando o evento não existe', async () => {
      const res = await request(ctx.server)
        .post('/api/admin/events/2147483647/revert')
        .set(bearer(adminToken))
        .send({ justification: JUSTIFICATION })
        .expect(404);

      expect(res.body.code).toBe('SCORE_EVENT_NOT_FOUND');
    });
  });

  describe('regras de pontuação', () => {
    afterAll(async () => {
      // Restaura o peso padrão para não afetar outras suítes.
      await ctx.prisma.scoringRule.update({
        where: { eventType: 'IDEA_SUBMITTED' },
        data: { points: 10 },
      });
    });

    it('deve aplicar o novo peso só a eventos futuros quando o admin altera a regra (snapshot)', async () => {
      // Arrange: evento antigo com o peso 10
      const author = await ctx.prisma.user.findFirstOrThrow({
        where: { role: 'USER' },
        orderBy: { id: 'asc' },
      });
      const authorToken = await loginAs(ctx.server, author.id);
      const old = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(authorToken))
        .send({
          title: 'Ideia antes da mudança de peso',
          description: 'Deve manter 10 pontos após a mudança.',
        })
        .expect(201);

      // Act
      const update = await request(ctx.server)
        .put('/api/admin/scoring-rules/IDEA_SUBMITTED')
        .set(bearer(adminToken))
        .send({
          points: 15,
          justification: 'Campanha de incentivo a novas ideias',
        })
        .expect(200);
      const fresh = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(authorToken))
        .send({
          title: 'Ideia depois da mudança de peso',
          description: 'Deve receber o peso novo de 15 pontos.',
        })
        .expect(201);

      // Assert
      expect(update.body).toMatchObject({
        previousPoints: 10,
        changed: true,
        rule: {
          eventType: 'IDEA_SUBMITTED',
          points: 15,
          updatedBy: { id: SEED.adminId },
        },
      });
      expect(fresh.body.scoreEvent.points).toBe(15);
      const oldEvent = await ctx.prisma.scoreEvent.findUniqueOrThrow({
        where: { id: old.body.scoreEvent.id as number },
      });
      expect(oldEvent.points).toBe(10);
      const audit = await ctx.prisma.auditLog.findUniqueOrThrow({
        where: { id: update.body.auditLogId as number },
      });
      expect(audit.payload).toEqual({
        eventType: 'IDEA_SUBMITTED',
        previousPoints: 10,
        newPoints: 15,
      });
    });

    it('deve responder 400 quando o tipo de evento da rota não é automático', async () => {
      const res = await request(ctx.server)
        .put('/api/admin/scoring-rules/REVERSAL')
        .set(bearer(adminToken))
        .send({ points: 5, justification: JUSTIFICATION })
        .expect(400);

      expect(res.body.code).toBe('INVALID_EVENT_TYPE');
    });

    it('deve responder 400 quando falta justificativa na alteração de peso', async () => {
      const res = await request(ctx.server)
        .put('/api/admin/scoring-rules/IDEA_SUBMITTED')
        .set(bearer(adminToken))
        .send({ points: 20 })
        .expect(400);

      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.details).toEqual([
        expect.objectContaining({ field: 'justification' }),
      ]);
    });
  });

  describe('auditoria', () => {
    it('deve listar do mais recente ao mais antigo com filtro por ação', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/audit-logs?action=SCORE_ADJUSTMENT&pageSize=5')
        .set(bearer(adminToken))
        .expect(200);

      const items = res.body.items as { action: string; createdAt: string }[];
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.action === 'SCORE_ADJUSTMENT')).toBe(true);
      const dates = items.map((i) => i.createdAt);
      expect(dates).toEqual([...dates].sort((a, b) => b.localeCompare(a)));
      expect(res.body).toMatchObject({ page: 1, pageSize: 5 });
    });

    it('deve responder 400 quando targetId vem sem targetType', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/audit-logs?targetId=5')
        .set(bearer(adminToken))
        .expect(400);

      expect(res.body.code).toBe('TARGET_TYPE_REQUIRED');
    });
  });
});
