import { InvalidRequestError } from '../common/errors/domain-errors';
import {
  assignRanks,
  findTiedUserIds,
  groupAvailablePeriods,
  orderStandings,
  resolveRankingPeriod,
} from './ranking.domain';
import type { StandingRow } from './ranking.types';

const NOW = new Date('2026-09-29T12:00:00.000Z');

function row(
  userId: number,
  points: number,
  name = `Usuário ${userId}`,
): StandingRow {
  return { userId, name, department: 'Engenharia', points };
}

describe('resolveRankingPeriod', () => {
  it('deve usar o mês atual UTC quando nenhum filtro é informado', () => {
    const period = resolveRankingPeriod({}, NOW);

    expect(period).toEqual({
      type: 'month',
      year: 2026,
      month: 9,
      start: new Date('2026-09-01T00:00:00.000Z'),
      end: new Date('2026-10-01T00:00:00.000Z'),
    });
  });

  it('deve usar o mês UTC quando o horário local ainda seria o mês anterior', () => {
    // 01/10 00:30 UTC = 30/09 21:30 em São Paulo
    const period = resolveRankingPeriod(
      {},
      new Date('2026-10-01T00:30:00.000Z'),
    );

    expect(period.month).toBe(10);
  });

  it('deve montar o intervalo do mês informado quando year e month são passados', () => {
    const period = resolveRankingPeriod(
      { period: 'month', year: 2025, month: 12 },
      NOW,
    );

    expect(period.start).toEqual(new Date('2025-12-01T00:00:00.000Z'));
    expect(period.end).toEqual(new Date('2026-01-01T00:00:00.000Z'));
  });

  it.each([{ year: 2026 }, { month: 8 }])(
    'deve lançar INCOMPLETE_PERIOD_FILTER quando period=month recebe só um dos campos (%p)',
    (query) => {
      expect(() =>
        resolveRankingPeriod({ period: 'month', ...query }, NOW),
      ).toThrow(
        expect.objectContaining({ code: 'INCOMPLETE_PERIOD_FILTER' }),
      );
    },
  );

  it('deve usar o ano atual UTC quando period=year sem year', () => {
    const period = resolveRankingPeriod({ period: 'year' }, NOW);

    expect(period).toEqual({
      type: 'year',
      year: 2026,
      month: null,
      start: new Date('2026-01-01T00:00:00.000Z'),
      end: new Date('2027-01-01T00:00:00.000Z'),
    });
  });

  it('deve usar o ano informado quando period=year com year', () => {
    expect(resolveRankingPeriod({ period: 'year', year: 2025 }, NOW).year).toBe(
      2025,
    );
  });

  it('deve lançar INVALID_PERIOD_FILTER quando period=year recebe month', () => {
    expect(() =>
      resolveRankingPeriod({ period: 'year', month: 3 }, NOW),
    ).toThrow(InvalidRequestError);
  });
});

describe('findTiedUserIds', () => {
  it('deve devolver os usuários que dividem a mesma pontuação quando há empate', () => {
    const rows = [row(1, 300), row(2, 230), row(3, 230), row(4, 100)];

    expect(findTiedUserIds(rows)).toEqual([2, 3]);
  });

  it('deve devolver lista vazia quando não há empate', () => {
    expect(findTiedUserIds([row(1, 30), row(2, 20)])).toEqual([]);
  });

  it('deve devolver lista vazia quando o período não tem dados', () => {
    expect(findTiedUserIds([])).toEqual([]);
  });
});

describe('orderStandings', () => {
  it('deve ordenar por pontos DESC quando não há empate', () => {
    const ordered = orderStandings([row(1, 10), row(2, 50), row(3, 30)], new Map());

    expect(ordered.map((r) => r.userId)).toEqual([2, 3, 1]);
  });

  it('deve colocar primeiro quem alcançou o total antes quando há empate de pontos', () => {
    // Arrange: "Zé" alcançou 230 antes de "Ana"
    const rows = [row(1, 230, 'Ana'), row(2, 230, 'Zé')];
    const reachedAt = new Map([
      [1, new Date('2026-08-30T13:44:00.000Z')],
      [2, new Date('2026-08-22T11:15:00.000Z')],
    ]);

    // Act
    const ordered = orderStandings(rows, reachedAt);

    // Assert
    expect(ordered.map((r) => r.userId)).toEqual([2, 1]);
  });

  it('deve desempatar por nome ASC ignorando acentos quando pontos e data são iguais', () => {
    const same = new Date('2026-08-01T00:00:00.000Z');
    const rows = [row(1, 50, 'Érica'), row(2, 50, 'Bruno'), row(3, 50, 'eduardo')];
    const reachedAt = new Map([
      [1, same],
      [2, same],
      [3, same],
    ]);

    const ordered = orderStandings(rows, reachedAt);

    expect(ordered.map((r) => r.name)).toEqual(['Bruno', 'eduardo', 'Érica']);
  });

  it('deve desempatar por userId quando pontos, data e nome são iguais', () => {
    const ordered = orderStandings(
      [row(9, 50, 'Ana'), row(4, 50, 'Ana')],
      new Map(),
    );

    expect(ordered.map((r) => r.userId)).toEqual([4, 9]);
  });

  it('deve colocar por último no grupo quem não tem data de alcance quando há empate', () => {
    const ordered = orderStandings(
      [row(1, 50, 'Ana'), row(2, 50, 'Bia')],
      new Map([[2, new Date('2026-01-01T00:00:00.000Z')]]),
    );

    expect(ordered.map((r) => r.userId)).toEqual([2, 1]);
  });

  it('deve manter totais negativos no fim do ranking quando há estorno no mês', () => {
    const ordered = orderStandings([row(1, -10), row(2, 0), row(3, 10)], new Map());

    expect(ordered.map((r) => r.points)).toEqual([10, 0, -10]);
  });

  it('não deve alterar o array recebido quando ordena', () => {
    const rows = [row(1, 10), row(2, 20)];

    orderStandings(rows, new Map());

    expect(rows.map((r) => r.userId)).toEqual([1, 2]);
  });
});

describe('assignRanks', () => {
  it('deve numerar posições sequenciais a partir de 1 quando recebe a lista ordenada', () => {
    const items = assignRanks([row(2, 230), row(1, 230), row(3, 10)]);

    expect(items.map((i) => [i.rank, i.userId])).toEqual([
      [1, 2],
      [2, 1],
      [3, 3],
    ]);
  });

  it('deve devolver lista vazia quando o período não tem dados', () => {
    expect(assignRanks([])).toEqual([]);
  });
});

describe('groupAvailablePeriods', () => {
  it('deve agrupar meses por ano em ordem decrescente quando há vários períodos', () => {
    const result = groupAvailablePeriods(
      [
        { year: 2025, month: 10 },
        { year: 2026, month: 1 },
        { year: 2026, month: 9 },
        { year: 2025, month: 11 },
      ],
      NOW,
    );

    expect(result).toEqual({
      current: { year: 2026, month: 9 },
      years: [
        { year: 2026, months: [9, 1] },
        { year: 2025, months: [11, 10] },
      ],
    });
  });

  it('deve devolver anos vazios e o mês atual quando não há dados', () => {
    expect(groupAvailablePeriods([], NOW)).toEqual({
      current: { year: 2026, month: 9 },
      years: [],
    });
  });
});
