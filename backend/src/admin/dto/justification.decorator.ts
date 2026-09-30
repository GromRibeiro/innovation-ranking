import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ValidateBy, type ValidationArguments } from 'class-validator';
import {
  MAX_JUSTIFICATION_LENGTH,
  MIN_JUSTIFICATION_LENGTH,
} from '../../common/validation/validation.constants';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export function isValidJustification(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    value.length >= MIN_JUSTIFICATION_LENGTH &&
    value.length <= MAX_JUSTIFICATION_LENGTH
  );
}

/** Uma única mensagem, específica para o problema encontrado. */
export function justificationMessage(value: unknown): string {
  if (value === undefined || value === null) {
    return `justification é obrigatória (mínimo ${MIN_JUSTIFICATION_LENGTH} caracteres).`;
  }
  if (typeof value !== 'string') return 'justification deve ser um texto.';
  if (value.length < MIN_JUSTIFICATION_LENGTH) {
    return `justification deve ter no mínimo ${MIN_JUSTIFICATION_LENGTH} caracteres.`;
  }
  return `justification deve ter no máximo ${MAX_JUSTIFICATION_LENGTH} caracteres.`;
}

/**
 * Justificativa obrigatória das ações administrativas: texto, sem espaços nas
 * pontas, entre 10 e 1000 caracteres. Mesmo limite dos CHECKs do banco
 * (score_events_manual_chk / audit_logs_justification_chk).
 */
export function IsJustification(): PropertyDecorator {
  return applyDecorators(
    Transform(trim),
    ValidateBy({
      name: 'isJustification',
      validator: {
        validate: (value: unknown) => isValidJustification(value),
        defaultMessage: (args?: ValidationArguments) =>
          justificationMessage(args?.value),
      },
    }),
  );
}
