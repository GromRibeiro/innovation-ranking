import type { RankingInsightsService } from './ranking-insights.service';
import { RankingController } from './ranking.controller';
import type { RankingService } from './ranking.service';

describe('RankingController', () => {
  function setup() {
    const service = {
      getRanking: jest.fn().mockResolvedValue({ items: [] }),
      getAvailablePeriods: jest.fn().mockResolvedValue({ years: [] }),
    };
    const insights = {
      getInsights: jest.fn().mockResolvedValue({ provider: 'heuristic' }),
    };
    return {
      service,
      insights,
      controller: new RankingController(
        service as unknown as RankingService,
        insights as unknown as RankingInsightsService,
      ),
    };
  }

  it('deve repassar os filtros da query ao service quando recebe GET /ranking', async () => {
    const { service, controller } = setup();

    await controller.getRanking({ period: 'year', year: 2025, limit: 10 });

    expect(service.getRanking).toHaveBeenCalledWith({
      period: 'year',
      year: 2025,
      month: undefined,
      limit: 10,
    });
  });

  it('deve devolver os períodos do service quando recebe GET /ranking/periods', async () => {
    const { service, controller } = setup();

    const result = await controller.getPeriods();

    expect(result).toEqual({ years: [] });
    expect(service.getAvailablePeriods).toHaveBeenCalledTimes(1);
  });

  it('deve repassar somente os filtros de período ao service quando recebe GET /ranking/insights', async () => {
    const { insights, controller } = setup();

    const result = await controller.getInsights({
      period: 'month',
      year: 2026,
      month: 9,
    });

    expect(insights.getInsights).toHaveBeenCalledWith({
      period: 'month',
      year: 2026,
      month: 9,
    });
    expect(result).toEqual({ provider: 'heuristic' });
  });
});
