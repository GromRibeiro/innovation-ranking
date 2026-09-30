import type { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service';

function config(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('PrismaService', () => {
  it('deve lançar erro claro quando DATABASE_URL não está definida', () => {
    expect(() => new PrismaService(config({}))).toThrow(
      'DATABASE_URL não definida',
    );
  });

  it('deve criar o client sem conectar quando DATABASE_URL está definida', async () => {
    // Arrange / Act (o pool do pg só conecta na primeira query)
    const service = new PrismaService(
      config({ DATABASE_URL: 'postgresql://user:pass@localhost:1/db' }),
    );

    // Assert
    // (o PrismaClient devolve um proxy no construtor, então instanceof não se aplica)
    expect(typeof service.$transaction).toBe('function');
    expect(typeof service.onModuleDestroy).toBe('function');
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });
});
