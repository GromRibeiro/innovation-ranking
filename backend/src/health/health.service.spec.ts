import { Logger } from '@nestjs/common';
import type { Clock } from '../common/clock/clock';
import type { HealthRepository } from './health.repository';
import { HealthService } from './health.service';

const NOW = new Date('2026-09-29T12:00:00.000Z');
const clock: Clock = { now: () => NOW };

describe('HealthService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('deve reportar ok quando o banco responde ao ping', async () => {
    // Arrange
    const repository = { ping: jest.fn().mockResolvedValue(undefined) };
    const service = new HealthService(
      repository as unknown as HealthRepository,
      clock,
    );

    // Act
    const report = await service.check();

    // Assert
    expect(report).toEqual({
      status: 'ok',
      checks: { database: 'up' },
      timestamp: NOW.toISOString(),
    });
  });

  it('deve reportar error e logar quando o banco não responde', async () => {
    // Arrange
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const repository = {
      ping: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };
    const service = new HealthService(
      repository as unknown as HealthRepository,
      clock,
    );

    // Act
    const report = await service.check();

    // Assert
    expect(report.status).toBe('error');
    expect(report.checks.database).toBe('down');
    expect(errorSpy).toHaveBeenCalledWith({
      event: 'health.database_down',
      errorName: 'Error',
    });
  });

  it('deve reportar error quando o ping rejeita com valor que não é Error', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const repository = { ping: jest.fn().mockRejectedValue('timeout') };
    const service = new HealthService(
      repository as unknown as HealthRepository,
      clock,
    );

    const report = await service.check();

    expect(report.checks.database).toBe('down');
  });
});
