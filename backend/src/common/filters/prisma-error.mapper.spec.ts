import { Prisma } from '../../generated/prisma/client';
import { mapPrismaError } from './prisma-error.mapper';

function knownError(
  code: string,
  cause?: Record<string, unknown>,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('SQL secreto: INSERT ...', {
    code,
    clientVersion: '7.10.0',
    meta: cause
      ? { modelName: 'ScoreEvent', driverAdapterError: { cause } }
      : { modelName: 'Idea' },
  });
}

describe('mapPrismaError', () => {
  it('deve mapear para 409 DUPLICATE_SCORE_EVENT quando viola a unicidade de evento automático', () => {
    // Arrange
    const error = knownError('P2002', {
      originalCode: '23505',
      kind: 'UniqueConstraintViolation',
      constraint: { index: 'score_events_idea_id_event_type_auto_key' },
    });

    // Act
    const mapped = mapPrismaError(error);

    // Assert
    expect(mapped).toEqual({
      statusCode: 409,
      code: 'DUPLICATE_SCORE_EVENT',
      message: 'Este evento automático já foi registrado para a ideia.',
      details: { constraint: 'score_events_idea_id_event_type_auto_key' },
    });
  });

  it('deve mapear para 409 EVENT_ALREADY_REVERSED quando ocorre estorno duplo', () => {
    const error = knownError('P2002', {
      originalCode: '23505',
      constraint: { index: 'score_events_reversed_event_id_key' },
    });

    expect(mapPrismaError(error)).toMatchObject({
      statusCode: 409,
      code: 'EVENT_ALREADY_REVERSED',
    });
  });

  it('deve mapear para 409 genérico quando viola outra unicidade', () => {
    const error = knownError('P2002', {
      originalCode: '23505',
      constraint: { index: 'users_email_key' },
    });

    expect(mapPrismaError(error)).toMatchObject({
      statusCode: 409,
      code: 'UNIQUE_CONSTRAINT_VIOLATION',
      message: 'Registro duplicado.',
    });
  });

  it('deve mapear para 409 sem details quando P2002 não informa a constraint', () => {
    const mapped = mapPrismaError(knownError('P2002'));

    expect(mapped).toMatchObject({ statusCode: 409 });
    expect(mapped?.details).toBeUndefined();
  });

  it('deve mapear para 422 quando viola chave estrangeira (P2003)', () => {
    const error = knownError('P2003', {
      originalCode: '23503',
      constraint: { index: 'ideas_author_id_fkey' },
    });

    expect(mapPrismaError(error)).toMatchObject({
      statusCode: 422,
      code: 'FOREIGN_KEY_VIOLATION',
    });
  });

  it('deve mapear para 404 quando o registro não existe (P2025)', () => {
    expect(mapPrismaError(knownError('P2025'))).toEqual({
      statusCode: 404,
      code: 'RECORD_NOT_FOUND',
      message: 'Registro não encontrado.',
    });
  });

  it('deve mapear para 422 com o nome da constraint quando viola CHECK', () => {
    // Arrange: formato real do adapter-pg (P2039 + 23514), com linha no detail
    const error = knownError('P2039', {
      originalCode: '23514',
      originalMessage:
        'new row for relation "ideas" violates check constraint "ideas_status_dates_chk"',
      kind: 'postgres',
      detail: 'Failing row contains (1, 5, Nome Pessoal, ...)',
    });

    // Act
    const mapped = mapPrismaError(error);

    // Assert
    expect(mapped).toEqual({
      statusCode: 422,
      code: 'INTEGRITY_RULE_VIOLATION',
      message: 'A operação viola uma regra de integridade dos dados.',
      details: { constraint: 'ideas_status_dates_chk' },
    });
    expect(JSON.stringify(mapped)).not.toContain('Failing row');
  });

  it('deve mapear para 422 IMMUTABLE_RECORD quando o trigger de imutabilidade rejeita a operação', () => {
    const error = knownError('P2010', {
      originalCode: '23001',
      originalMessage: 'score_events is append-only: UPDATE is not allowed',
    });

    expect(mapPrismaError(error)).toMatchObject({
      statusCode: 422,
      code: 'IMMUTABLE_RECORD',
    });
  });

  it('deve mapear para 400 quando o valor numérico está fora do intervalo', () => {
    const error = knownError('P2010', { originalCode: '22003' });

    expect(mapPrismaError(error)).toMatchObject({
      statusCode: 400,
      code: 'VALUE_OUT_OF_RANGE',
    });
  });

  it('deve mapear para 500 genérico sem a mensagem original quando o código é desconhecido', () => {
    const mapped = mapPrismaError(knownError('P1001'));

    expect(mapped).toEqual({
      statusCode: 500,
      code: 'DATABASE_ERROR',
      message: 'Erro interno ao acessar o banco de dados.',
    });
  });

  it('deve mapear para 500 quando é erro de validação do client Prisma', () => {
    const error = new Prisma.PrismaClientValidationError('campo inválido', {
      clientVersion: '7.10.0',
    });

    expect(mapPrismaError(error)).toMatchObject({ statusCode: 500 });
  });

  it('deve devolver null quando o erro não é do Prisma', () => {
    expect(mapPrismaError(new Error('outro'))).toBeNull();
  });
});
