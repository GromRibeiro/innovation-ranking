import { findDivergences, sumPoints } from './recalculation.domain';

describe('findDivergences', () => {
  it('não deve apontar divergência quando ledger e agregado batem', () => {
    const rows = [
      { userId: 1, year: 2026, month: 8, points: 230 },
      { userId: 1, year: 2026, month: 9, points: -10 },
    ];

    expect(findDivergences(rows, [...rows])).toEqual([]);
  });

  it('deve apontar a diferença quando o total do agregado difere do ledger', () => {
    const result = findDivergences(
      [{ userId: 1, year: 2026, month: 8, points: 230 }],
      [{ userId: 1, year: 2026, month: 8, points: 240 }],
    );

    expect(result).toEqual([
      { userId: 1, year: 2026, month: 8, ledgerPoints: 230, aggregatePoints: 240 },
    ]);
  });

  it('deve apontar linha ausente no agregado quando o ledger tem eventos no mês', () => {
    const result = findDivergences(
      [{ userId: 2, year: 2026, month: 1, points: 10 }],
      [],
    );

    expect(result).toEqual([
      { userId: 2, year: 2026, month: 1, ledgerPoints: 10, aggregatePoints: null },
    ]);
  });

  it('deve apontar linha órfã no agregado quando o ledger não tem eventos no mês', () => {
    const result = findDivergences(
      [],
      [{ userId: 3, year: 2025, month: 12, points: 0 }],
    );

    expect(result).toEqual([
      { userId: 3, year: 2025, month: 12, ledgerPoints: null, aggregatePoints: 0 },
    ]);
  });

  it('deve ordenar as divergências por usuário, ano e mês', () => {
    const result = findDivergences(
      [
        { userId: 2, year: 2026, month: 1, points: 1 },
        { userId: 1, year: 2026, month: 2, points: 1 },
        { userId: 1, year: 2025, month: 12, points: 1 },
      ],
      [],
    );

    expect(result.map((d) => [d.userId, d.year, d.month])).toEqual([
      [1, 2025, 12],
      [1, 2026, 2],
      [2, 2026, 1],
    ]);
  });
});

describe('sumPoints', () => {
  it('deve somar pontos negativos e positivos', () => {
    expect(sumPoints([{ points: 50 }, { points: -20 }])).toBe(30);
  });

  it('deve devolver zero quando não há linhas', () => {
    expect(sumPoints([])).toBe(0);
  });
});
