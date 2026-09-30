import {
  RequestMethod,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { configureApp } from './app.setup';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

function fakeApp() {
  return {
    setGlobalPrefix: jest.fn(),
    useGlobalPipes: jest.fn(),
    useGlobalFilters: jest.fn(),
    enableShutdownHooks: jest.fn(),
  };
}

describe('configureApp', () => {
  it('deve usar o prefixo /api exceto em GET /health quando configura a aplicação', () => {
    const app = fakeApp();

    configureApp(app as unknown as INestApplication);

    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api', {
      exclude: [{ path: 'health', method: RequestMethod.GET }],
    });
  });

  it('deve registrar o ValidationPipe e o filtro global quando configura a aplicação', () => {
    const app = fakeApp();

    configureApp(app as unknown as INestApplication);

    expect(app.useGlobalPipes).toHaveBeenCalledWith(expect.any(ValidationPipe));
    expect(app.useGlobalFilters).toHaveBeenCalledWith(
      expect.any(AllExceptionsFilter),
    );
    expect(app.enableShutdownHooks).toHaveBeenCalledTimes(1);
  });
});
