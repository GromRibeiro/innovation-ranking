import type { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { UsersRepository } from './users.repository';

function fakeClient() {
  return {
    user: { findUnique: jest.fn() },
    userMonthlyScore: { findMany: jest.fn() },
    scoreEvent: { findMany: jest.fn(), count: jest.fn() },
  };
}

describe('UsersRepository', () => {
  let prisma: ReturnType<typeof fakeClient>;
  let repository: UsersRepository;

  beforeEach(() => {
    prisma = fakeClient();
    repository = new UsersRepository(prisma as unknown as PrismaService);
  });

  it('deve buscar o perfil sem e-mail quando carrega um usuário', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await repository.findProfile(5);

    const { select } = prisma.user.findUnique.mock.calls[0][0];
    expect(select).toEqual({ id: true, name: true, department: true, role: true });
  });

  it('deve usar a transação recebida quando uma é informada', async () => {
    const tx = fakeClient();
    tx.user.findUnique.mockResolvedValue(null);

    await repository.findProfile(5, tx as unknown as TransactionContext);

    expect(tx.user.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('deve mapear totalPoints para points em ordem decrescente de mês quando lista os totais mensais', async () => {
    // Arrange
    prisma.userMonthlyScore.findMany.mockResolvedValue([
      { year: 2026, month: 9, totalPoints: 565 },
    ]);

    // Act
    const result = await repository.findMonthlyTotals(5);

    // Assert
    expect(result).toEqual([{ year: 2026, month: 9, points: 565 }]);
    expect(prisma.userMonthlyScore.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 5 },
        orderBy: [{ year: 'desc' }, { month: 'desc' }],
      }),
    );
  });

  it('deve paginar os eventos do usuário por occurred_at DESC e achatar ideia e estorno quando lista o histórico', async () => {
    // Arrange
    const occurredAt = new Date('2026-08-30T13:44:00.000Z');
    prisma.scoreEvent.findMany.mockResolvedValue([
      {
        id: 251,
        eventType: 'IDEA_SUBMITTED',
        points: 10,
        occurredAt,
        ideaId: 139,
        justification: null,
        reversedEventId: null,
        idea: { title: 'Ideia X' },
        reversal: { id: 303 },
      },
      {
        id: 302,
        eventType: 'MANUAL_ADJUSTMENT',
        points: -25,
        occurredAt,
        ideaId: null,
        justification: 'Correção de pontos',
        reversedEventId: null,
        idea: null,
        reversal: null,
      },
    ]);
    prisma.scoreEvent.count.mockResolvedValue(38);

    // Act
    const result = await repository.findEventsPage(5, 20, 10);

    // Assert
    expect(result.total).toBe(38);
    expect(result.items[0]).toEqual({
      id: 251,
      eventType: 'IDEA_SUBMITTED',
      points: 10,
      occurredAt,
      ideaId: 139,
      justification: null,
      reversedEventId: null,
      ideaTitle: 'Ideia X',
      reversedByEventId: 303,
    });
    expect(result.items[1]).toMatchObject({ ideaTitle: null, reversedByEventId: null });
    expect(prisma.scoreEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 5 },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip: 20,
        take: 10,
      }),
    );
    expect(prisma.scoreEvent.count).toHaveBeenCalledWith({ where: { userId: 5 } });
  });
});
