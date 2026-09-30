import type { PrismaService } from './prisma.service';
import { TransactionRunner, type TransactionContext } from './transaction';

describe('TransactionRunner', () => {
  it('deve executar o trabalho dentro de prisma.$transaction e devolver o resultado', async () => {
    // Arrange
    const tx = { __tx: true } as unknown as TransactionContext;
    const prisma = {
      $transaction: jest.fn((fn: (t: TransactionContext) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const runner = new TransactionRunner(prisma as unknown as PrismaService);
    const work = jest.fn().mockResolvedValue('resultado');

    // Act
    const result = await runner.run(work);

    // Assert
    expect(result).toBe('resultado');
    expect(work).toHaveBeenCalledWith(tx);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('deve propagar o erro (rollback) quando o trabalho falha', async () => {
    const prisma = {
      $transaction: jest.fn((fn: (t: TransactionContext) => Promise<unknown>) =>
        fn({} as TransactionContext),
      ),
    };
    const runner = new TransactionRunner(prisma as unknown as PrismaService);

    await expect(
      runner.run(() => Promise.reject(new Error('falhou'))),
    ).rejects.toThrow('falhou');
  });

  it('deve repassar timeout e maxWait ao Prisma quando opções são informadas', async () => {
    // Arrange
    const prisma = {
      $transaction: jest.fn(
        (fn: (t: TransactionContext) => Promise<unknown>, _opts?: unknown) =>
          fn({} as TransactionContext),
      ),
    };
    const runner = new TransactionRunner(prisma as unknown as PrismaService);

    // Act
    await runner.run(() => Promise.resolve(1), {
      timeoutMs: 60_000,
      maxWaitMs: 10_000,
    });

    // Assert
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 60_000,
      maxWait: 10_000,
    });
  });

  it('deve omitir opções não informadas quando só o timeout é definido', async () => {
    const prisma = {
      $transaction: jest.fn(
        (fn: (t: TransactionContext) => Promise<unknown>, _opts?: unknown) =>
          fn({} as TransactionContext),
      ),
    };
    const runner = new TransactionRunner(prisma as unknown as PrismaService);

    await runner.run(() => Promise.resolve(1), { timeoutMs: 1_000 });

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: 1_000,
    });
  });
});
