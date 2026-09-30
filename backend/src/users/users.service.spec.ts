import { ForbiddenError, ResourceNotFoundError } from '../common/errors/domain-errors';
import type { UsersRepository } from './users.repository';
import { UsersService } from './users.service';
import type { HistoryEvent } from './users.types';

const PROFILE = {
  id: 5,
  name: 'Rafael Castro',
  department: 'Recursos Humanos',
  role: 'USER' as const,
};

function historyEvent(overrides: Partial<HistoryEvent> = {}): HistoryEvent {
  return {
    id: 251,
    eventType: 'IDEA_SUBMITTED',
    points: 10,
    occurredAt: new Date('2026-08-30T13:44:00.000Z'),
    ideaId: 139,
    ideaTitle: 'Ideia',
    justification: null,
    reversedEventId: null,
    reversedByEventId: null,
    ...overrides,
  };
}

describe('UsersService', () => {
  let repository: jest.Mocked<
    Pick<UsersRepository, 'findProfile' | 'findMonthlyTotals' | 'findEventsPage'>
  >;
  let service: UsersService;

  beforeEach(() => {
    repository = {
      findProfile: jest.fn().mockResolvedValue(PROFILE),
      findMonthlyTotals: jest.fn().mockResolvedValue([
        { year: 2026, month: 9, points: 565 },
        { year: 2026, month: 8, points: -20 },
      ]),
      findEventsPage: jest
        .fn()
        .mockResolvedValue({ items: [historyEvent()], total: 41 }),
    };
    service = new UsersService(repository as unknown as UsersRepository);
  });

  it('deve devolver totais mensais, total geral e eventos paginados quando o usuário consulta o próprio histórico', async () => {
    // Act
    const result = await service.getHistory(
      { userId: 5, page: 2, pageSize: 20 },
      { id: 5, role: 'USER' },
    );

    // Assert
    expect(result).toEqual({
      user: { id: 5, name: 'Rafael Castro', department: 'Recursos Humanos' },
      totalPoints: 545,
      monthlyTotals: [
        { year: 2026, month: 9, points: 565 },
        { year: 2026, month: 8, points: -20 },
      ],
      events: {
        items: [historyEvent()],
        page: 2,
        pageSize: 20,
        total: 41,
        totalPages: 3,
      },
    });
    expect(repository.findEventsPage).toHaveBeenCalledWith(5, 20, 20);
  });

  it('não deve expor e-mail nem papel quando devolve o perfil', async () => {
    const result = await service.getHistory({ userId: 5 }, { id: 5, role: 'USER' });

    expect(Object.keys(result.user).sort()).toEqual(['department', 'id', 'name']);
  });

  it('deve usar página 1 com 20 itens quando a paginação não é informada', async () => {
    await service.getHistory({ userId: 5 }, { id: 5, role: 'USER' });

    expect(repository.findEventsPage).toHaveBeenCalledWith(5, 0, 20);
  });

  it('deve permitir quando um ADMIN consulta o histórico de outro usuário', async () => {
    const result = await service.getHistory({ userId: 5 }, { id: 31, role: 'ADMIN' });

    expect(result.user.id).toBe(5);
  });

  it('deve lançar 403 sem consultar o banco quando um usuário comum consulta outro usuário', async () => {
    // Act
    const act = service.getHistory({ userId: 6 }, { id: 5, role: 'USER' });

    // Assert
    await expect(act).rejects.toBeInstanceOf(ForbiddenError);
    await expect(act).rejects.toMatchObject({ code: 'FORBIDDEN_HISTORY' });
    expect(repository.findProfile).not.toHaveBeenCalled();
  });

  it('deve lançar 404 quando o ADMIN consulta um usuário inexistente', async () => {
    repository.findProfile.mockResolvedValue(null);

    const act = service.getHistory({ userId: 999 }, { id: 31, role: 'ADMIN' });

    await expect(act).rejects.toBeInstanceOf(ResourceNotFoundError);
    await expect(act).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('deve devolver listas vazias e total zero quando o usuário não tem pontuação', async () => {
    repository.findMonthlyTotals.mockResolvedValue([]);
    repository.findEventsPage.mockResolvedValue({ items: [], total: 0 });

    const result = await service.getHistory({ userId: 5 }, { id: 5, role: 'USER' });

    expect(result.totalPoints).toBe(0);
    expect(result.monthlyTotals).toEqual([]);
    expect(result.events).toMatchObject({ items: [], total: 0, totalPages: 0 });
  });
});
