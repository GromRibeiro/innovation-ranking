import {
  BadRequestException,
  type ValidationError,
  type ValidationPipeOptions,
} from '@nestjs/common';

export interface FieldError {
  field: string;
  messages: string[];
}

/** Achata os erros do class-validator (inclusive aninhados) em `campo → mensagens`. */
export function flattenValidationErrors(
  errors: readonly ValidationError[],
  parentPath = '',
): FieldError[] {
  return errors.flatMap((error) => {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own: FieldError[] = error.constraints
      ? [
          {
            field,
            messages: Object.entries(error.constraints).map(([key, message]) =>
              // Mensagem fixa (em inglês) do forbidNonWhitelisted.
              key === 'whitelistValidation'
                ? `O campo ${field} não é permitido.`
                : message,
            ),
          },
        ]
      : [];
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}

export function validationExceptionFactory(
  errors: ValidationError[],
): BadRequestException {
  return new BadRequestException({
    message: 'Dados de entrada inválidos.',
    code: 'VALIDATION_ERROR',
    details: flattenValidationErrors(errors),
  });
}

export const validationPipeOptions: ValidationPipeOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  // Sem conversão implícita: "5" não vira 5 no body (tipos estritos no JSON).
  transformOptions: { enableImplicitConversion: false },
  exceptionFactory: validationExceptionFactory,
};
