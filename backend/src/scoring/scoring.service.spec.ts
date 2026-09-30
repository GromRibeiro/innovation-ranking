import {
  BusinessRuleViolationError,
  InvalidIdeaTransitionError,
  ScoringConfigurationError,
} from '../common/errors/domain-errors';
import { ScoringService } from './scoring.service';
import type {
  IdeaLifecycleState,
  IdeaStatus,
  ScoringRuleSnapshot,
} from './scoring.types';

const DEFAULT_RULES: readonly ScoringRuleSnapshot[] = [
  { eventType: 'IDEA_SUBMITTED', points: 10 },
  { eventType: 'IDEA_APPROVED', points: 50 },
  { eventType: 'IDEA_IMPLEMENTED', points: 200 },
];

const SUBMITTED_AT = new Date('2026-03-10T12:00:00.000Z');
const APPROVED_AT = new Date('2026-03-12T09:00:00.000Z');
const NOW = new Date('2026-03-20T15:30:00.000Z');

function idea(overrides: Partial<IdeaLifecycleState> = {}): IdeaLifecycleState {
  return {
    status: 'SUBMITTED',
    submittedAt: SUBMITTED_AT,
    approvedAt: null,
    implementedAt: null,
    rejectedAt: null,
    ...overrides,
  };
}

describe('ScoringService', () => {
  let service: ScoringService;

  beforeEach(() => {
    service = new ScoringService();
  });

  describe('calculatePoints (pesos)', () => {
    it('deve valer 10 pontos quando o evento é envio de ideia com a regra padrão', () => {
      // Arrange / Act
      const points = service.calculatePoints('IDEA_SUBMITTED', DEFAULT_RULES);

      // Assert
      expect(points).toBe(10);
    });

    it('deve valer 50 pontos quando o evento é aprovação para avaliação com a regra padrão', () => {
      const points = service.calculatePoints('IDEA_APPROVED', DEFAULT_RULES);

      expect(points).toBe(50);
    });

    it('deve valer 200 pontos quando o evento é implementação com a regra padrão', () => {
      const points = service.calculatePoints('IDEA_IMPLEMENTED', DEFAULT_RULES);

      expect(points).toBe(200);
    });

    it('deve usar o peso da regra configurada quando o peso difere do padrão', () => {
      // Arrange
      const rules: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_SUBMITTED', points: 15 },
      ];

      // Act
      const points = service.calculatePoints('IDEA_SUBMITTED', rules);

      // Assert
      expect(points).toBe(15);
    });

    it('deve aceitar peso zero quando a regra desativa a pontuação do evento', () => {
      const rules: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_APPROVED', points: 0 },
      ];

      expect(service.calculatePoints('IDEA_APPROVED', rules)).toBe(0);
    });

    it('deve lançar erro de configuração quando não há regra para o evento', () => {
      const rules: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_SUBMITTED', points: 10 },
      ];

      expect(() => service.calculatePoints('IDEA_IMPLEMENTED', rules)).toThrow(
        ScoringConfigurationError,
      );
    });

    it('deve lançar erro de configuração quando o peso da regra é negativo', () => {
      const rules: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_SUBMITTED', points: -5 },
      ];

      expect(() => service.calculatePoints('IDEA_SUBMITTED', rules)).toThrow(
        expect.objectContaining({ code: 'SCORING_RULE_INVALID' }),
      );
    });

    it('deve lançar erro de configuração quando o peso da regra não é inteiro', () => {
      const rules: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_SUBMITTED', points: 10.5 },
      ];

      expect(() => service.calculatePoints('IDEA_SUBMITTED', rules)).toThrow(
        ScoringConfigurationError,
      );
    });
  });

  describe('snapshot do peso', () => {
    it('deve manter os pontos do evento já calculado quando a regra muda depois', () => {
      // Arrange: evento calculado com a regra antiga (10)
      const oldEvent = {
        eventType: 'IDEA_SUBMITTED' as const,
        points: service.calculatePoints('IDEA_SUBMITTED', DEFAULT_RULES),
      };
      const newRules: ScoringRuleSnapshot[] = DEFAULT_RULES.map((r) =>
        r.eventType === 'IDEA_SUBMITTED' ? { ...r, points: 25 } : r,
      );

      // Act: novo evento calculado após a mudança
      const newEventPoints = service.calculatePoints(
        'IDEA_SUBMITTED',
        newRules,
      );

      // Assert
      expect(oldEvent.points).toBe(10);
      expect(newEventPoints).toBe(25);
    });

    it('deve somar o valor antigo e o novo quando há eventos antes e depois da mudança de peso', () => {
      // Arrange
      const before = service.calculatePoints('IDEA_APPROVED', DEFAULT_RULES);
      const changed: ScoringRuleSnapshot[] = [
        { eventType: 'IDEA_APPROVED', points: 80 },
      ];
      const after = service.calculatePoints('IDEA_APPROVED', changed);

      // Act
      const total = service.calculateTotal([
        { points: before },
        { points: after },
      ]);

      // Assert
      expect(total).toBe(130);
    });

    it('não deve alterar o array de regras recebido quando calcula pontos', () => {
      const rules = DEFAULT_RULES.map((r) => ({ ...r }));

      service.calculatePoints('IDEA_IMPLEMENTED', rules);

      expect(rules).toEqual(DEFAULT_RULES);
    });
  });

  describe('idempotência', () => {
    it('deve gerar o evento quando a ideia ainda não tem evento do mesmo tipo', () => {
      const existing = [{ eventType: 'IDEA_SUBMITTED' }];

      expect(
        service.shouldRecordAutomaticEvent('IDEA_APPROVED', existing),
      ).toBe(true);
    });

    it('não deve gerar o evento quando a ideia já tem evento automático do mesmo tipo', () => {
      const existing = [
        { eventType: 'IDEA_SUBMITTED' },
        { eventType: 'IDEA_APPROVED' },
      ];

      expect(
        service.shouldRecordAutomaticEvent('IDEA_APPROVED', existing),
      ).toBe(false);
    });

    it('deve gerar o evento quando a ideia não tem nenhum evento', () => {
      expect(service.shouldRecordAutomaticEvent('IDEA_SUBMITTED', [])).toBe(
        true,
      );
    });

    it('deve devolver o evento existente quando há duplicidade', () => {
      // Arrange
      const original = { id: 7, eventType: 'IDEA_SUBMITTED', points: 10 };

      // Act
      const found = service.findExistingAutomaticEvent('IDEA_SUBMITTED', [
        original,
      ]);

      // Assert
      expect(found).toBe(original);
    });

    it('não deve somar pontos quando o segundo evento igual da mesma ideia é ignorado', () => {
      // Arrange: primeiro evento gravado
      const ledger: { eventType: string; points: number }[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        if (service.shouldRecordAutomaticEvent('IDEA_IMPLEMENTED', ledger)) {
          ledger.push({
            eventType: 'IDEA_IMPLEMENTED',
            points: service.calculatePoints('IDEA_IMPLEMENTED', DEFAULT_RULES),
          });
        }
      }

      // Act
      const total = service.calculateTotal(ledger);

      // Assert
      expect(ledger).toHaveLength(1);
      expect(total).toBe(200);
    });
  });

  describe('transições de status', () => {
    const valid: [IdeaStatus, IdeaStatus][] = [
      ['SUBMITTED', 'APPROVED_FOR_EVALUATION'],
      ['SUBMITTED', 'REJECTED'],
      ['APPROVED_FOR_EVALUATION', 'IMPLEMENTED'],
      ['APPROVED_FOR_EVALUATION', 'REJECTED'],
    ];
    const invalid: [IdeaStatus, IdeaStatus][] = [
      ['SUBMITTED', 'SUBMITTED'],
      ['SUBMITTED', 'IMPLEMENTED'],
      ['APPROVED_FOR_EVALUATION', 'SUBMITTED'],
      ['APPROVED_FOR_EVALUATION', 'APPROVED_FOR_EVALUATION'],
      ['IMPLEMENTED', 'SUBMITTED'],
      ['IMPLEMENTED', 'APPROVED_FOR_EVALUATION'],
      ['IMPLEMENTED', 'REJECTED'],
      ['IMPLEMENTED', 'IMPLEMENTED'],
      ['REJECTED', 'SUBMITTED'],
      ['REJECTED', 'APPROVED_FOR_EVALUATION'],
      ['REJECTED', 'IMPLEMENTED'],
      ['REJECTED', 'REJECTED'],
    ];

    it.each(valid)(
      'deve permitir a transição quando vai de %s para %s',
      (from, to) => {
        expect(service.canTransition(from, to)).toBe(true);
      },
    );

    it.each(invalid)(
      'deve rejeitar a transição quando vai de %s para %s',
      (from, to) => {
        expect(service.canTransition(from, to)).toBe(false);
      },
    );

    it('deve lançar InvalidIdeaTransitionError com as transições permitidas quando a transição é inválida', () => {
      // Arrange
      const current = idea({ status: 'SUBMITTED' });

      // Act
      const act = () => service.planStatusChange(current, 'IMPLEMENTED', NOW);

      // Assert
      expect(act).toThrow(InvalidIdeaTransitionError);
      expect(act).toThrow(
        expect.objectContaining({
          code: 'INVALID_STATUS_TRANSITION',
          details: {
            from: 'SUBMITTED',
            to: 'IMPLEMENTED',
            allowed: ['APPROVED_FOR_EVALUATION', 'REJECTED'],
          },
        }),
      );
    });

    it('deve listar nenhuma transição quando a ideia está em status final', () => {
      expect(service.allowedTransitions('IMPLEMENTED')).toEqual([]);
    });
  });

  describe('eventForStatus', () => {
    it.each([
      ['SUBMITTED', 'IDEA_SUBMITTED'],
      ['APPROVED_FOR_EVALUATION', 'IDEA_APPROVED'],
      ['IMPLEMENTED', 'IDEA_IMPLEMENTED'],
    ] as const)(
      'deve gerar o evento correspondente quando o status é %s',
      (status, expected) => {
        expect(service.eventForStatus(status)).toBe(expected);
      },
    );

    it('não deve gerar evento quando o status é REJECTED', () => {
      expect(service.eventForStatus('REJECTED')).toBeNull();
    });
  });

  describe('planStatusChange', () => {
    it('deve preencher approvedAt e gerar IDEA_APPROVED quando a ideia é aprovada', () => {
      const plan = service.planStatusChange(
        idea(),
        'APPROVED_FOR_EVALUATION',
        NOW,
      );

      expect(plan).toEqual({
        status: 'APPROVED_FOR_EVALUATION',
        changedAt: NOW,
        dates: { approvedAt: NOW },
        eventType: 'IDEA_APPROVED',
      });
    });

    it('deve preencher implementedAt e gerar IDEA_IMPLEMENTED quando a ideia aprovada é implementada', () => {
      const current = idea({
        status: 'APPROVED_FOR_EVALUATION',
        approvedAt: APPROVED_AT,
      });

      const plan = service.planStatusChange(current, 'IMPLEMENTED', NOW);

      expect(plan).toEqual({
        status: 'IMPLEMENTED',
        changedAt: NOW,
        dates: { implementedAt: NOW },
        eventType: 'IDEA_IMPLEMENTED',
      });
    });

    it('deve preencher rejectedAt sem gerar evento quando a ideia enviada é rejeitada', () => {
      const plan = service.planStatusChange(idea(), 'REJECTED', NOW);

      expect(plan).toEqual({
        status: 'REJECTED',
        changedAt: NOW,
        dates: { rejectedAt: NOW },
        eventType: null,
      });
    });

    it('deve preencher rejectedAt sem gerar evento quando a ideia aprovada é rejeitada', () => {
      const current = idea({
        status: 'APPROVED_FOR_EVALUATION',
        approvedAt: APPROVED_AT,
      });

      const plan = service.planStatusChange(current, 'REJECTED', NOW);

      expect(plan.dates).toEqual({ rejectedAt: NOW });
      expect(plan.eventType).toBeNull();
    });

    it('deve usar a data da etapa anterior quando o relógio está atrás dela', () => {
      // Arrange: submittedAt no "futuro" em relação ao relógio
      const late = new Date('2026-03-01T00:00:00.000Z');

      // Act
      const plan = service.planStatusChange(
        idea(),
        'APPROVED_FOR_EVALUATION',
        late,
      );

      // Assert (respeita ideas_dates_order_chk: approved_at >= submitted_at)
      expect(plan.changedAt).toEqual(SUBMITTED_AT);
      expect(plan.dates.approvedAt).toEqual(SUBMITTED_AT);
    });

    it('deve usar approvedAt quando o relógio está antes da aprovação ao implementar', () => {
      const current = idea({
        status: 'APPROVED_FOR_EVALUATION',
        approvedAt: APPROVED_AT,
      });
      const early = new Date('2026-03-11T00:00:00.000Z');

      const plan = service.planStatusChange(current, 'IMPLEMENTED', early);

      expect(plan.dates.implementedAt).toEqual(APPROVED_AT);
    });
  });

  describe('stageDateFor', () => {
    const implemented = idea({
      status: 'IMPLEMENTED',
      approvedAt: APPROVED_AT,
      implementedAt: NOW,
    });

    it('deve devolver submittedAt quando o evento é IDEA_SUBMITTED', () => {
      expect(service.stageDateFor('IDEA_SUBMITTED', idea())).toEqual(
        SUBMITTED_AT,
      );
    });

    it('deve devolver approvedAt quando o evento é IDEA_APPROVED e a ideia foi aprovada', () => {
      expect(service.stageDateFor('IDEA_APPROVED', implemented)).toEqual(
        APPROVED_AT,
      );
    });

    it('deve devolver implementedAt quando o evento é IDEA_IMPLEMENTED e a ideia foi implementada', () => {
      expect(service.stageDateFor('IDEA_IMPLEMENTED', implemented)).toEqual(
        NOW,
      );
    });

    it('deve devolver null quando a ideia ainda não alcançou a etapa do evento', () => {
      expect(service.stageDateFor('IDEA_IMPLEMENTED', idea())).toBeNull();
    });
  });

  describe('monthKeyUtc', () => {
    it('deve usar o mês em UTC quando o horário local seria de outro mês', () => {
      // 2026-01-31 23:30 em São Paulo (UTC-3) = 2026-02-01 02:30 UTC
      const key = service.monthKeyUtc(new Date('2026-02-01T02:30:00.000Z'));

      expect(key).toEqual({ year: 2026, month: 2 });
    });

    it('deve devolver mês 12 quando a data é dezembro', () => {
      expect(service.monthKeyUtc(new Date('2025-12-31T23:59:59.999Z'))).toEqual(
        {
          year: 2025,
          month: 12,
        },
      );
    });
  });

  describe('ajustes, estornos e total (pontos negativos)', () => {
    it('deve reduzir o total quando há MANUAL_ADJUSTMENT negativo', () => {
      // Arrange
      const ledger = [
        { eventType: 'IDEA_SUBMITTED', points: 10 },
        { eventType: 'IDEA_APPROVED', points: 50 },
        {
          eventType: 'MANUAL_ADJUSTMENT',
          points: service.validateAdjustmentPoints(-15),
        },
      ];

      // Act
      const total = service.calculateTotal(ledger);

      // Assert
      expect(total).toBe(45);
    });

    it('deve zerar a contribuição do evento quando ele é estornado', () => {
      // Arrange
      const original = { eventType: 'IDEA_IMPLEMENTED' as const, points: 200 };
      const reversal = {
        eventType: 'REVERSAL' as const,
        points: service.calculateReversalPoints(original),
      };

      // Act
      const total = service.calculateTotal([
        { points: 10 },
        original,
        reversal,
      ]);

      // Assert
      expect(reversal.points).toBe(-200);
      expect(total).toBe(10);
    });

    it('deve devolver pontos positivos quando estorna um ajuste negativo', () => {
      const points = service.calculateReversalPoints({
        eventType: 'MANUAL_ADJUSTMENT',
        points: -30,
      });

      expect(points).toBe(30);
    });

    it('deve lançar erro quando se tenta estornar um estorno', () => {
      const act = () =>
        service.calculateReversalPoints({ eventType: 'REVERSAL', points: -10 });

      expect(act).toThrow(BusinessRuleViolationError);
      expect(act).toThrow(
        expect.objectContaining({ code: 'CANNOT_REVERSE_REVERSAL' }),
      );
    });

    it('deve devolver zero (e não -0) quando estorna um evento de 0 pontos', () => {
      const points = service.calculateReversalPoints({
        eventType: 'IDEA_APPROVED',
        points: 0,
      });

      expect(Object.is(points, 0)).toBe(true);
    });

    it('deve lançar erro quando o ajuste é zero', () => {
      expect(() => service.validateAdjustmentPoints(0)).toThrow(
        expect.objectContaining({ code: 'INVALID_ADJUSTMENT_POINTS' }),
      );
    });

    it('deve lançar erro quando o ajuste não é inteiro', () => {
      expect(() => service.validateAdjustmentPoints(2.5)).toThrow(
        BusinessRuleViolationError,
      );
    });

    it.each([10_000, -10_000])(
      'deve aceitar o ajuste quando o valor %p está no limite',
      (points) => {
        expect(service.validateAdjustmentPoints(points)).toBe(points);
      },
    );

    it.each([10_001, -10_001])(
      'deve lançar ADJUSTMENT_OUT_OF_RANGE quando o ajuste %p passa do limite',
      (points) => {
        expect(() => service.validateAdjustmentPoints(points)).toThrow(
          expect.objectContaining({ code: 'ADJUSTMENT_OUT_OF_RANGE' }),
        );
      },
    );

    it('deve devolver zero quando não há eventos no período', () => {
      expect(service.calculateTotal([])).toBe(0);
    });
  });

  describe('validateRulePoints', () => {
    it.each([0, 75, 10_000])(
      'deve aceitar o peso quando o valor %p está no intervalo',
      (points) => {
        expect(service.validateRulePoints(points)).toBe(points);
      },
    );

    it.each([-1, 10_001, 1.5])(
      'deve lançar INVALID_RULE_POINTS quando o peso é %p',
      (points) => {
        expect(() => service.validateRulePoints(points)).toThrow(
          expect.objectContaining({ code: 'INVALID_RULE_POINTS' }),
        );
      },
    );
  });

  describe('isAutomaticEventType', () => {
    it.each(['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'])(
      'deve reconhecer %s como automático',
      (type) => {
        expect(service.isAutomaticEventType(type)).toBe(true);
      },
    );

    it.each(['MANUAL_ADJUSTMENT', 'REVERSAL', 'OTHER'])(
      'não deve reconhecer %s como automático',
      (type) => {
        expect(service.isAutomaticEventType(type)).toBe(false);
      },
    );
  });
});
