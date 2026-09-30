import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { DomainError, type DomainErrorKind } from '../errors/domain-errors';
import { mapPrismaError, type MappedError } from './prisma-error.mapper';

/** Formato padrão de erro de toda a API. */
export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  code: string;
  message: string;
  details?: unknown;
  path: string;
  timestamp: string;
}

const STATUS_BY_KIND: Readonly<Record<DomainErrorKind, number>> = {
  INVALID_REQUEST: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  UNPROCESSABLE: HttpStatus.UNPROCESSABLE_ENTITY,
  CONFIGURATION: HttpStatus.INTERNAL_SERVER_ERROR,
};

const INTERNAL_ERROR: MappedError = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  code: 'INTERNAL_ERROR',
  message: 'Erro interno do servidor.',
};

function reasonPhrase(status: number): string {
  return STATUS_CODES[status] ?? 'Error';
}

/** "Not Found" → "NOT_FOUND" (código padrão para HttpException sem `code`). */
function codeFromStatus(status: number): string {
  return reasonPhrase(status)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function mapHttpException(exception: HttpException): MappedError {
  const statusCode = exception.getStatus();
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return { statusCode, code: codeFromStatus(statusCode), message: response };
  }
  const body = response as {
    message?: unknown;
    code?: unknown;
    details?: unknown;
  };
  const rawMessage = body.message;
  const isList = Array.isArray(rawMessage);
  const message =
    typeof rawMessage === 'string'
      ? rawMessage
      : isList
        ? 'Dados de entrada inválidos.'
        : exception.message;
  const details = body.details ?? (isList ? rawMessage : undefined);
  return {
    statusCode,
    code:
      typeof body.code === 'string' ? body.code : codeFromStatus(statusCode),
    message,
    ...(details !== undefined
      ? { details: details as Record<string, unknown> }
      : {}),
  };
}

/**
 * Filtro global: toda resposta de erro segue ErrorResponseBody.
 * Erros 5xx são logados com stack no servidor, mas o cliente recebe apenas
 * uma mensagem genérica (sem stack, SQL ou valores de linhas).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly now: () => Date = () => new Date()) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const mapped = this.map(exception);
    // Sem query string: parâmetros podem carregar dados pessoais.
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];

    const body: ErrorResponseBody = {
      statusCode: mapped.statusCode,
      error: reasonPhrase(mapped.statusCode),
      code: mapped.code,
      message: mapped.message,
      ...(mapped.details !== undefined ? { details: mapped.details } : {}),
      path,
      timestamp: this.now().toISOString(),
    };

    if (mapped.statusCode >= 500) {
      this.logger.error(
        {
          event: 'http.error',
          statusCode: mapped.statusCode,
          code: mapped.code,
          method: request.method,
          path,
          errorName: exception instanceof Error ? exception.name : 'Unknown',
        },
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(mapped.statusCode).json(body);
  }

  map(exception: unknown): MappedError {
    if (exception instanceof DomainError) {
      const statusCode = STATUS_BY_KIND[exception.kind];
      return {
        statusCode,
        code: exception.code,
        // Erros de configuração não expõem detalhes internos.
        message: exception.message,
        ...(exception.details !== undefined && statusCode < 500
          ? { details: exception.details }
          : {}),
      };
    }
    if (exception instanceof HttpException) {
      return mapHttpException(exception);
    }
    return (
      mapPrismaError(exception) ??
      mapClientHttpError(exception) ??
      INTERNAL_ERROR
    );
  }
}

/**
 * Erros no padrão `http-errors` lançados por middlewares do Express antes do
 * Nest (ex.: body-parser com payload grande → 413). Só erros 4xx são
 * repassados; a mensagem original não é exposta.
 */
function mapClientHttpError(exception: unknown): MappedError | null {
  if (typeof exception !== 'object' || exception === null) return null;
  const { status, expose } = exception as {
    status?: unknown;
    expose?: unknown;
  };
  if (
    expose !== true ||
    typeof status !== 'number' ||
    !Number.isInteger(status) ||
    status < 400 ||
    status > 499
  ) {
    return null;
  }
  return {
    statusCode: status,
    code: codeFromStatus(status),
    message: 'Requisição inválida.',
  };
}
