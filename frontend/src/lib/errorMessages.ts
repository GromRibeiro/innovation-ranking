import { ApiError } from '../services/api'

/**
 * Mensagens em pt-BR por `code` do ApiError (ver docs/examples/errors.md).
 * Códigos não mapeados usam a `message` da API (já em pt-BR).
 */
export const ERROR_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
  INTERNAL_ERROR: 'Erro interno do servidor. Tente novamente em instantes.',
  DATABASE_ERROR: 'Erro interno do servidor. Tente novamente em instantes.',
  VALIDATION_ERROR: 'Alguns dados estão inválidos. Revise os campos e tente novamente.',
  INVALID_CREDENTIALS: 'Usuário não encontrado. Atualize a lista e escolha outro usuário.',
  AUTHENTICATION_REQUIRED: 'Sua sessão expirou. Entre novamente para continuar.',
  INVALID_TOKEN: 'Sua sessão expirou. Entre novamente para continuar.',
  TOKEN_EXPIRED: 'Sua sessão expirou. Entre novamente para continuar.',
  FORBIDDEN_ROLE: 'Acesso restrito a administradores.',
  FORBIDDEN_HISTORY: 'Você só pode consultar o próprio extrato.',
  FORBIDDEN_IDEA: 'Você só pode alterar o status das próprias ideias.',
  SELF_REVIEW_DISABLED:
    'A simulação da avaliação está desligada neste ambiente. A aprovação é feita pela equipe de avaliação.',
  INVALID_STATUS_TRANSITION:
    'Essa mudança de status não é permitida para a ideia no estado atual. A lista foi atualizada.',
  IDEA_STATUS_CONFLICT:
    'A ideia foi alterada por outra ação ao mesmo tempo. A lista foi atualizada; tente novamente.',
  IDEA_NOT_FOUND: 'Ideia não encontrada.',
  USER_NOT_FOUND: 'Usuário não encontrado.',
  SCORE_EVENT_NOT_FOUND: 'Evento de pontuação não encontrado.',
  EVENT_ALREADY_REVERSED: 'Este evento já foi estornado. O extrato foi atualizado.',
  CANNOT_REVERSE_REVERSAL:
    'Não é possível estornar um estorno. Para desfazê-lo, faça um ajuste manual.',
  ADMIN_NOT_SCORABLE: 'Administradores não participam do ranking: não enviam ideias nem recebem pontos.',
  INVALID_JUSTIFICATION: 'A justificativa deve ter entre 10 e 1.000 caracteres.',
  INVALID_ADJUSTMENT_POINTS:
    'O ajuste deve ser um número inteiro diferente de zero, entre −10.000 e 10.000.',
  ADJUSTMENT_OUT_OF_RANGE:
    'O ajuste deve ser um número inteiro diferente de zero, entre −10.000 e 10.000.',
  INVALID_RULE_POINTS: 'O peso deve ser um número inteiro entre 0 e 10.000.',
  INVALID_EVENT_TYPE: 'Este tipo de evento não tem peso configurável.',
  INVALID_DATE_RANGE: 'A data inicial deve ser anterior à data final.',
  TARGET_TYPE_REQUIRED: 'Informe o tipo do alvo junto com o identificador.',
  DUPLICATE_SCORE_EVENT: 'Esta pontuação já foi registrada.',
  EVENT_BEFORE_STAGE: 'A data do evento não pode ser anterior à data da etapa correspondente da ideia.',
}

export const UNEXPECTED_ERROR_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente.'

/** Mensagem amigável para qualquer erro lançado pela camada de API. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return ERROR_MESSAGES[error.code] ?? error.message
  return UNEXPECTED_ERROR_MESSAGE
}

/** Verifica o `code` sem depender de `instanceof` em quem chama. */
export function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code
}
