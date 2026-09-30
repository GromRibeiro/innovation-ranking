import {
  RequestMethod,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { validationPipeOptions } from './common/validation/validation-pipe.options';

/**
 * Configuração global compartilhada por main.ts e pelos testes E2E:
 * prefixo /api (exceto /health), validação e formato padrão de erro.
 */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.useGlobalPipes(new ValidationPipe(validationPipeOptions));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
