/**
 * E2E da justificativa obrigatória (mínimo 10 caracteres após trim) nas três
 * ações de admin — ajuste, estorno e alteração de peso — e do controle de
 * acesso nas rotas de admin não cobertas em admin.e2e-spec.ts.
 * Toda recusa (400) não pode gravar evento, auditoria nem alterar regra.
 */
import request from 'supertest';
import { SEED, bearer, createE2eApp, loginAs, type E2eContext } from './e2e-app';

const VALID = 'Justificativa válida do teste';

describe('Justificativa obrigatória nas ações de admin (e2e)', () => {
  let ctx: E2eContext;
  let adminToken: string;
  let userToken: string;
  let userId: number;

  async function counts(): Promise<{ events: number; audits: number }> {
    return {
      events: await ctx.prisma.scoreEvent.count(),
      audits: await ctx.prisma.auditLog.count(),
    };
  }

  beforeAll(async () => {
    ctx = await createE2eApp();
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
    });
    userId = user.id;
    adminToken = await loginAs(ctx.server, SEED.adminId);
    userToken = await loginAs(ctx.server, userId);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('ajuste manual', () => {
    it.each([
      ['só com espaços', '            '],
      ['com 9 caracteres após trim', '   123456789   '],
    ])(
      'deve responder 400 sem gravar evento nem auditoria quando a justificativa está %s',
      async (_label, justification) => {
        // Arrange
        const before = await counts();

        // Act
        const res = await request(ctx.server)
          .post(`/api/admin/users/${userId}/adjustments`)
          .set(bearer(adminToken))
          .send({ points: 10, justification })
          .expect(400);

        // Assert
        expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR' });
        expect(res.body.details).toEqual([expect.objectContaining({ field: 'justification' })]);
        expect(await counts()).toEqual(before);
      },
    );

    it('deve aceitar e gravar sem espaços quando a justificativa tem exatamente 10 caracteres após trim', async () => {
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 1, justification: '  1234567890  ' })
        .expect(201);

      expect(res.body.event).toMatchObject({ points: 1, justification: '1234567890' });
      const audit = await ctx.prisma.auditLog.findUniqueOrThrow({
        where: { id: res.body.auditLogId as number },
      });
      expect(audit.justification).toBe('1234567890');
    });
  });

  describe('estorno', () => {
    let eventId: number;

    beforeAll(async () => {
      const res = await request(ctx.server)
        .post(`/api/admin/users/${userId}/adjustments`)
        .set(bearer(adminToken))
        .send({ points: 9, justification: VALID })
        .expect(201);
      eventId = res.body.event.id as number;
    });

    it.each([
      ['ausente', undefined],
      ['curta', 'engano'],
    ])(
      'deve responder 400 sem estornar quando a justificativa está %s',
      async (_label, justification) => {
        // Arrange
        const before = await counts();

        // Act
        const res = await request(ctx.server)
          .post(`/api/admin/events/${eventId}/revert`)
          .set(bearer(adminToken))
          .send(justification === undefined ? {} : { justification })
          .expect(400);

        // Assert
        expect(res.body.details).toEqual([expect.objectContaining({ field: 'justification' })]);
        expect(await counts()).toEqual(before);
        expect(await ctx.prisma.scoreEvent.count({ where: { reversedEventId: eventId } })).toBe(0);
      },
    );

    it('deve continuar permitindo o estorno quando as tentativas anteriores foram recusadas por justificativa', async () => {
      const res = await request(ctx.server)
        .post(`/api/admin/events/${eventId}/revert`)
        .set(bearer(adminToken))
        .send({ justification: VALID })
        .expect(201);

      expect(res.body.event).toMatchObject({ eventType: 'REVERSAL', points: -9, reversedEventId: eventId });
    });
  });

  describe('alteração de peso', () => {
    it('deve responder 400 sem alterar a regra nem auditar quando a justificativa é curta', async () => {
      // Arrange
      const ruleBefore = await ctx.prisma.scoringRule.findUniqueOrThrow({
        where: { eventType: 'IDEA_APPROVED' },
      });
      const auditsBefore = await ctx.prisma.auditLog.count();

      // Act
      const res = await request(ctx.server)
        .put('/api/admin/scoring-rules/IDEA_APPROVED')
        .set(bearer(adminToken))
        .send({ points: 75, justification: 'curta' })
        .expect(400);

      // Assert
      expect(res.body.details).toEqual([expect.objectContaining({ field: 'justification' })]);
      const ruleAfter = await ctx.prisma.scoringRule.findUniqueOrThrow({
        where: { eventType: 'IDEA_APPROVED' },
      });
      expect(ruleAfter.points).toBe(ruleBefore.points);
      expect(ruleAfter.updatedAt).toEqual(ruleBefore.updatedAt);
      expect(await ctx.prisma.auditLog.count()).toBe(auditsBefore);
    });
  });

  describe('controle de acesso', () => {
    it('deve responder 403 para usuário comum quando lista a auditoria', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/audit-logs')
        .set(bearer(userToken))
        .expect(403);

      expect(res.body.code).toBe('FORBIDDEN_ROLE');
    });

    it('deve responder 403 sem alterar o peso quando um usuário comum tenta mudar a regra', async () => {
      // Arrange
      const before = await ctx.prisma.scoringRule.findUniqueOrThrow({
        where: { eventType: 'IDEA_SUBMITTED' },
      });

      // Act
      const res = await request(ctx.server)
        .put('/api/admin/scoring-rules/IDEA_SUBMITTED')
        .set(bearer(userToken))
        .send({ points: 99, justification: VALID })
        .expect(403);

      // Assert
      expect(res.body.code).toBe('FORBIDDEN_ROLE');
      const after = await ctx.prisma.scoringRule.findUniqueOrThrow({
        where: { eventType: 'IDEA_SUBMITTED' },
      });
      expect(after.points).toBe(before.points);
    });

    it('deve responder 200 para ADMIN quando lista a auditoria', async () => {
      const res = await request(ctx.server)
        .get('/api/admin/audit-logs')
        .set(bearer(adminToken))
        .expect(200);

      expect(Array.isArray(res.body.items)).toBe(true);
      expect(res.body.items.length).toBeGreaterThan(0);
    });
  });
});
