import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import type { HealthService } from './health.service';

const NOW = new Date('2026-09-29T12:00:00.000Z');

describe('HealthController', () => {
  it('deve devolver o relatório quando o status é ok', async () => {
    const report = {
      status: 'ok' as const,
      checks: { database: 'up' as const },
      timestamp: NOW.toISOString(),
    };
    const controller = new HealthController({
      check: jest.fn().mockResolvedValue(report),
    } as unknown as HealthService);

    await expect(controller.check()).resolves.toBe(report);
  });

  it('deve lançar 503 com o relatório em details quando o banco está fora', async () => {
    // Arrange
    const report = {
      status: 'error' as const,
      checks: { database: 'down' as const },
      timestamp: NOW.toISOString(),
    };
    const controller = new HealthController({
      check: jest.fn().mockResolvedValue(report),
    } as unknown as HealthService);

    // Act
    const act = controller.check();

    // Assert
    await expect(act).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(controller.check()).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'DATABASE_UNAVAILABLE',
        details: report,
      }),
    });
  });
});
