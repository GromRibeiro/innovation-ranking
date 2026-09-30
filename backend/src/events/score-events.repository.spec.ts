import type { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { ScoreEventsRepository } from './score-events.repository';

const OCCURRED_AT = new Date('2026-09-10T10:00:00.000Z');
const RECORDED_AT = new Date('2026-09-29T12:00:00.000Z');

function fakeClient() {
  return {
    idea: { findUnique: jest.fn() },
    scoreEvent: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
}

type FakeClient = ReturnType<typeof fakeClient>;

/** Junta o SQL de um tagged template para inspeção. */
function sqlOf(mock: jest.Mock): string {
  const [strings] = mock.mock.calls[0] as [TemplateStringsArray];
  return strings.join('?').replace(/\s+/g, ' ');
}

function valuesOf(mock: jest.Mock): unknown[] {
  return (mock.mock.calls[0] as unknown[]).slice(1);
}

describe('ScoreEventsRepository', () => {
  let prisma: FakeClient;
  let tx: FakeClient;
  let repository: ScoreEventsRepository;

  beforeEach(() => {
    prisma = fakeClient();
    tx = fakeClient();
    repository = new ScoreEventsRepository(prisma as unknown as PrismaService);
  });

  it('deve buscar a ideia pelo id sem campos de texto quando carrega a ideia para o evento', async () => {
    // Arrange
    const idea = { id: 1, authorId: 2 };
    prisma.idea.findUnique.mockResolvedValue(idea);

    // Act
    const result = await repository.findIdeaForEvent(1);

    // Assert
    expect(result).toBe(idea);
    const args = prisma.idea.findUnique.mock.calls[0][0];
    expect(args.where).toEqual({ id: 1 });
    expect(args.select).not.toHaveProperty('title');
    expect(args.select).not.toHaveProperty('description');
  });

  it('deve filtrar apenas eventos automáticos da ideia na transação quando lista eventos existentes', async () => {
    tx.scoreEvent.findMany.mockResolvedValue([]);

    await repository.findAutomaticEventsByIdea(
      42,
      tx as unknown as TransactionContext,
    );

    expect(tx.scoreEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ideaId: 42,
          eventType: {
            in: ['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'],
          },
        },
      }),
    );
  });

  it('deve usar INSERT ... ON CONFLICT DO NOTHING no índice parcial quando insere evento automático', async () => {
    // Arrange
    tx.$queryRaw.mockResolvedValue([]);

    // Act
    await repository.insertAutomaticEventIfAbsent(
      tx as unknown as TransactionContext,
      {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        points: 10,
        occurredAt: OCCURRED_AT,
        recordedAt: RECORDED_AT,
      },
    );

    // Assert
    const sql = sqlOf(tx.$queryRaw);
    expect(sql).toContain('INSERT INTO "score_events"');
    expect(sql).toContain('ON CONFLICT ("idea_id", "event_type")');
    expect(sql).toContain('DO NOTHING');
    expect(sql).not.toMatch(/UPDATE|DELETE/);
    expect(valuesOf(tx.$queryRaw)).toEqual([
      7,
      42,
      'IDEA_SUBMITTED',
      10,
      OCCURRED_AT,
      RECORDED_AT,
    ]);
  });

  it('deve mapear a linha retornada para o registro quando o evento é inserido', async () => {
    tx.$queryRaw.mockResolvedValue([
      {
        id: 5,
        user_id: 7,
        idea_id: 42,
        event_type: 'IDEA_SUBMITTED',
        points: 10,
        occurred_at: OCCURRED_AT.toISOString(),
        created_at: RECORDED_AT,
      },
    ]);

    const result = await repository.insertAutomaticEventIfAbsent(
      tx as unknown as TransactionContext,
      {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        points: 10,
        occurredAt: OCCURRED_AT,
        recordedAt: RECORDED_AT,
      },
    );

    expect(result).toEqual({
      id: 5,
      userId: 7,
      ideaId: 42,
      eventType: 'IDEA_SUBMITTED',
      points: 10,
      occurredAt: OCCURRED_AT,
      createdAt: RECORDED_AT,
    });
  });

  it('deve devolver null quando o INSERT conflita com evento existente', async () => {
    tx.$queryRaw.mockResolvedValue([]);

    const result = await repository.insertAutomaticEventIfAbsent(
      tx as unknown as TransactionContext,
      {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        points: 10,
        occurredAt: OCCURRED_AT,
        recordedAt: RECORDED_AT,
      },
    );

    expect(result).toBeNull();
  });

  it('deve fazer upsert incremental atômico no agregado mensal quando incrementa a pontuação', async () => {
    // Arrange
    tx.$executeRaw.mockResolvedValue(1);

    // Act
    await repository.incrementMonthlyScore(
      tx as unknown as TransactionContext,
      {
        userId: 7,
        year: 2026,
        month: 9,
        points: -15,
        recordedAt: RECORDED_AT,
      },
    );

    // Assert
    const sql = sqlOf(tx.$executeRaw);
    expect(sql).toContain('INSERT INTO "user_monthly_scores"');
    expect(sql).toContain('ON CONFLICT ("user_id", "year", "month")');
    expect(sql).toContain(
      '"total_points" = "user_monthly_scores"."total_points" + EXCLUDED."total_points"',
    );
    expect(valuesOf(tx.$executeRaw)).toEqual([7, 2026, 9, -15, RECORDED_AT]);
  });

  it('deve devolver o evento com o id do estorno achatado quando busca evento para estorno', async () => {
    // Arrange
    tx.scoreEvent.findUnique.mockResolvedValue({
      id: 251,
      userId: 5,
      points: 10,
      reversal: { id: 303 },
    });

    // Act
    const result = await repository.findEventWithReversal(
      251,
      tx as unknown as TransactionContext,
    );

    // Assert
    expect(result).toEqual({ id: 251, userId: 5, points: 10, reversalEventId: 303 });
    expect(tx.scoreEvent.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 251 },
        select: expect.objectContaining({ reversal: { select: { id: true } } }),
      }),
    );
  });

  it('deve devolver reversalEventId null quando o evento não foi estornado', async () => {
    prisma.scoreEvent.findUnique.mockResolvedValue({ id: 1, reversal: null });

    const result = await repository.findEventWithReversal(1);

    expect(result).toEqual({ id: 1, reversalEventId: null });
  });

  it('deve devolver null quando o evento não existe', async () => {
    prisma.scoreEvent.findUnique.mockResolvedValue(null);

    await expect(repository.findEventWithReversal(9)).resolves.toBeNull();
  });

  it('deve inserir o evento manual com justificativa, autor e referência quando registra ajuste ou estorno', async () => {
    // Arrange
    const created = { id: 303 };
    tx.scoreEvent.create.mockResolvedValue(created);

    // Act
    const result = await repository.insertManualEvent(
      tx as unknown as TransactionContext,
      {
        userId: 5,
        ideaId: 139,
        eventType: 'REVERSAL',
        points: -10,
        occurredAt: OCCURRED_AT,
        justification: 'Ideia duplicada no sistema',
        createdById: 31,
        reversedEventId: 251,
        recordedAt: RECORDED_AT,
      },
    );

    // Assert
    expect(result).toBe(created);
    expect(tx.scoreEvent.create).toHaveBeenCalledWith({
      data: {
        userId: 5,
        ideaId: 139,
        eventType: 'REVERSAL',
        points: -10,
        occurredAt: OCCURRED_AT,
        justification: 'Ideia duplicada no sistema',
        createdById: 31,
        reversedEventId: 251,
        createdAt: RECORDED_AT,
      },
      select: expect.objectContaining({
        justification: true,
        createdById: true,
        reversedEventId: true,
      }),
    });
  });
});
