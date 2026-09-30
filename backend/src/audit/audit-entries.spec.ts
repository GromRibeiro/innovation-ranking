import {
  ideaStatusChangeAuditEntry,
  scoreAuditEntry,
  scoringRuleAuditEntry,
} from './audit-entries';

const OCCURRED_AT = new Date('2026-09-29T12:00:00.000Z');

describe('scoreAuditEntry', () => {
  it('deve montar SCORE_ADJUSTMENT com alvo no usuário pontuado quando o evento é um ajuste', () => {
    const entry = scoreAuditEntry(
      {
        id: 302,
        userId: 5,
        eventType: 'MANUAL_ADJUSTMENT',
        points: -25,
        occurredAt: OCCURRED_AT,
        justification: 'Correção de pontos duplicados',
        reversedEventId: null,
      },
      31,
    );

    expect(entry).toEqual({
      actorId: 31,
      action: 'SCORE_ADJUSTMENT',
      targetType: 'USER',
      targetId: 5,
      justification: 'Correção de pontos duplicados',
      payload: {
        scoreEventId: 302,
        eventType: 'MANUAL_ADJUSTMENT',
        points: -25,
        occurredAt: OCCURRED_AT.toISOString(),
      },
    });
  });

  it('deve montar SCORE_REVERSAL com o evento estornado no payload quando o evento é um estorno', () => {
    const entry = scoreAuditEntry(
      {
        id: 303,
        userId: 5,
        eventType: 'REVERSAL',
        points: -10,
        occurredAt: OCCURRED_AT,
        justification: 'Ideia duplicada no sistema',
        reversedEventId: 251,
      },
      31,
    );

    expect(entry.action).toBe('SCORE_REVERSAL');
    expect(entry.payload).toMatchObject({ scoreEventId: 303, reversedEventId: 251 });
  });

  it('deve usar justificativa vazia quando o evento não tem justificativa (o banco rejeita)', () => {
    const entry = scoreAuditEntry(
      {
        id: 1,
        userId: 1,
        eventType: 'MANUAL_ADJUSTMENT',
        points: 1,
        occurredAt: OCCURRED_AT,
        justification: null,
        reversedEventId: null,
      },
      31,
    );

    expect(entry.justification).toBe('');
  });
});

describe('scoringRuleAuditEntry', () => {
  it('deve registrar valor anterior e novo com alvo na regra quando o peso muda', () => {
    const entry = scoringRuleAuditEntry({
      ruleId: 2,
      eventType: 'IDEA_APPROVED',
      previousPoints: 50,
      newPoints: 60,
      actorId: 31,
      justification: 'Incentivo trimestral',
    });

    expect(entry).toEqual({
      actorId: 31,
      action: 'SCORING_RULE_UPDATE',
      targetType: 'SCORING_RULE',
      targetId: 2,
      justification: 'Incentivo trimestral',
      payload: { eventType: 'IDEA_APPROVED', previousPoints: 50, newPoints: 60 },
    });
  });
});

describe('ideaStatusChangeAuditEntry', () => {
  it('deve montar IDEA_STATUS_CHANGE com alvo na ideia e payload from/to/autor/evento quando o admin avança a ideia', () => {
    // Act
    const entry = ideaStatusChangeAuditEntry({
      ideaId: 42,
      from: 'SUBMITTED',
      to: 'APPROVED_FOR_EVALUATION',
      authorId: 7,
      scoreEventId: 100,
      actorId: 31,
      justification: 'Aprovada pelo comitê de inovação.',
    });

    // Assert
    expect(entry).toEqual({
      actorId: 31,
      action: 'IDEA_STATUS_CHANGE',
      targetType: 'IDEA',
      targetId: 42,
      justification: 'Aprovada pelo comitê de inovação.',
      payload: {
        from: 'SUBMITTED',
        to: 'APPROVED_FOR_EVALUATION',
        authorId: 7,
        scoreEventId: 100,
      },
    });
  });

  it('deve gravar scoreEventId null quando a transição não gera evento', () => {
    const entry = ideaStatusChangeAuditEntry({
      ideaId: 42,
      from: 'SUBMITTED',
      to: 'REJECTED',
      authorId: 7,
      scoreEventId: null,
      actorId: 31,
      justification: 'Fora do escopo do programa.',
    });

    expect(entry.payload).toMatchObject({ scoreEventId: null, to: 'REJECTED' });
  });
});
