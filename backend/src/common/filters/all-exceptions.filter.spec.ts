import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  BusinessRuleViolationError,
  ConflictError,
  ForbiddenError,
  InvalidIdeaTransitionError,
  InvalidRequestError,
  ResourceNotFoundError,
  ScoringConfigurationError,
  UnauthorizedError,
} from '../errors/domain-errors';
import { AllExceptionsFilter } from './all-exceptions.filter';

const NOW = new Date('2026-09-29T12:00:00.000Z');

function createHost(url = '/api/ideas/1/status?email=pessoa@empresa.com') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: url, url, method: 'PATCH' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    filter = new AllExceptionsFilter(() => NOW);
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('deve responder 400 com o formato padrão quando a transição de status é inválida', () => {
    // Arrange
    const { host, status, json } = createHost();
    const error = new InvalidIdeaTransitionError('IMPLEMENTED', 'REJECTED', []);

    // Act
    filter.catch(error, host);

    // Assert
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'Bad Request',
      code: 'INVALID_STATUS_TRANSITION',
      message: 'Transição de status inválida: IMPLEMENTED → REJECTED.',
      details: { from: 'IMPLEMENTED', to: 'REJECTED', allowed: [] },
      path: '/api/ideas/1/status',
      timestamp: NOW.toISOString(),
    });
  });

  it('deve omitir a query string do path quando a URL tem parâmetros', () => {
    const { host, json } = createHost();

    filter.catch(
      new ResourceNotFoundError('Ideia não encontrada.', 'IDEA_NOT_FOUND'),
      host,
    );

    const body = json.mock.calls[0][0];
    expect(body.path).toBe('/api/ideas/1/status');
    expect(JSON.stringify(body)).not.toContain('pessoa@empresa.com');
  });

  it.each([
    [new InvalidRequestError('x', 'IR'), 400],
    [new UnauthorizedError('x', 'UA'), 401],
    [new ForbiddenError('x', 'FB'), 403],
    [new ResourceNotFoundError('x', 'NF'), 404],
    [new ConflictError('x', 'CF'), 409],
    [new BusinessRuleViolationError('x', 'BR'), 422],
  ])('deve mapear o erro de domínio %p para o status %i', (error, expected) => {
    const { host, status } = createHost();

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(expected);
  });

  it('deve responder 500 sem details e logar quando a regra de pontuação não está configurada', () => {
    // Arrange
    const { host, status, json } = createHost();
    const error = new ScoringConfigurationError(
      'Regra ausente.',
      'SCORING_RULE_NOT_CONFIGURED',
      {
        eventType: 'IDEA_SUBMITTED',
      },
    );

    // Act
    filter.catch(error, host);

    // Assert
    expect(status).toHaveBeenCalledWith(500);
    expect(json.mock.calls[0][0]).not.toHaveProperty('details');
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('deve repassar details e code quando a HttpException de validação os contém', () => {
    // Arrange
    const { host, json } = createHost('/api/ideas');
    const details = [
      { field: 'title', messages: ['title deve ser um texto.'] },
    ];
    const error = new BadRequestException({
      message: 'Dados de entrada inválidos.',
      code: 'VALIDATION_ERROR',
      details,
    });

    // Act
    filter.catch(error, host);

    // Assert
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Dados de entrada inválidos.',
        details,
      }),
    );
  });

  it('deve usar mensagem padrão e lista em details quando a HttpException traz lista de mensagens', () => {
    const { host, json } = createHost();

    filter.catch(new BadRequestException(['a inválido', 'b inválido']), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'BAD_REQUEST',
        message: 'Dados de entrada inválidos.',
        details: ['a inválido', 'b inválido'],
      }),
    );
  });

  it('deve derivar o code do status quando a HttpException tem resposta em texto', () => {
    const { host, json } = createHost();

    filter.catch(
      new HttpException('Muitas requisições', HttpStatus.TOO_MANY_REQUESTS),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        error: 'Too Many Requests',
        code: 'TOO_MANY_REQUESTS',
        message: 'Muitas requisições',
      }),
    );
  });

  it('deve usar a mensagem da exceção quando a resposta objeto não tem message', () => {
    const { host, json } = createHost();

    filter.catch(new NotFoundException({ foo: 'bar' }), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 404, code: 'NOT_FOUND' }),
    );
  });

  it('deve responder 409 quando o Prisma acusa evento automático duplicado', () => {
    // Arrange
    const { host, status, json } = createHost();
    const error = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      {
        code: 'P2002',
        clientVersion: '7.10.0',
        meta: {
          driverAdapterError: {
            cause: {
              originalCode: '23505',
              constraint: { index: 'score_events_idea_id_event_type_auto_key' },
            },
          },
        },
      },
    );

    // Act
    filter.catch(error, host);

    // Assert
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'DUPLICATE_SCORE_EVENT' }),
    );
  });

  it('deve responder 500 genérico sem stack nem mensagem interna quando o erro é desconhecido', () => {
    // Arrange
    const { host, status, json } = createHost();
    const error = new TypeError('SELECT * FROM users WHERE email = x');

    // Act
    filter.catch(error, host);

    // Assert
    expect(status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0][0];
    expect(body.message).toBe('Erro interno do servidor.');
    expect(JSON.stringify(body)).not.toContain('SELECT');
    expect(body).not.toHaveProperty('stack');
  });

  it('deve repassar o status 4xx sem a mensagem original quando o erro é do tipo http-errors (ex.: payload grande)', () => {
    // Arrange: formato do body-parser do Express
    const { host, status, json } = createHost('/api/ideas');
    const error = Object.assign(new Error('request entity too large'), {
      status: 413,
      statusCode: 413,
      expose: true,
      type: 'entity.too.large',
    });

    // Act
    filter.catch(error, host);

    // Assert
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Requisição inválida.',
      }),
    );
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 500, expose: true }],
    [{ status: 413, expose: false }],
    [{ status: '400', expose: true }],
    [{ status: 399, expose: true }],
  ])(
    'deve responder 500 quando o objeto lançado %p não é um erro http-errors de cliente',
    (error) => {
      const { host, status } = createHost();

      filter.catch(error, host);

      expect(status).toHaveBeenCalledWith(500);
    },
  );

  it('deve logar o stack no servidor quando o erro é 5xx', () => {
    const { host } = createHost();
    const error = new Error('falha');

    filter.catch(error, host);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'http.error',
        statusCode: 500,
        errorName: 'Error',
      }),
      error.stack,
    );
  });

  it('não deve logar erro quando a resposta é 4xx', () => {
    const { host } = createHost();

    filter.catch(new BusinessRuleViolationError('x', 'BR'), host);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('deve logar errorName Unknown quando o valor lançado não é um Error', () => {
    const { host, status } = createHost();

    filter.catch('texto lançado', host);

    expect(status).toHaveBeenCalledWith(500);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ errorName: 'Unknown' }),
      undefined,
    );
  });

  it('deve usar a data atual quando nenhum relógio é injetado', () => {
    // Arrange
    const defaultFilter = new AllExceptionsFilter();
    const { host, json } = createHost();

    // Act
    defaultFilter.catch(new ConflictError('x', 'CF'), host);

    // Assert
    const { timestamp } = json.mock.calls[0][0];
    expect(Number.isNaN(Date.parse(timestamp))).toBe(false);
  });
});
