import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthService, type HealthReport } from './health.service';

/** Fora do prefixo /api (ver app.setup.ts): GET /health. */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async check(): Promise<HealthReport> {
    const report = await this.healthService.check();
    if (report.status !== 'ok') {
      throw new ServiceUnavailableException({
        message: 'Serviço indisponível: banco de dados não respondeu.',
        code: 'DATABASE_UNAVAILABLE',
        details: report,
      });
    }
    return report;
  }
}
