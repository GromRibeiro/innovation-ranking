import { HttpStatus } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';

export interface MappedError {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

/** Índices únicos com mensagem própria (nomes definidos na migration). */
const UNIQUE_CONSTRAINT_ERRORS: Readonly<
  Record<string, Omit<MappedError, 'statusCode' | 'details'>>
> = {
  score_events_idea_id_event_type_auto_key: {
    code: 'DUPLICATE_SCORE_EVENT',
    message: 'Este evento automático já foi registrado para a ideia.',
  },
  score_events_reversed_event_id_key: {
    code: 'EVENT_ALREADY_REVERSED',
    message: 'Este evento já foi estornado.',
  },
};

interface DriverAdapterCause {
  originalCode?: string;
  constraint?: { index?: string; fields?: string[] };
}

function driverCause(
  error: Prisma.PrismaClientKnownRequestError,
): DriverAdapterCause | undefined {
  const meta = error.meta as
    { driverAdapterError?: { cause?: DriverAdapterCause } } | undefined;
  return meta?.driverAdapterError?.cause;
}

/** Nome da constraint violada, extraído da mensagem original do Postgres. */
function constraintFromMessage(error: Prisma.PrismaClientKnownRequestError) {
  const meta = error.meta as
    | { driverAdapterError?: { cause?: { originalMessage?: string } } }
    | undefined;
  const message = meta?.driverAdapterError?.cause?.originalMessage ?? '';
  return /constraint "([^"]+)"/.exec(message)?.[1];
}

/**
 * Traduz erros do Prisma/Postgres para respostas HTTP sem expor SQL, stack ou
 * valores de linhas (o `detail` do Postgres pode conter dados pessoais).
 * Devolve null para erros que não são do Prisma.
 */
export function mapPrismaError(error: unknown): MappedError | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const cause = driverCause(error);
    const pgCode = cause?.originalCode;
    const constraint = cause?.constraint?.index ?? constraintFromMessage(error);
    const details = constraint ? { constraint } : undefined;

    if (error.code === 'P2002' || pgCode === '23505') {
      const known = constraint
        ? UNIQUE_CONSTRAINT_ERRORS[constraint]
        : undefined;
      return {
        statusCode: HttpStatus.CONFLICT,
        code: known?.code ?? 'UNIQUE_CONSTRAINT_VIOLATION',
        message: known?.message ?? 'Registro duplicado.',
        details,
      };
    }
    if (error.code === 'P2003' || pgCode === '23503') {
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'FOREIGN_KEY_VIOLATION',
        message: 'Referência a um registro inexistente.',
        details,
      };
    }
    if (error.code === 'P2025') {
      return {
        statusCode: HttpStatus.NOT_FOUND,
        code: 'RECORD_NOT_FOUND',
        message: 'Registro não encontrado.',
      };
    }
    // CHECK constraint (23514) ou triggers do ledger (check_violation /
    // restrict_violation 23001: imutabilidade de score_events/audit_logs).
    if (pgCode === '23514' || pgCode === '23001') {
      return {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        code:
          pgCode === '23001' ? 'IMMUTABLE_RECORD' : 'INTEGRITY_RULE_VIOLATION',
        message:
          pgCode === '23001'
            ? 'Registros do ledger e da auditoria não podem ser alterados nem removidos.'
            : 'A operação viola uma regra de integridade dos dados.',
        details,
      };
    }
    if (pgCode === '22003') {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALUE_OUT_OF_RANGE',
        message: 'Valor numérico fora do intervalo permitido.',
      };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'DATABASE_ERROR',
      message: 'Erro interno ao acessar o banco de dados.',
    };
  }

  if (
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientValidationError
  ) {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'DATABASE_ERROR',
      message: 'Erro interno ao acessar o banco de dados.',
    };
  }

  return null;
}
