/**
 * E2E com IDEA_SELF_REVIEW desligada (padrão seguro fora da demo): somente o
 * ADMIN avança ideias, com justificativa e auditoria. O provider IDEAS_CONFIG
 * é sobrescrito (setup-env.ts liga a flag para as demais suítes).
 */
import request from 'supertest';
import { IDEAS_CONFIG } from '../src/ideas/ideas.config';
import {
  SEED,
  bearer,
  createE2eApp,
  loginAs,
  type E2eContext,
} from './e2e-app';

describe('Ideias com auto-avaliação desligada (e2e)', () => {
  let ctx: E2eContext;
  let authorId: number;
  let authorToken: string;
  let adminToken: string;

  async function createIdea(title: string): Promise<number> {
    const res = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(authorToken))
      .send({ title, description: 'Ideia criada com a auto-avaliação desligada.' })
      .expect(201);
    return (res.body as { idea: { id: number } }).idea.id;
  }

  beforeAll(async () => {
    ctx = await createE2eApp((builder) =>
      builder.overrideProvider(IDEAS_CONFIG).useValue({ selfReview: false }),
    );
    const author = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'desc' },
    });
    authorId = author.id;
    authorToken = await loginAs(ctx.server, authorId);
    adminToken = await loginAs(ctx.server, SEED.adminId);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('deve responder 403 SELF_REVIEW_DISABLED sem mudar status nem pontuar quando o autor avança a própria ideia', async () => {
    // Arrange
    const ideaId = await createIdea('Auto-avaliação desligada');
    const eventsBefore = await ctx.prisma.scoreEvent.count({ where: { ideaId } });

    // Act
    const res = await request(ctx.server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(authorToken))
      .send({ status: 'APPROVED_FOR_EVALUATION' })
      .expect(403);

    // Assert
    expect(res.body).toMatchObject({
      statusCode: 403,
      code: 'SELF_REVIEW_DISABLED',
    });
    const idea = await ctx.prisma.idea.findUniqueOrThrow({ where: { id: ideaId } });
    expect(idea.status).toBe('SUBMITTED');
    expect(await ctx.prisma.scoreEvent.count({ where: { ideaId } })).toBe(
      eventsBefore,
    );
  });

  it('deve responder 200 e auditar quando o ADMIN avança a ideia com justificativa', async () => {
    // Arrange
    const ideaId = await createIdea('Aprovada pelo admin (flag off)');

    // Act
    const res = await request(ctx.server)
      .patch(`/api/ideas/${ideaId}/status`)
      .set(bearer(adminToken))
      .send({
        status: 'APPROVED_FOR_EVALUATION',
        justification: 'Aprovada pelo comitê de inovação.',
      })
      .expect(200);

    // Assert
    expect(res.body.scoreEvent).toMatchObject({
      eventType: 'IDEA_APPROVED',
      points: 50,
      userId: authorId,
    });
    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { targetType: 'IDEA', targetId: ideaId },
    });
    expect(audit).toMatchObject({
      action: 'IDEA_STATUS_CHANGE',
      actorId: SEED.adminId,
      payload: {
        from: 'SUBMITTED',
        to: 'APPROVED_FOR_EVALUATION',
        authorId,
        scoreEventId: res.body.scoreEvent.id,
      },
    });
  });

  it('deve devolver allowedTransitions vazio em todas as ideias quando a auto-avaliação está desligada', async () => {
    // Arrange
    await createIdea('Sem transições para o autor');

    // Act
    const res = await request(ctx.server)
      .get('/api/ideas/mine')
      .set(bearer(authorToken))
      .expect(200);

    // Assert
    const items = res.body as { allowedTransitions: string[] }[];
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.allowedTransitions.length === 0)).toBe(true);
  });
});
