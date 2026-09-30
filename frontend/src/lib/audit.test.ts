import { describe, expect, it } from 'vitest'
import { describeAuditPayload, describeAuditTarget } from './audit'

describe('describeAuditTarget', () => {
  it('deve combinar tipo em pt-BR e id quando descreve o alvo', () => {
    expect(describeAuditTarget({ targetType: 'SCORING_RULE', targetId: 2 })).toBe('Regra de pontuação #2')
  })
})

describe('describeAuditPayload', () => {
  it('deve mostrar pontos e evento quando a ação é ajuste', () => {
    expect(
      describeAuditPayload({ action: 'SCORE_ADJUSTMENT', payload: { points: -25, scoreEventId: 277 } }),
    ).toBe('−25 pontos · evento #277')
  })

  it('deve mostrar o evento estornado quando a ação é estorno', () => {
    expect(
      describeAuditPayload({ action: 'SCORE_REVERSAL', payload: { points: -10, reversedEventId: 251 } }),
    ).toBe('−10 pontos · estorno do evento #251')
  })

  it('deve mostrar o valor anterior e o novo quando a ação é alteração de peso', () => {
    expect(
      describeAuditPayload({
        action: 'SCORING_RULE_UPDATE',
        payload: { eventType: 'IDEA_APPROVED', previousPoints: 50, newPoints: 60 },
      }),
    ).toBe('Ideia aprovada para avaliação: 50 → 60 pontos')
  })

  it('deve mostrar a transição quando a ação é mudança de status de ideia', () => {
    expect(
      describeAuditPayload({ action: 'IDEA_STATUS_CHANGE', payload: { from: 'SUBMITTED', to: 'REJECTED' } }),
    ).toBe('Enviada → Rejeitada')
  })

  it('deve usar travessão quando o payload está vazio', () => {
    expect(describeAuditPayload({ action: 'SCORE_ADJUSTMENT', payload: null })).toBe('—')
    expect(describeAuditPayload({ action: 'SCORE_REVERSAL', payload: {} })).toBe('—')
    expect(describeAuditPayload({ action: 'IDEA_STATUS_CHANGE', payload: {} })).toBe('—')
  })

  it('deve mostrar só o nome da regra quando faltam os valores do peso', () => {
    expect(describeAuditPayload({ action: 'SCORING_RULE_UPDATE', payload: { eventType: 'IDEA_SUBMITTED' } })).toBe(
      'Envio de ideia',
    )
  })

  it('deve usar travessão quando a ação é desconhecida', () => {
    expect(describeAuditPayload({ action: 'OTHER' as never, payload: {} })).toBe('—')
  })
})
