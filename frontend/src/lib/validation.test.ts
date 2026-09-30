import { describe, expect, it } from 'vitest'
import {
  parseInteger,
  trimmedLength,
  validateAdjustmentAmount,
  validateIdeaDescription,
  validateIdeaTitle,
  validateJustification,
  validateRulePoints,
} from './validation'

describe('trimmedLength', () => {
  it('deve ignorar espaços nas pontas quando conta os caracteres', () => {
    expect(trimmedLength('  abc  ')).toBe(3)
  })
})

describe('validateJustification', () => {
  it('deve informar quantos caracteres faltam quando a justificativa é curta', () => {
    expect(validateJustification('curta')).toBe(
      'A justificativa precisa de pelo menos 10 caracteres (faltam 5).',
    )
  })

  it('deve considerar só o texto sem espaços nas pontas quando valida o mínimo', () => {
    expect(validateJustification('   curta     ')).not.toBeNull()
  })

  it('deve aceitar quando a justificativa tem exatamente 10 caracteres', () => {
    expect(validateJustification('1234567890')).toBeNull()
  })

  it('deve rejeitar quando a justificativa passa de 1000 caracteres', () => {
    expect(validateJustification('a'.repeat(1001))).toBe(
      'A justificativa pode ter no máximo 1.000 caracteres.',
    )
  })
})

describe('validateIdeaTitle', () => {
  it('deve pedir o título quando está vazio', () => {
    expect(validateIdeaTitle('   ')).toBe('Informe o título da ideia.')
  })

  it('deve exigir 3 caracteres quando o título é curto', () => {
    expect(validateIdeaTitle('ab')).toBe('O título precisa de pelo menos 3 caracteres.')
  })

  it('deve rejeitar quando o título passa de 200 caracteres', () => {
    expect(validateIdeaTitle('a'.repeat(201))).toBe('O título pode ter no máximo 200 caracteres.')
  })

  it('deve aceitar quando o título está entre 3 e 200 caracteres', () => {
    expect(validateIdeaTitle('abc')).toBeNull()
  })
})

describe('validateIdeaDescription', () => {
  it('deve pedir a descrição quando está vazia', () => {
    expect(validateIdeaDescription('')).toBe('Descreva a ideia.')
  })

  it('deve exigir 10 caracteres quando a descrição é curta', () => {
    expect(validateIdeaDescription('curta')).toBe('A descrição precisa de pelo menos 10 caracteres.')
  })

  it('deve rejeitar quando a descrição passa de 5000 caracteres', () => {
    expect(validateIdeaDescription('a'.repeat(5001))).toBe(
      'A descrição pode ter no máximo 5.000 caracteres.',
    )
  })

  it('deve aceitar quando a descrição tem entre 10 e 5000 caracteres', () => {
    expect(validateIdeaDescription('descrição válida')).toBeNull()
  })
})

describe('parseInteger', () => {
  it('deve converter quando o texto é um inteiro com sinal', () => {
    expect(parseInteger(' -25 ')).toBe(-25)
  })

  it('deve retornar null quando o texto tem decimais ou letras', () => {
    expect(parseInteger('1.5')).toBeNull()
    expect(parseInteger('abc')).toBeNull()
    expect(parseInteger('')).toBeNull()
  })
})

describe('validateAdjustmentAmount', () => {
  it('deve aceitar quando o valor está entre 1 e 10000', () => {
    expect(validateAdjustmentAmount('1')).toBeNull()
    expect(validateAdjustmentAmount('10000')).toBeNull()
  })

  it('deve rejeitar quando o valor é zero, negativo, acima do limite ou não inteiro', () => {
    const message = 'Informe um número inteiro entre 1 e 10.000.'
    expect(validateAdjustmentAmount('0')).toBe(message)
    expect(validateAdjustmentAmount('-5')).toBe(message)
    expect(validateAdjustmentAmount('10001')).toBe(message)
    expect(validateAdjustmentAmount('2.5')).toBe(message)
  })
})

describe('validateRulePoints', () => {
  it('deve aceitar zero quando o peso desativa o evento', () => {
    expect(validateRulePoints('0')).toBeNull()
  })

  it('deve rejeitar quando o peso está fora de 0 a 10000', () => {
    expect(validateRulePoints('-1')).toBe('Informe um número inteiro entre 0 e 10.000.')
    expect(validateRulePoints('10001')).toBe('Informe um número inteiro entre 0 e 10.000.')
  })
})
