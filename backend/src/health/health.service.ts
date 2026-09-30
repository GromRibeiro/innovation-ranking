import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../common/clock/clock';
import { HealthRepository } from './health.repository';

export interface HealthReport {
  status: 'ok' | 'error';
  checks: { database: 'up' | 'down' };
  timestamp: string;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly repository: HealthRepository,
    private readonly clock: Clock,
  ) {}

  async check(): Promise<HealthReport> {
    let database: HealthReport['checks']['database'] = 'up';
    try {
      await this.repository.ping();
    } catch (error) {
      database = 'down';
      this.logger.error({
        event: 'health.database_down',
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    }
    return {
      status: database === 'up' ? 'ok' : 'error',
      checks: { database },
      timestamp: this.clock.now().toISOString(),
    };
  }
}
