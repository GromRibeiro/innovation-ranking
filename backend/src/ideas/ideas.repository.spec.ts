import type { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { IdeasRepository } from './ideas.repository';

const NOW = new Date('2026-09-29T12:00:00.000Z');

function fakeClient() {
  return {
    user: { findUnique: jest.fn() },
    scoreEvent: { groupBy: jest.fn() },
    idea: {
      findMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  };
}

describe('IdeasRepository', () => {
  let prisma: ReturnType<typeof fakeClient>;
  let tx: ReturnType<typeof fakeClient>;
  let repository: IdeasRepository;

  beforeEach(() => {
    prisma = fakeClient();
    tx = fakeClient();
    repository = new IdeasRepository(prisma as unknown as PrismaService);
  });

  it('deve devolver o papel do usuário quando o usuário existe', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN' });

    await expect(repository.findUserRole(7)).resolves.toBe('ADMIN');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 7 },
      select: { role: true },
    });
  });

  it('deve devolver null quando o usuário não existe', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(repository.findUserRole(7)).resolves.toBeNull();
  });

  it('deve criar a ideia como SUBMITTED na transação quando recebe os dados', async () => {
    // Arrange
    const created = { id: 1 };
    tx.idea.create.mockResolvedValue(created);

    // Act
    const result = await repository.create(
      tx as unknown as TransactionContext,
      {
        authorId: 7,
        title: 'Título',
        description: 'Descrição longa',
        submittedAt: NOW,
      },
    );

    // Assert
    expect(result).toBe(created);
    expect(tx.idea.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          authorId: 7,
          title: 'Título',
          description: 'Descrição longa',
          status: 'SUBMITTED',
          submittedAt: NOW,
          createdAt: NOW,
        },
      }),
    );
  });

  it('deve buscar a ideia pelo id quando consulta por id', async () => {
    prisma.idea.findUnique.mockResolvedValue(null);

    await expect(repository.findById(3)).resolves.toBeNull();
    expect(prisma.idea.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3 } }),
    );
  });

  it('deve atualizar condicionado ao status atual e devolver a ideia quando o status não mudou', async () => {
    // Arrange
    const updated = { id: 3, status: 'APPROVED_FOR_EVALUATION' };
    tx.idea.updateMany.mockResolvedValue({ count: 1 });
    tx.idea.findUnique.mockResolvedValue(updated);

    // Act
    const result = await repository.updateStatusIfCurrent(
      tx as unknown as TransactionContext,
      3,
      'SUBMITTED',
      { status: 'APPROVED_FOR_EVALUATION', dates: { approvedAt: NOW } },
    );

    // Assert
    expect(result).toBe(updated);
    expect(tx.idea.updateMany).toHaveBeenCalledWith({
      where: { id: 3, status: 'SUBMITTED' },
      data: { status: 'APPROVED_FOR_EVALUATION', approvedAt: NOW },
    });
  });

  it('deve devolver null sem reler quando o status foi alterado por outra operação', async () => {
    tx.idea.updateMany.mockResolvedValue({ count: 0 });

    const result = await repository.updateStatusIfCurrent(
      tx as unknown as TransactionContext,
      3,
      'SUBMITTED',
      { status: 'REJECTED', dates: { rejectedAt: NOW } },
    );

    expect(result).toBeNull();
    expect(tx.idea.findUnique).not.toHaveBeenCalled();
  });

  describe('findByAuthorWithPoints', () => {
    const idea = (id: number) => ({
      id,
      title: `Ideia ${id}`,
      description: 'Descrição da ideia',
      status: 'SUBMITTED',
      submittedAt: NOW,
      approvedAt: null,
      implementedAt: null,
      rejectedAt: null,
    });

    it('deve listar as ideias do autor mais recentes primeiro quando consulta', async () => {
      prisma.idea.findMany.mockResolvedValue([]);

      await repository.findByAuthorWithPoints(7);

      expect(prisma.idea.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { authorId: 7 },
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        }),
      );
    });

    it('deve somar os pontos do ledger por ideia e usar zero quando a ideia não tem eventos', async () => {
      // Arrange
      prisma.idea.findMany.mockResolvedValue([idea(2), idea(1), idea(3)]);
      prisma.scoreEvent.groupBy.mockResolvedValue([
        { ideaId: 2, _sum: { points: 260 } },
        { ideaId: 1, _sum: { points: null } },
      ]);

      // Act
      const result = await repository.findByAuthorWithPoints(7);

      // Assert
      expect(result.map((i) => [i.id, i.points])).toEqual([
        [2, 260],
        [1, 0],
        [3, 0],
      ]);
      expect(prisma.scoreEvent.groupBy).toHaveBeenCalledWith({
        by: ['ideaId'],
        where: { ideaId: { in: [2, 1, 3] } },
        _sum: { points: true },
      });
    });

    it('deve incluir categoria, resumo e estado da IA quando lista as ideias do autor', async () => {
      prisma.idea.findMany.mockResolvedValue([]);

      await repository.findByAuthorWithPoints(7);

      const args = prisma.idea.findMany.mock.calls[0]?.[0] as {
        select: Record<string, boolean>;
      };
      expect(args.select).toMatchObject({
        category: true,
        summary: true,
        aiStatus: true,
        aiProvider: true,
        aiProcessedAt: true,
      });
    });

    it('deve devolver lista vazia sem consultar o ledger quando o autor não tem ideias', async () => {
      prisma.idea.findMany.mockResolvedValue([]);

      await expect(repository.findByAuthorWithPoints(7)).resolves.toEqual([]);
      expect(prisma.scoreEvent.groupBy).not.toHaveBeenCalled();
    });
  });

  describe('classificação por IA', () => {
    it('deve ler somente id, título e descrição quando busca a origem da classificação', async () => {
      const source = { id: 42, title: 'T', description: 'D' };
      prisma.idea.findUnique.mockResolvedValue(source);

      const result = await repository.findClassificationSource(42);

      expect(result).toBe(source);
      expect(prisma.idea.findUnique).toHaveBeenCalledWith({
        where: { id: 42 },
        select: { id: true, title: true, description: true },
      });
    });

    it('deve listar ids PENDING mais antigos primeiro com limite quando reprocessa', async () => {
      prisma.idea.findMany.mockResolvedValue([{ id: 148 }, { id: 149 }]);

      const ids = await repository.findPendingClassificationIds(20);

      expect(ids).toEqual([148, 149]);
      expect(prisma.idea.findMany).toHaveBeenCalledWith({
        where: { aiStatus: 'PENDING' },
        select: { id: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 20,
      });
    });

    it('deve gravar COMPLETED com os quatro campos num único update condicionado a PENDING', async () => {
      prisma.idea.updateMany.mockResolvedValue({ count: 1 });

      const saved = await repository.saveClassification(42, {
        category: 'COST',
        summary: 'Resumo.',
        provider: 'heuristic',
        processedAt: NOW,
      });

      expect(saved).toBe(true);
      expect(prisma.idea.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.idea.updateMany).toHaveBeenCalledWith({
        where: { id: 42, aiStatus: 'PENDING' },
        data: {
          aiStatus: 'COMPLETED',
          category: 'COST',
          summary: 'Resumo.',
          aiProvider: 'heuristic',
          aiProcessedAt: NOW,
        },
      });
    });

    it('deve devolver false quando a ideia não está mais PENDING ao gravar COMPLETED', async () => {
      prisma.idea.updateMany.mockResolvedValue({ count: 0 });

      const saved = await repository.saveClassification(42, {
        category: 'COST',
        summary: 'Resumo.',
        provider: 'heuristic',
        processedAt: NOW,
      });

      expect(saved).toBe(false);
    });

    it('deve gravar FAILED sem categoria nem resumo quando a classificação falha', async () => {
      prisma.idea.updateMany.mockResolvedValue({ count: 1 });

      const saved = await repository.markClassificationFailed(42, {
        provider: null,
        processedAt: NOW,
      });

      expect(saved).toBe(true);
      expect(prisma.idea.updateMany).toHaveBeenCalledWith({
        where: { id: 42, aiStatus: 'PENDING' },
        data: { aiStatus: 'FAILED', aiProvider: null, aiProcessedAt: NOW },
      });
    });

    it('deve devolver false quando a ideia não está mais PENDING ao gravar FAILED', async () => {
      prisma.idea.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.markClassificationFailed(42, {
          provider: 'claude',
          processedAt: NOW,
        }),
      ).resolves.toBe(false);
    });
  });
});
