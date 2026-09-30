import { describe, expect, it } from 'vitest'
import { ApiError } from '../services/api'
import { UNEXPECTED_ERROR_MESSAGE, getErrorMessage, hasErrorCode } from './errorMessages'

describe('getErrorMessage', () => {
  it('deve usar a mensagem mapeada quando o code é conhecido', () => {
    const error = new ApiError(409, 'EVENT_ALREADY_REVERSED', 'Este evento já foi estornado.')

    expect(getErrorMessage(error)).toBe('Este evento já foi estornado. O extrato foi atualizado.')
  })

  it('deve orientar o uso de ajuste quando o code é CANNOT_REVERSE_REVERSAL', () => {
    const error = new ApiError(422, 'CANNOT_REVERSE_REVERSAL', 'x')

    expect(getErrorMessage(error)).toBe('Não é possível estornar um estorno. Para desfazê-lo, faça um ajuste manual.')
  })

  it.each([
    ['SELF_REVIEW_DISABLED', 403, 'A simulação da avaliação está desligada neste ambiente. A aprovação é feita pela equipe de avaliação.'],
    ['ADMIN_NOT_SCORABLE', 422, 'Administradores não participam do ranking: não enviam ideias nem recebem pontos.'],
    ['EVENT_BEFORE_STAGE', 422, 'A data do evento não pode ser anterior à data da etapa correspondente da ideia.'],
    ['INVALID_JUSTIFICATION', 400, 'A justificativa deve ter entre 10 e 1.000 caracteres.'],
  ])('deve traduzir para pt-BR quando o code é %s', (code, status, expected) => {
    const error = new ApiError(status, code, 'Mensagem técnica da API.')

    expect(getErrorMessage(error)).toBe(expected)
  })

  it('deve usar a message da API quando o code não está mapeado', () => {
    const error = new ApiError(422, 'SOME_NEW_CODE', 'Mensagem vinda da API.')

    expect(getErrorMessage(error)).toBe('Mensagem vinda da API.')
  })

  it('deve usar mensagem genérica quando o erro não é ApiError', () => {
    expect(getErrorMessage(new Error('boom'))).toBe(UNEXPECTED_ERROR_MESSAGE)
  })
})

describe('hasErrorCode', () => {
  it('deve reconhecer o code quando o erro é ApiError', () => {
    expect(hasErrorCode(new ApiError(409, 'EVENT_ALREADY_REVERSED', 'x'), 'EVENT_ALREADY_REVERSED')).toBe(true)
  })

  it('deve retornar false quando o erro não é ApiError', () => {
    expect(hasErrorCode(new Error('x'), 'EVENT_ALREADY_REVERSED')).toBe(false)
  })
})
