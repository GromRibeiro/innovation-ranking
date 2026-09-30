import { formatPoints } from './format'

/** Limites espelhados do backend (DTOs e CHECKs do banco). */
export const JUSTIFICATION_MIN = 10
export const JUSTIFICATION_MAX = 1000
export const IDEA_TITLE_MIN = 3
export const IDEA_TITLE_MAX = 200
export const IDEA_DESCRIPTION_MIN = 10
export const IDEA_DESCRIPTION_MAX = 5000
export const ADJUSTMENT_MAX = 10000
export const RULE_POINTS_MAX = 10000

/** Tamanho que o backend considera (ele faz trim antes de validar). */
export function trimmedLength(text: string): number {
  return text.trim().length
}

/** `null` quando válida; senão, a mensagem em pt-BR. */
export function validateJustification(text: string): string | null {
  const length = trimmedLength(text)
  if (length < JUSTIFICATION_MIN) {
    const missing = JUSTIFICATION_MIN - length
    return `A justificativa precisa de pelo menos ${JUSTIFICATION_MIN} caracteres (faltam ${missing}).`
  }
  if (length > JUSTIFICATION_MAX) {
    return `A justificativa pode ter no máximo ${formatPoints(JUSTIFICATION_MAX)} caracteres.`
  }
  return null
}

export function validateIdeaTitle(title: string): string | null {
  const length = trimmedLength(title)
  if (length === 0) return 'Informe o título da ideia.'
  if (length < IDEA_TITLE_MIN) return `O título precisa de pelo menos ${IDEA_TITLE_MIN} caracteres.`
  if (length > IDEA_TITLE_MAX) return `O título pode ter no máximo ${IDEA_TITLE_MAX} caracteres.`
  return null
}

export function validateIdeaDescription(description: string): string | null {
  const length = trimmedLength(description)
  if (length === 0) return 'Descreva a ideia.'
  if (length < IDEA_DESCRIPTION_MIN) {
    return `A descrição precisa de pelo menos ${IDEA_DESCRIPTION_MIN} caracteres.`
  }
  if (length > IDEA_DESCRIPTION_MAX) {
    return `A descrição pode ter no máximo ${formatPoints(IDEA_DESCRIPTION_MAX)} caracteres.`
  }
  return null
}

/** Converte o texto de um campo numérico em inteiro; `null` se não for inteiro. */
export function parseInteger(value: string): number | null {
  if (!/^-?\d+$/.test(value.trim())) return null
  return Number(value.trim())
}

/** Valor absoluto do ajuste manual (o sinal é escolhido à parte). */
export function validateAdjustmentAmount(value: string): string | null {
  const amount = parseInteger(value)
  if (amount === null || amount < 1 || amount > ADJUSTMENT_MAX) {
    return `Informe um número inteiro entre 1 e ${formatPoints(ADJUSTMENT_MAX)}.`
  }
  return null
}

export function validateRulePoints(value: string): string | null {
  const points = parseInteger(value)
  if (points === null || points < 0 || points > RULE_POINTS_MAX) {
    return `Informe um número inteiro entre 0 e ${formatPoints(RULE_POINTS_MAX)}.`
  }
  return null
}
