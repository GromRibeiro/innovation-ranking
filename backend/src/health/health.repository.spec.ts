import type { PrismaService } from '../prisma/prisma.service';
import { HealthRepository } from './health.repository';

describe('HealthRepository', () => {
  it('deve executar SELECT 1 quando faz o ping', async () => {
    // Arrange
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };
    const repository = new HealthRepository(prisma as unknown as PrismaService);

    // Act
    await repository.ping();

    // Assert
    const [strings] = prisma.$queryRaw.mock.calls[0] as [TemplateStringsArray];
    expect(strings.join('')).toBe('SELECT 1');
  });

  it('deve propagar o erro quando o banco não responde', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('down')),
    };
    const repository = new HealthRepository(prisma as unknown as PrismaService);

    await expect(repository.ping()).rejects.toThrow('down');
  });
});
