/**
 * Erros de domínio/caso de uso. Não dependem de HTTP: o AllExceptionsFilter
 * traduz `kind` para o status HTTP. Assim o ScoringService (domínio puro) e os
 * services continuam sem conhecer a camada de transporte.
 *
 * `message` é exibida ao cliente (pt-BR); `code` é estável e
 * legível por máquina (o frontend pode reagir a ele).
 */
export type DomainErrorKind =
  | 'INVALID_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNPROCESSABLE'
  | 'CONFIGURATION';

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;

  constructor(
    message: string,
    readonly code: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Transição de status de ideia não permitida pelo ciclo de vida (400). */
export class InvalidIdeaTransitionError extends DomainError {
  readonly kind = 'INVALID_REQUEST';

  constructor(from: string, to: string, allowed: readonly string[]) {
    super(
      `Transição de status inválida: ${from} → ${to}.`,
      'INVALID_STATUS_TRANSITION',
      { from, to, allowed: [...allowed] },
    );
  }
}

/** Requisição inválida por regra do caso de uso (ex.: filtro incompleto) (400). */
export class InvalidRequestError extends DomainError {
  readonly kind = 'INVALID_REQUEST';
}

/** Credenciais ausentes ou inválidas (401). */
export class UnauthorizedError extends DomainError {
  readonly kind = 'UNAUTHORIZED';
}

/** Autenticado, mas sem permissão para o recurso (403). */
export class ForbiddenError extends DomainError {
  readonly kind = 'FORBIDDEN';
}

/** Recurso referenciado na rota não existe (404). */
export class ResourceNotFoundError extends DomainError {
  readonly kind = 'NOT_FOUND';
}

/** Conflito com o estado atual (ex.: alteração concorrente) (409). */
export class ConflictError extends DomainError {
  readonly kind = 'CONFLICT';
}

/** Requisição bem formada, mas viola uma regra de negócio (422). */
export class BusinessRuleViolationError extends DomainError {
  readonly kind = 'UNPROCESSABLE';
}

/** Configuração ausente/inválida no servidor (ex.: regra de pontuação) (500). */
export class ScoringConfigurationError extends DomainError {
  readonly kind = 'CONFIGURATION';
}
