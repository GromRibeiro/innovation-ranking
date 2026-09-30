import { describe, expect, it } from 'vitest'
import { toIsoRange, validateDateInputRange } from './dateRange'

describe('validateDateInputRange', () => {
  it('deve aceitar quando as duas datas estão vazias', () => {
    expect(validateDateInputRange({ from: '', to: '' })).toBeNull()
  })

  it('deve aceitar quando início e fim são o mesmo dia', () => {
    expect(validateDateInputRange({ from: '2026-09-29', to: '2026-09-29' })).toBeNull()
  })

  it('deve rejeitar quando o início é depois do fim', () => {
    expect(validateDateInputRange({ from: '2026-10-01', to: '2026-09-01' })).toBe(
      'A data inicial deve ser anterior ou igual à data final.',
    )
  })

  it('deve rejeitar quando a data não existe no calendário', () => {
    expect(validateDateInputRange({ from: '2026-02-30', to: '' })).toBe('Informe datas válidas.')
  })
})

describe('toIsoRange', () => {
  it('deve omitir from e to quando as datas estão vazias', () => {
    expect(toIsoRange({ from: '', to: '' })).toEqual({})
  })

  it('deve usar o início do dia em from e o início do dia seguinte em to quando há período', () => {
    const range = toIsoRange({ from: '2026-09-01', to: '2026-09-30' })

    expect(range.from).toBe(new Date(2026, 8, 1).toISOString())
    expect(range.to).toBe(new Date(2026, 9, 1).toISOString())
  })

  it('deve enviar só to quando apenas a data final é informada', () => {
    expect(toIsoRange({ from: '', to: '2026-12-31' })).toEqual({ to: new Date(2027, 0, 1).toISOString() })
  })
})
