/**
 * Entrada do comando `npm run scores:recalculate [-- --dry-run] [-- --json]`.
 * Reconstrói user_monthly_scores a partir do ledger (score_events).
 * A lógica testável está em recalculate.command.ts e no RecalculationService.
 */
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { RecalculationModule } from '../recalculation/recalculation.module';
import { RecalculationService } from '../recalculation/recalculation.service';
import { runRecalculateCommand } from './recalculate.command';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(RecalculationModule, {
    logger: new ConsoleLogger({ json: true, colors: false, logLevels: ['warn', 'error'] }),
  });
  try {
    process.exitCode = await runRecalculateCommand(
      app.get(RecalculationService),
      process.argv.slice(2),
      { log: console.log, error: console.error },
    );
  } finally {
    await app.close();
  }
}

void main();
