import {
  MIN_DEPARTMENT_GROUP_SIZE,
  OTHER_DEPARTMENTS_LABEL,
  anonymizeDepartments,
  buildInsightsInput,
  formatPeriodLabel,
  participantAlias,
  previousPeriodOf,
  type InsightsInputParts,
} from './ranking-insights.domain';
import type { RankingPeriod } from './ranking.types';

const SEPTEMBER: RankingPeriod = {
  type: 'month',
  year: 2026,
  month: 9,
  start: new Date('2026-09-01T00:00:00.000Z'),
  end: new Date('2026-10-01T00:00:00.000Z'),
};

function parts(overrides: Partial<InsightsInputParts> = {}): InsightsInputParts {
  return {
    period: SEPTEMBER,
    totals: { points: 500, participants: 3 },
    eventTypes: [],
    ideas: [],
    departments: [],
    top: [],
    previousPeriod: previousPeriodOf(SEPTEMBER),
    previousTotals: { points: 0, participants: 0 },
    ...overrides,
  };
}

describe('ranking-insights.domain', () => {
  describe('formatPeriodLabel', () => {
    it('deve nomear o mês em pt-BR quando o período é mensal', () => {
      expect(formatPeriodLabel({ year: 2026, month: 3 })).toBe(
        'março de 2026',
      );
    });

    it('deve nomear o ano quando o período é anual', () => {
      expect(formatPeriodLabel({ year: 2025, month: null })).toBe(
        'ano de 2025',
      );
    });
  });

  describe('previousPeriodOf', () => {
    it('deve devolver o mês anterior quando o período é mensal', () => {
      const previous = previousPeriodOf(SEPTEMBER);

      expect(previous).toEqual({
        type: 'month',
        year: 2026,
        month: 8,
        start: new Date('2026-08-01T00:00:00.000Z'),
        end: new Date('2026-09-01T00:00:00.000Z'),
      });
    });

    it('deve devolver dezembro do ano anterior quando o período é janeiro', () => {
      const previous = previousPeriodOf({
        type: 'month',
        year: 2026,
        month: 1,
        start: new Date('2026-01-01T00:00:00.000Z'),
        end: new Date('2026-02-01T00:00:00.000Z'),
      });

      expect(previous).toMatchObject({ year: 2025, month: 12 });
      expect(previous.start.toISOString()).toBe('2025-12-01T00:00:00.000Z');
    });

    it('deve devolver o ano anterior quando o período é anual', () => {
      const previous = previousPeriodOf({
        type: 'year',
        year: 2026,
        month: null,
        start: new Date('2026-01-01T00:00:00.000Z'),
        end: new Date('2027-01-01T00:00:00.000Z'),
      });

      expect(previous).toEqual({
        type: 'year',
        year: 2025,
        month: null,
        start: new Date('2025-01-01T00:00:00.000Z'),
        end: new Date('2026-01-01T00:00:00.000Z'),
      });
    });
  });

  describe('participantAlias', () => {
    it('deve usar letras pela posição quando está entre as 26 primeiras', () => {
      expect([0, 1, 2, 25].map(participantAlias)).toEqual([
        'Participante A',
        'Participante B',
        'Participante C',
        'Participante Z',
      ]);
    });

    it('deve usar o número da posição quando passa de 26', () => {
      expect(participantAlias(26)).toBe('Participante 27');
    });
  });

  describe('buildInsightsInput', () => {
    it('deve pseudonimizar o topo sem nome, id nem departamento quando monta o input', () => {
      const top = [
        {
          rank: 1,
          userId: 6,
          name: 'Bruno Costa',
          department: 'Engenharia',
          points: 230,
        },
        {
          rank: 2,
          userId: 5,
          name: 'Ana Lima',
          department: 'Financeiro',
          points: 230,
        },
      ];

      const input = buildInsightsInput(parts({ top }));

      expect(input.topParticipants).toEqual([
        { alias: 'Participante A', points: 230 },
        { alias: 'Participante B', points: 230 },
      ]);
      const serialized = JSON.stringify(input);
      expect(serialized).not.toMatch(/Bruno|Ana Lima|userId|"name"|Engenharia/);
    });

    it('deve somar eventos e ordenar os tipos pelo ciclo quando há vários tipos', () => {
      const input = buildInsightsInput(
        parts({
          eventTypes: [
            { eventType: 'REVERSAL', events: 1, points: -10 },
            { eventType: 'IDEA_IMPLEMENTED', events: 2, points: 400 },
            { eventType: 'IDEA_SUBMITTED', events: 11, points: 110 },
          ],
        }),
      );

      expect(input.totals.events).toBe(14);
      expect(input.pointsByEventType.map((row) => row.eventType)).toEqual([
        'IDEA_SUBMITTED',
        'IDEA_IMPLEMENTED',
        'REVERSAL',
      ]);
    });

    it('deve agrupar ideias por categoria e por status quando recebe o cruzamento', () => {
      const input = buildInsightsInput(
        parts({
          ideas: [
            { category: 'COST', status: 'SUBMITTED', count: 2 },
            { category: null, status: 'SUBMITTED', count: 1 },
            { category: 'COST', status: 'IMPLEMENTED', count: 1 },
            { category: 'PROCESS', status: 'REJECTED', count: 3 },
          ],
        }),
      );

      expect(input.ideas).toEqual({
        submitted: 7,
        byCategory: [
          { category: 'PROCESS', count: 3 },
          { category: 'COST', count: 3 },
          { category: null, count: 1 },
        ],
        byStatus: [
          { status: 'SUBMITTED', count: 3 },
          { status: 'IMPLEMENTED', count: 1 },
          { status: 'REJECTED', count: 3 },
        ],
      });
    });

    it('deve incluir rótulos e totais do período anterior quando monta o input', () => {
      const input = buildInsightsInput(
        parts({
          departments: [{ department: 'TI', points: 500, participants: 3 }],
          previousTotals: { points: 400, participants: 2 },
        }),
      );

      expect(input).toMatchObject({
        period: 'month',
        year: 2026,
        month: 9,
        periodLabel: 'setembro de 2026',
        totals: { points: 500, participants: 3, events: 0 },
        departments: [{ department: 'TI', points: 500, participants: 3 }],
        previousPeriod: {
          periodLabel: 'agosto de 2026',
          points: 400,
          participants: 2,
        },
      });
    });

    it('deve gerar listas vazias quando o período não tem dados', () => {
      const input = buildInsightsInput(
        parts({ totals: { points: 0, participants: 0 } }),
      );

      expect(input.pointsByEventType).toEqual([]);
      expect(input.ideas).toEqual({ submitted: 0, byCategory: [], byStatus: [] });
      expect(input.topParticipants).toEqual([]);
    });
  });

  describe('anonymizeDepartments', () => {
    it('deve manter departamentos com o mínimo de participantes quando todos atingem o limite', () => {
      const result = anonymizeDepartments([
        { department: 'Produto', points: 300, participants: 3 },
        { department: 'Engenharia', points: 550, participants: 4 },
      ]);

      expect(result).toEqual([
        { department: 'Engenharia', points: 550, participants: 4 },
        { department: 'Produto', points: 300, participants: 3 },
      ]);
    });

    it('deve agrupar departamentos pequenos em Outros quando a soma atinge o mínimo', () => {
      const result = anonymizeDepartments([
        { department: 'Engenharia', points: 550, participants: 3 },
        { department: 'Recursos Humanos', points: 230, participants: 1 },
        { department: 'Comercial', points: 220, participants: 2 },
      ]);

      expect(result).toEqual([
        { department: 'Engenharia', points: 550, participants: 3 },
        { department: OTHER_DEPARTMENTS_LABEL, points: 450, participants: 3 },
      ]);
      expect(JSON.stringify(result)).not.toContain('Recursos Humanos');
    });

    it('deve omitir o grupo Outros quando ele também fica abaixo do mínimo', () => {
      const result = anonymizeDepartments([
        { department: 'Engenharia', points: 550, participants: 5 },
        { department: 'Recursos Humanos', points: 230, participants: 1 },
      ]);

      expect(result).toEqual([
        { department: 'Engenharia', points: 550, participants: 5 },
      ]);
    });

    it('deve desempatar por nome quando dois departamentos têm os mesmos pontos', () => {
      const result = anonymizeDepartments([
        { department: 'Produto', points: 100, participants: MIN_DEPARTMENT_GROUP_SIZE },
        { department: 'Comercial', points: 100, participants: MIN_DEPARTMENT_GROUP_SIZE },
      ]);

      expect(result.map((row) => row.department)).toEqual([
        'Comercial',
        'Produto',
      ]);
    });
  });
});
