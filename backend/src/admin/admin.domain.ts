import { InvalidRequestError } from '../common/errors/domain-errors';
import {
  MAX_JUSTIFICATION_LENGTH,
  MIN_JUSTIFICATION_LENGTH,
} from '../common/validation/validation.constants';

/**
 * Regras puras da área administrativa. A validação do DTO já cobre a entrada
 * HTTP; estas funções protegem os casos de uso quando chamados por outro
 * caminho (ex.: CLI, testes, outro módulo).
 */

/**
 * @returns a justificativa sem espaços nas pontas.
 * @throws InvalidRequestError quando ausente, curta ou longa demais.
 */
export function requireJustification(text: string | undefined | null): string {
  const trimmed = (text ?? '').trim();
  if (
    trimmed.length < MIN_JUSTIFICATION_LENGTH ||
    trimmed.length > MAX_JUSTIFICATION_LENGTH
  ) {
    throw new InvalidRequestError(
      `A justificativa deve ter entre ${MIN_JUSTIFICATION_LENGTH} e ${MAX_JUSTIFICATION_LENGTH} caracteres.`,
      'INVALID_JUSTIFICATION',
      { min: MIN_JUSTIFICATION_LENGTH, max: MAX_JUSTIFICATION_LENGTH },
    );
  }
  return trimmed;
}

/**
 * Data do estorno: agora, mas nunca antes do evento original (exigência do
 * trigger validate_score_event_reversal). O estorno entra no mês UTC em que
 * é feito, não no mês do evento original (ver docs/examples/admin.md).
 */
export function reversalOccurredAt(now: Date, originalOccurredAt: Date): Date {
  return now.getTime() >= originalOccurredAt.getTime()
    ? now
    : originalOccurredAt;
}

/** Valida o intervalo [from, to) dos filtros de auditoria. */
export function assertValidRange(from?: Date, to?: Date): void {
  if (from && to && from.getTime() >= to.getTime()) {
    throw new InvalidRequestError(
      'O início do intervalo (from) deve ser anterior ao fim (to).',
      'INVALID_DATE_RANGE',
    );
  }
}
