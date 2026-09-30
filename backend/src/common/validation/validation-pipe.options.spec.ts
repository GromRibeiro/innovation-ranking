import { BadRequestException, type ValidationError } from '@nestjs/common';
import {
  flattenValidationErrors,
  validationExceptionFactory,
  validationPipeOptions,
} from './validation-pipe.options';

function validationError(
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError {
  return { property, constraints, children } as ValidationError;
}

describe('validation-pipe.options', () => {
  it('deve achatar erros aninhados com caminho pontuado quando há filhos', () => {
    // Arrange
    const errors = [
      validationError('title', { isString: 'title deve ser um texto.' }),
      validationError('address', undefined, [
        validationError('city', { isNotEmpty: 'city é obrigatório.' }),
      ]),
    ];

    // Act
    const flat = flattenValidationErrors(errors);

    // Assert
    expect(flat).toEqual([
      { field: 'title', messages: ['title deve ser um texto.'] },
      { field: 'address.city', messages: ['city é obrigatório.'] },
    ]);
  });

  it('deve traduzir a mensagem de campo não permitido quando o body tem propriedade extra', () => {
    const errors = [
      validationError('points', {
        whitelistValidation: 'property points should not exist',
      }),
    ];

    expect(flattenValidationErrors(errors)).toEqual([
      { field: 'points', messages: ['O campo points não é permitido.'] },
    ]);
  });

  it('deve devolver lista vazia quando não há erros', () => {
    expect(flattenValidationErrors([])).toEqual([]);
  });

  it('deve criar BadRequestException com code e details quando a validação falha', () => {
    // Arrange
    const errors = [validationError('status', { isIn: 'status inválido.' })];

    // Act
    const exception = validationExceptionFactory(errors);

    // Assert
    expect(exception).toBeInstanceOf(BadRequestException);
    expect(exception.getResponse()).toEqual({
      message: 'Dados de entrada inválidos.',
      code: 'VALIDATION_ERROR',
      details: [{ field: 'status', messages: ['status inválido.'] }],
    });
  });

  it('deve habilitar whitelist, forbidNonWhitelisted e transform quando configura o pipe global', () => {
    expect(validationPipeOptions).toMatchObject({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    });
  });
});
