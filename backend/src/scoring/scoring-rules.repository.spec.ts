import type { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { ScoringRulesRepository } from './scoring-rules.repository';

describe('ScoringRulesRepository', () => {
  const rules = [
    { eventType: 'IDEA_SUBMITTED', points: 10 },
    { eventType: 'IDEA_APPROVED', points: 50 },
  ];

  function client() {
    return { scoringRule: { findMany: jest.fn().mockResolvedValue(rules) } };
  }

  it('deve ler somente tipo e pontos das regras quando busca as regras vigentes', async () => {
    // Arrange
    const prisma = client();
    const repository = new ScoringRulesRepository(
      prisma as unknown as PrismaService,
    );

    // Act
    const result = await repository.findAll();

    // Assert
    expect(result).toEqual(rules);
    expect(prisma.scoringRule.findMany).toHaveBeenCalledWith({
      select: { eventType: true, points: true },
      orderBy: { id: 'asc' },
    });
  });

  it('deve usar a transação recebida quando uma é informada', async () => {
    // Arrange
    const prisma = client();
    const tx = client();
    const repository = new ScoringRulesRepository(
      prisma as unknown as PrismaService,
    );

    // Act
    await repository.findAll(tx as unknown as TransactionContext);

    // Assert
    expect(tx.scoringRule.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.scoringRule.findMany).not.toHaveBeenCalled();
  });

  describe('administração de pesos', () => {
    function fullClient() {
      return {
        scoringRule: {
          findMany: jest.fn().mockResolvedValue([]),
          findUnique: jest.fn().mockResolvedValue(null),
          update: jest.fn().mockResolvedValue({ id: 2 }),
        },
        $queryRaw: jest.fn(),
      };
    }

    it('deve incluir quem alterou (sem e-mail) quando lista as regras detalhadas', async () => {
      const prisma = fullClient();
      const repository = new ScoringRulesRepository(
        prisma as unknown as PrismaService,
      );

      await repository.findAllDetailed();

      const args = prisma.scoringRule.findMany.mock.calls[0][0];
      expect(args.select.updatedBy).toEqual({ select: { id: true, name: true } });
      expect(args.orderBy).toEqual({ id: 'asc' });
    });

    it('deve buscar a regra detalhada pelo id na transação quando informada', async () => {
      const prisma = fullClient();
      const tx = fullClient();
      const repository = new ScoringRulesRepository(
        prisma as unknown as PrismaService,
      );

      await repository.findDetailedById(2, tx as unknown as TransactionContext);

      expect(tx.scoringRule.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 2 } }),
      );
      expect(prisma.scoringRule.findUnique).not.toHaveBeenCalled();
    });

    it('deve usar o client padrão quando nenhuma transação é informada', async () => {
      const prisma = fullClient();
      const repository = new ScoringRulesRepository(
        prisma as unknown as PrismaService,
      );

      await repository.findDetailedById(2);

      expect(prisma.scoringRule.findUnique).toHaveBeenCalledTimes(1);
    });

    it('deve usar SELECT ... FOR UPDATE quando bloqueia a regra para alteração', async () => {
      // Arrange
      const tx = fullClient();
      tx.$queryRaw.mockResolvedValue([
        { id: 2, eventType: 'IDEA_APPROVED', points: 50 },
      ]);
      const repository = new ScoringRulesRepository(
        fullClient() as unknown as PrismaService,
      );

      // Act
      const rule = await repository.lockByEventType(
        tx as unknown as TransactionContext,
        'IDEA_APPROVED',
      );

      // Assert
      expect(rule).toEqual({ id: 2, eventType: 'IDEA_APPROVED', points: 50 });
      const [strings, ...values] = tx.$queryRaw.mock.calls[0];
      expect((strings as string[]).join('?')).toContain('FOR UPDATE');
      expect(values).toEqual(['IDEA_APPROVED']);
    });

    it('deve devolver null quando não há regra para o tipo', async () => {
      const tx = fullClient();
      tx.$queryRaw.mockResolvedValue([]);
      const repository = new ScoringRulesRepository(
        fullClient() as unknown as PrismaService,
      );

      await expect(
        repository.lockByEventType(
          tx as unknown as TransactionContext,
          'IDEA_SUBMITTED',
        ),
      ).resolves.toBeNull();
    });

    it('deve gravar peso, autor e data quando atualiza a regra', async () => {
      const tx = fullClient();
      const repository = new ScoringRulesRepository(
        fullClient() as unknown as PrismaService,
      );
      const updatedAt = new Date('2026-09-29T12:00:00.000Z');

      await repository.updatePoints(tx as unknown as TransactionContext, {
        id: 2,
        points: 60,
        updatedById: 31,
        updatedAt,
      });

      expect(tx.scoringRule.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 2 },
          data: { points: 60, updatedById: 31, updatedAt },
        }),
      );
    });
  });
});
