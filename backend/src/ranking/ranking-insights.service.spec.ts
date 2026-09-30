import { Logger } from '@nestjs/common';
import { resolveAiConfig } from '../ai/ai.config';
import {
  createAiProviderMock,
  type AiProviderMock,
} from '../ai/ai.test-utils';
import type { RankingInsightsInput } from '../ai/ai.types';
import {
  EMPTY_PERIOD_HEADLINE,
  HeuristicProvider,
} from '../ai/heuristic.provider';
import type { Clock } from '../common/clock/clock';
import { InvalidRequestError } from '../common/errors/domain-errors';
import type { RankingInsightsRepository } from './ranking-insights.repository';
import { RankingInsightsService } from './ranking-insights.service';
import type { RankingService } from './ranking.service';
import type { RankingResponse } from './ranking.types';

const NOW = new Date('2026-09-29T12:00:00.000Z');

function rankingResponse(): RankingResponse {
  return {
    period: 'month',
    year: 2026,
    month: 9,
    range: {
      start: '2026-09-01T00:00:00.000Z',
      end: '2026-10-01T00:00:00.000Z',
    },
    generatedAt: NOW.toISOString(),
    limit: 3,
    totalParticipants: 2,
    items: [
      {
        rank: 1,
        userId: 6,
        name: 'Bruno Costa',
        department: 'Engenharia',
        points: 260,
      },
      {
        rank: 2,
        userId: 5,
        name: 'Ana Lima',
        department: 'Financeiro',
        points: 60,
      },
    ],
  };
}

describe('RankingInsightsService', () => {
  let repository: jest.Mocked<
    Pick<
      RankingInsightsRepository,
      | 'findPeriodTotals'
      | 'findPointsByEventType'
      | 'findIdeaBreakdown'
      | 'findDepartmentTotals'
    >
  >;
  let ranking: { getRanking: jest.Mock };
  let provider: AiProviderMock;
  let heuristic: HeuristicProvider;
  let nowMs: number;

  function build(ttl = '600000'): RankingInsightsService {
    const clock: Clock = { now: () => new Date(nowMs) };
    return new RankingInsightsService(
      repository as unknown as RankingInsightsRepository,
      ranking as unknown as RankingService,
      provider,
      heuristic,
      resolveAiConfig({ insightsCacheTtlMs: ttl }, jest.fn()),
      clock,
    );
  }

  function sentInput(): RankingInsightsInput {
    const input = provider.summarizeRankingInsights.mock.calls[0]?.[0];
    if (!input) throw new Error('provider não foi chamado');
    return input;
  }

  beforeEach(() => {
    nowMs = NOW.getTime();
    repository = {
      findPeriodTotals: jest
        .fn()
        .mockResolvedValueOnce({ points: 320, participants: 2 })
        .mockResolvedValueOnce({ points: 100, participants: 1 }),
      findPointsByEventType: jest.fn().mockResolvedValue([
        { eventType: 'IDEA_SUBMITTED', events: 2, points: 20 },
        { eventType: 'IDEA_APPROVED', events: 2, points: 100 },
        { eventType: 'IDEA_IMPLEMENTED', events: 1, points: 200 },
      ]),
      findIdeaBreakdown: jest
        .fn()
        .mockResolvedValue([
          { category: 'PROCESS', status: 'IMPLEMENTED', count: 2 },
        ]),
      findDepartmentTotals: jest.fn().mockResolvedValue([
        { department: 'Engenharia', points: 260, participants: 1 },
        { department: 'Financeiro', points: 60, participants: 1 },
      ]),
    };
    ranking = { getRanking: jest.fn().mockResolvedValue(rankingResponse()) };
    provider = createAiProviderMock('claude');
    provider.summarizeRankingInsights.mockResolvedValue({
      headline: 'Setembro movimentado',
      highlights: ['Participante A lidera.'],
      provider: 'claude',
    });
    heuristic = new HeuristicProvider();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('deve devolver período, provider, insights e stats quando o período tem dados', async () => {
    const service = build();

    const result = await service.getInsights({
      period: 'month',
      year: 2026,
      month: 9,
    });

    expect(result).toMatchObject({
      period: 'month',
      year: 2026,
      month: 9,
      range: {
        start: '2026-09-01T00:00:00.000Z',
        end: '2026-10-01T00:00:00.000Z',
      },
      generatedAt: NOW.toISOString(),
      provider: 'claude',
      insights: {
        headline: 'Setembro movimentado',
        highlights: ['Participante A lidera.'],
      },
    });
    expect(result.stats).toBe(sentInput());
  });

  it('deve pedir o topo do ranking com o mesmo período e limite 3 quando gera', async () => {
    const service = build();

    await service.getInsights({ period: 'year', year: 2025 });

    expect(ranking.getRanking).toHaveBeenCalledWith({
      period: 'year',
      year: 2025,
      month: undefined,
      limit: 3,
    });
  });

  it('deve consultar os totais do período anterior quando gera', async () => {
    const service = build();

    const result = await service.getInsights({
      period: 'month',
      year: 2026,
      month: 1,
    });

    const previousPeriod = repository.findPeriodTotals.mock.calls[1]?.[0];
    expect(previousPeriod).toMatchObject({ year: 2025, month: 12 });
    expect(result.stats.previousPeriod).toEqual({
      periodLabel: 'dezembro de 2025',
      points: 100,
      participants: 1,
    });
  });

  it('deve enviar ao provider apenas dados agregados e pseudonimizados quando há ranking com nomes', async () => {
    const service = build();

    await service.getInsights({});

    const input = sentInput();
    expect(input.topParticipants).toEqual([
      { alias: 'Participante A', points: 260 },
      { alias: 'Participante B', points: 60 },
    ]);
    const serialized = JSON.stringify(input);
    expect(serialized).not.toContain('Bruno');
    expect(serialized).not.toContain('Ana Lima');
    expect(serialized).not.toMatch(/userId|"name"|email|@/);
    // Departamentos de 1 pessoa não vão ao provider (k-anonimato).
    expect(input.departments).toEqual([]);
    expect(serialized).not.toContain('Engenharia');
  });

  it('deve usar o mês atual quando nenhum filtro é informado', async () => {
    const service = build();

    const result = await service.getInsights({});

    expect(result).toMatchObject({ period: 'month', year: 2026, month: 9 });
  });

  it('deve reutilizar o cache sem nova consulta quando o mesmo período é pedido dentro do TTL', async () => {
    const service = build();
    const first = await service.getInsights({ period: 'year', year: 2026 });
    nowMs += 60_000;

    const second = await service.getInsights({ period: 'year', year: 2026 });

    expect(second).toBe(first);
    expect(provider.summarizeRankingInsights).toHaveBeenCalledTimes(1);
    expect(ranking.getRanking).toHaveBeenCalledTimes(1);
  });

  it('deve gerar de novo quando o TTL do cache expira', async () => {
    repository.findPeriodTotals.mockResolvedValue({
      points: 10,
      participants: 1,
    });
    const service = build('1000');
    await service.getInsights({ period: 'year', year: 2026 });
    nowMs += 1_000;

    const second = await service.getInsights({ period: 'year', year: 2026 });

    expect(provider.summarizeRankingInsights).toHaveBeenCalledTimes(2);
    expect(second.generatedAt).toBe(new Date(nowMs).toISOString());
  });

  it('deve separar o cache por período quando períodos diferentes são pedidos', async () => {
    repository.findPeriodTotals.mockResolvedValue({
      points: 10,
      participants: 1,
    });
    const service = build();

    await service.getInsights({ period: 'month', year: 2026, month: 8 });
    await service.getInsights({ period: 'month', year: 2026, month: 9 });

    expect(provider.summarizeRankingInsights).toHaveBeenCalledTimes(2);
  });

  it('deve responder nenhuma atividade sem chamar o provider quando o período está vazio', async () => {
    // Arrange
    repository.findPeriodTotals.mockReset();
    repository.findPeriodTotals.mockResolvedValue({
      points: 0,
      participants: 0,
    });
    repository.findPointsByEventType.mockResolvedValue([]);
    repository.findIdeaBreakdown.mockResolvedValue([]);
    repository.findDepartmentTotals.mockResolvedValue([]);
    ranking.getRanking.mockResolvedValue({ ...rankingResponse(), items: [] });
    const service = build();

    // Act
    const result = await service.getInsights({
      period: 'month',
      year: 2025,
      month: 12,
    });

    // Assert
    expect(provider.summarizeRankingInsights).not.toHaveBeenCalled();
    expect(result.provider).toBe('heuristic');
    expect(result.insights.headline).toBe(EMPTY_PERIOD_HEADLINE);
    expect(result.stats.totals).toEqual({
      points: 0,
      participants: 0,
      events: 0,
    });
  });

  it('deve usar o heurístico sem erro quando o provider lança', async () => {
    provider.summarizeRankingInsights.mockRejectedValue(
      new Error('timeout'),
    );
    const service = build();

    const result = await service.getInsights({});

    expect(result.provider).toBe('heuristic');
    expect(result.insights.headline).toBe(
      'Setembro de 2026: 320 pontos entre 2 participantes',
    );
  });

  it('deve lançar erro 400 sem consultar dados quando o filtro é ambíguo', async () => {
    const service = build();

    expect(() => service.getInsights({ period: 'month', year: 2026 })).toThrow(
      InvalidRequestError,
    );
    expect(ranking.getRanking).not.toHaveBeenCalled();
  });

  it('deve não guardar no cache quando a leitura dos dados falha', async () => {
    repository.findPointsByEventType.mockRejectedValueOnce(new Error('db'));
    const service = build();

    await expect(service.getInsights({ period: 'year' })).rejects.toThrow('db');
    repository.findPeriodTotals.mockResolvedValue({
      points: 10,
      participants: 1,
    });
    const retry = await service.getInsights({ period: 'year' });

    expect(retry.provider).toBe('claude');
  });
});
