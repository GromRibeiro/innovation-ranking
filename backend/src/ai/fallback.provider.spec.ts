import { Logger } from '@nestjs/common';
import { AiProviderError } from './ai.errors';
import { createAiProviderMock, type AiProviderMock } from './ai.test-utils';
import type { RankingInsightsInput } from './ai.types';
import { FallbackAiProvider } from './fallback.provider';
import { HeuristicProvider } from './heuristic.provider';

const IDEA = {
  title: 'Reduzir despesas com estoque',
  description: 'Contato: ana@empresa.com',
};

const STATS = {
  periodLabel: 'setembro de 2026',
  totals: { points: 10, participants: 1, events: 1 },
} as unknown as RankingInsightsInput;

describe('FallbackAiProvider', () => {
  let primary: AiProviderMock;
  let fallback: AiProviderMock;
  let provider: FallbackAiProvider;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    primary = createAiProviderMock('claude');
    const heuristic = new HeuristicProvider();
    fallback = createAiProviderMock('heuristic');
    fallback.classifyIdea.mockImplementation((input) =>
      heuristic.classifyIdea(input),
    );
    fallback.summarizeRankingInsights.mockResolvedValue({
      headline: 'H',
      highlights: ['a'],
      provider: 'heuristic',
    });
    provider = new FallbackAiProvider(primary, fallback);
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('deve expor o nome do provider primário quando consultado', () => {
    expect(provider.name).toBe('claude');
  });

  it('deve devolver o resultado do Claude quando a chamada funciona', async () => {
    primary.classifyIdea.mockResolvedValue({
      category: 'COST',
      summary: 'Resumo do Claude.',
      provider: 'claude',
    });

    const result = await provider.classifyIdea(IDEA);

    expect(result.provider).toBe('claude');
    expect(fallback.classifyIdea).not.toHaveBeenCalled();
  });

  it('deve usar o heurístico com provider heuristic quando o Claude falha', async () => {
    primary.classifyIdea.mockRejectedValue(
      new AiProviderError('claude', 'timeout'),
    );

    const result = await provider.classifyIdea(IDEA);

    expect(result).toEqual({
      category: 'COST',
      summary: 'Redução de custos: reduzir despesas com estoque.',
      provider: 'heuristic',
    });
  });

  it('deve logar o motivo sem o conteúdo da ideia quando faz fallback', async () => {
    primary.classifyIdea.mockRejectedValue(
      new AiProviderError('claude', 'rate_limited', 429),
    );

    await provider.classifyIdea(IDEA);

    expect(warnSpy).toHaveBeenCalledWith({
      event: 'ai.provider_fallback',
      operation: 'classify_idea',
      provider: 'claude',
      fallback: 'heuristic',
      errorType: 'AiProviderError',
      reason: 'rate_limited',
      status: 429,
    });
    const logged = JSON.stringify(warnSpy.mock.calls);
    expect(logged).not.toContain(IDEA.title);
    expect(logged).not.toContain('ana@empresa.com');
  });

  it('deve usar o heurístico nos insights quando o Claude falha', async () => {
    primary.summarizeRankingInsights.mockRejectedValue(new Error('down'));

    const result = await provider.summarizeRankingInsights(STATS);

    expect(result.provider).toBe('heuristic');
    expect(fallback.summarizeRankingInsights).toHaveBeenCalledWith(STATS);
  });

  it('deve devolver os insights do Claude quando a chamada funciona', async () => {
    primary.summarizeRankingInsights.mockResolvedValue({
      headline: 'C',
      highlights: ['c'],
      provider: 'claude',
    });

    const result = await provider.summarizeRankingInsights(STATS);

    expect(result.provider).toBe('claude');
    expect(fallback.summarizeRankingInsights).not.toHaveBeenCalled();
  });

  it('deve propagar o erro quando o fallback também falha', async () => {
    primary.classifyIdea.mockRejectedValue(new Error('down'));
    fallback.classifyIdea.mockRejectedValue(
      new AiProviderError('heuristic', 'unknown'),
    );

    await expect(provider.classifyIdea(IDEA)).rejects.toMatchObject({
      provider: 'heuristic',
    });
  });
});
