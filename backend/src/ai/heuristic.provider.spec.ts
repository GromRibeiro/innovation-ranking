import { TARGET_SUMMARY_LENGTH } from './ai-text';
import { OTHER_DEPARTMENTS_LABEL, type RankingInsightsInput } from './ai.types';
import {
  EMPTY_PERIOD_HEADLINE,
  HeuristicProvider,
  classifyByKeywords,
  hasActivity,
  scoreCategories,
  summarizeByTemplate,
} from './heuristic.provider';

function insightsInput(
  overrides: Partial<RankingInsightsInput> = {},
): RankingInsightsInput {
  return {
    period: 'month',
    year: 2026,
    month: 9,
    periodLabel: 'setembro de 2026',
    totals: { points: 1000, participants: 8, events: 30 },
    pointsByEventType: [
      { eventType: 'IDEA_SUBMITTED', events: 20, points: 200 },
      { eventType: 'IDEA_IMPLEMENTED', events: 4, points: 800 },
    ],
    ideas: {
      submitted: 20,
      byCategory: [
        { category: 'PROCESS', count: 9 },
        { category: 'COST', count: 6 },
        { category: null, count: 5 },
      ],
      byStatus: [{ status: 'SUBMITTED', count: 20 }],
    },
    departments: [
      { department: 'Financeiro', points: 300, participants: 2 },
      { department: 'Tecnologia', points: 700, participants: 6 },
    ],
    topParticipants: [
      { alias: 'Participante A', points: 250 },
      { alias: 'Participante B', points: 200 },
    ],
    previousPeriod: {
      periodLabel: 'agosto de 2026',
      points: 800,
      participants: 7,
    },
    ...overrides,
  };
}

describe('HeuristicProvider', () => {
  const provider = new HeuristicProvider();

  describe('classifyIdea', () => {
    it.each([
      ['PROCESS', 'Automatizar a triagem de chamados', 'Usar RPA no fluxo.'],
      ['PRODUCT', 'Novo aplicativo para clientes', 'Coletar feedback no app.'],
      ['COST', 'Reduzir despesas com estoque', 'Evitar desperdício de compras.'],
      [
        'SUSTAINABILITY',
        'Painéis solares no escritório',
        'Diminuir o consumo de energia e reciclar resíduos.',
      ],
    ] as const)(
      'deve classificar como %s quando título e descrição têm palavras da categoria',
      async (expected, title, description) => {
        const result = await provider.classifyIdea({ title, description });

        expect(result.category).toBe(expected);
        expect(result.provider).toBe('heuristic');
      },
    );

    it('deve ignorar acentos e maiúsculas quando compara palavras-chave', async () => {
      const result = await provider.classifyIdea({
        title: 'REDUÇÃO DO CONSUMO DE ÁGUA',
        description: 'CAPTAÇÃO DE CHUVA E ENERGIA SOLAR.',
      });

      expect(result.category).toBe('SUSTAINABILITY');
    });

    it('deve classificar como OTHER quando não há nenhuma palavra-chave', async () => {
      const result = await provider.classifyIdea({
        title: 'Festa de fim de ano',
        description: 'Organizar a confraternização da equipe.',
      });

      expect(result.category).toBe('OTHER');
      expect(result.summary).toBe(
        'Iniciativa interna: festa de fim de ano.',
      );
    });

    it('deve dar mais peso ao título quando título e descrição apontam categorias diferentes', () => {
      const input = {
        title: 'Portal do cliente',
        description: 'Automatizar o processo.',
      };

      const scores = scoreCategories(input);

      expect(scores.PRODUCT).toBe(4);
      expect(scores.PROCESS).toBe(2);
      expect(classifyByKeywords(input)).toBe('PRODUCT');
    });

    it('deve desempatar pela ordem fixa de prioridade quando duas categorias empatam', () => {
      const result = classifyByKeywords({
        title: 'Estoque e processo',
        description: 'Sem mais detalhes relevantes.',
      });

      expect(result).toBe('COST');
    });

    it('deve produzir sempre o mesmo resultado quando a entrada é a mesma', async () => {
      const input = { title: 'Reciclagem de papel', description: 'Coleta.' };

      const first = await provider.classifyIdea(input);
      const second = await provider.classifyIdea(input);

      expect(second).toEqual(first);
    });

    it('deve montar o resumo pelo template da categoria quando classifica', async () => {
      const result = await provider.classifyIdea({
        title: 'Automatizar a triagem de chamados.',
        description: 'Fluxo mais rápido.',
      });

      expect(result.summary).toBe(
        'Melhoria de processo: automatizar a triagem de chamados.',
      );
    });
  });

  describe('summarizeByTemplate', () => {
    it('deve gerar resumo em uma linha e truncado quando o título é longo e tem quebras', () => {
      const title = `Linha um\r\n${'palavra '.repeat(60)}`;

      const summary = summarizeByTemplate('COST', title);

      expect(summary.length).toBeLessThanOrEqual(TARGET_SUMMARY_LENGTH);
      expect(summary).not.toMatch(/[\r\n]/);
      expect(summary.startsWith('Redução de custos: linha um palavra')).toBe(
        true,
      );
      expect(summary.endsWith('…')).toBe(true);
    });

    it('deve usar só o prefixo quando o título fica vazio', () => {
      expect(summarizeByTemplate('OTHER', '   ')).toBe('Iniciativa interna.');
    });
  });

  describe('summarizeRankingInsights', () => {
    it('deve informar nenhuma atividade quando o período está vazio', async () => {
      const input = insightsInput({
        totals: { points: 0, participants: 0, events: 0 },
        pointsByEventType: [],
        ideas: { submitted: 0, byCategory: [], byStatus: [] },
        departments: [],
        topParticipants: [],
      });

      const result = await provider.summarizeRankingInsights(input);

      expect(hasActivity(input)).toBe(false);
      expect(result).toEqual({
        headline: EMPTY_PERIOD_HEADLINE,
        highlights: [
          'Não houve pontuação nem ideias enviadas em setembro de 2026.',
        ],
        provider: 'heuristic',
      });
    });

    it('deve gerar título e destaques a partir dos números quando o período tem dados', async () => {
      const result = await provider.summarizeRankingInsights(insightsInput());

      expect(result.headline).toBe(
        'Setembro de 2026: 1.000 pontos entre 8 participantes',
      );
      expect(result.highlights).toEqual([
        'Participante A liderou com 250 pontos (25% do total).',
        'Projetos implementados foram a maior fonte de pontos: 800 pontos em 4 eventos.',
        '20 ideias enviadas; categoria mais frequente: Processo (9).',
        'Departamento com mais pontos: Tecnologia (700 pontos).',
        'Pontuação 25% maior que no período anterior (agosto de 2026).',
      ]);
    });

    it('deve limitar a cinco destaques quando há ajustes negativos além dos demais', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          pointsByEventType: [
            { eventType: 'IDEA_SUBMITTED', events: 20, points: 200 },
            { eventType: 'REVERSAL', events: 1, points: -50 },
          ],
        }),
      );

      expect(result.highlights).toHaveLength(5);
    });

    it('deve destacar ajustes e estornos quando retiram pontos e há espaço', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          topParticipants: [],
          departments: [],
          pointsByEventType: [
            { eventType: 'MANUAL_ADJUSTMENT', events: 1, points: -30 },
            { eventType: 'REVERSAL', events: 1, points: -1 },
          ],
        }),
      );

      expect(result.highlights).toContain(
        'Ajustes e estornos retiraram 31 pontos no período.',
      );
    });

    it('deve não destacar o grupo Outros departamentos quando ele tem mais pontos', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          departments: [
            { department: OTHER_DEPARTMENTS_LABEL, points: 900, participants: 5 },
            { department: 'Tecnologia', points: 100, participants: 3 },
          ],
        }),
      );

      expect(result.highlights).toContain(
        'Departamento com mais pontos: Tecnologia (100 pontos).',
      );
      expect(result.highlights.join(' ')).not.toContain(OTHER_DEPARTMENTS_LABEL);
    });

    it('deve formatar variações grandes com separador de milhar quando a alta passa de 999%', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          previousPeriod: { periodLabel: 'ano de 2025', points: 10, participants: 1 },
        }),
      );

      expect(result.highlights).toContain(
        'Pontuação 9.900% maior que no período anterior (ano de 2025).',
      );
    });

    it('deve indicar queda quando a pontuação é menor que a do período anterior', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          previousPeriod: {
            periodLabel: 'agosto de 2026',
            points: 2000,
            participants: 9,
          },
        }),
      );

      expect(result.highlights).toContain(
        'Pontuação 50% menor que no período anterior (agosto de 2026).',
      );
    });

    it('deve indicar estabilidade quando a pontuação é igual à do período anterior', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          previousPeriod: {
            periodLabel: 'agosto de 2026',
            points: 1000,
            participants: 8,
          },
        }),
      );

      expect(result.highlights).toContain(
        'Pontuação estável em relação ao período anterior (agosto de 2026).',
      );
    });

    it('deve informar ideias sem classificação quando nenhuma tem categoria', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          ideas: {
            submitted: 1,
            byCategory: [{ category: null, count: 1 }],
            byStatus: [{ status: 'SUBMITTED', count: 1 }],
          },
        }),
      );

      expect(result.highlights).toContain(
        '1 ideia enviada, ainda sem classificação.',
      );
    });

    it('deve omitir o percentual e a comparação quando não há pontos no período', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          totals: { points: 0, participants: 2, events: 2 },
          pointsByEventType: [],
          topParticipants: [{ alias: 'Participante A', points: 0 }],
          departments: [{ department: 'TI', points: 0, participants: 2 }],
          previousPeriod: {
            periodLabel: 'agosto de 2026',
            points: 0,
            participants: 0,
          },
        }),
      );

      expect(result.headline).toBe(
        'Setembro de 2026: 0 pontos entre 2 participantes',
      );
      expect(result.highlights).toEqual([
        '20 ideias enviadas; categoria mais frequente: Processo (9).',
      ]);
    });

    it('deve usar singular quando há um participante e um ponto', async () => {
      const result = await provider.summarizeRankingInsights(
        insightsInput({
          periodLabel: 'ano de 2026',
          totals: { points: 1, participants: 1, events: 1 },
        }),
      );

      expect(result.headline).toBe('Ano de 2026: 1 ponto entre 1 participante');
    });

    it('deve não citar nomes nem ids quando gera destaques do topo', async () => {
      const result = await provider.summarizeRankingInsights(insightsInput());

      const text = [result.headline, ...result.highlights].join(' ');
      expect(text).toContain('Participante A');
      expect(text).not.toMatch(/@|userId/);
    });
  });
});
