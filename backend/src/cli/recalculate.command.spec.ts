import type { RecalculationSummary } from '../recalculation/recalculation.types';
import {
  formatSummary,
  parseRecalculateArgs,
  runRecalculateCommand,
} from './recalculate.command';

function summary(
  overrides: Partial<RecalculationSummary> = {},
): RecalculationSummary {
  return {
    dryRun: false,
    startedAt: '2026-09-29T12:00:00.000Z',
    finishedAt: '2026-09-29T12:00:01.000Z',
    ledger: { events: 300, points: 12415 },
    aggregateBefore: { rows: 133, points: 12415 },
    aggregateAfter: { rows: 133, points: 12415 },
    divergences: { count: 0, items: [] },
    ...overrides,
  };
}

function output() {
  return { log: jest.fn(), error: jest.fn() };
}

describe('parseRecalculateArgs', () => {
  it('deve aplicar por padrão quando não há argumentos', () => {
    expect(parseRecalculateArgs([])).toEqual({ dryRun: false, json: false });
  });

  it('deve reconhecer --dry-run e --json quando informados', () => {
    expect(parseRecalculateArgs(['--json', '--dry-run'])).toEqual({
      dryRun: true,
      json: true,
    });
  });

  it('deve lançar erro quando há argumento desconhecido', () => {
    expect(() => parseRecalculateArgs(['--force'])).toThrow('--force');
  });
});

describe('formatSummary', () => {
  it('deve mostrar linhas antes/depois, pontos e zero divergências quando o agregado está correto', () => {
    const text = formatSummary(summary());

    expect(text).toContain('concluído');
    expect(text).toContain('Ledger: 300 eventos, 12415 pontos');
    expect(text).toContain('Agregado antes: 133 linhas, 12415 pontos');
    expect(text).toContain('Agregado depois: 133 linhas, 12415 pontos');
    expect(text).toContain('Divergências encontradas: 0');
  });

  it('deve indicar DRY RUN e o agregado esperado quando nada foi gravado', () => {
    const text = formatSummary(summary({ dryRun: true }));

    expect(text).toContain('DRY RUN');
    expect(text).toContain('Agregado esperado');
  });

  it('deve listar as divergências com traço para lado ausente quando existem', () => {
    const text = formatSummary(
      summary({
        divergences: {
          count: 1,
          items: [
            { userId: 3, year: 2026, month: 9, ledgerPoints: null, aggregatePoints: 5 },
          ],
        },
      }),
    );

    expect(text).toContain('user 3 2026-09: ledger=— agregado=5');
  });

  it('deve truncar a lista e sugerir --json quando há mais de 20 divergências', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({
      userId: i + 1,
      year: 2026,
      month: 1,
      ledgerPoints: 1,
      aggregatePoints: 2,
    }));

    const text = formatSummary(summary({ divergences: { count: 25, items } }));

    expect(text).toContain('... e mais 5 (use --json)');
    expect(text).not.toContain('user 21 ');
  });
});

describe('runRecalculateCommand', () => {
  it('deve executar o recálculo e imprimir o resumo com exit code 0 quando dá certo', async () => {
    // Arrange
    const service = { recalculate: jest.fn().mockResolvedValue(summary()) };
    const out = output();

    // Act
    const code = await runRecalculateCommand(service, [], out);

    // Assert
    expect(code).toBe(0);
    expect(service.recalculate).toHaveBeenCalledWith({ dryRun: false });
    expect(out.log).toHaveBeenCalledWith(expect.stringContaining('Divergências'));
  });

  it('deve imprimir JSON quando recebe --json', async () => {
    const service = { recalculate: jest.fn().mockResolvedValue(summary()) };
    const out = output();

    await runRecalculateCommand(service, ['--json', '--dry-run'], out);

    expect(service.recalculate).toHaveBeenCalledWith({ dryRun: true });
    expect(JSON.parse(out.log.mock.calls[0][0] as string)).toEqual(summary());
  });

  it('deve devolver exit code 1 sem executar quando o argumento é inválido', async () => {
    const service = { recalculate: jest.fn() };
    const out = output();

    const code = await runRecalculateCommand(service, ['--x'], out);

    expect(code).toBe(1);
    expect(service.recalculate).not.toHaveBeenCalled();
    expect(out.error).toHaveBeenCalledWith(expect.stringContaining('--x'));
  });

  it('deve devolver exit code 1 e avisar que nada foi gravado quando o recálculo falha', async () => {
    const service = {
      recalculate: jest.fn().mockRejectedValue(new Error('db down')),
    };
    const out = output();

    const code = await runRecalculateCommand(service, [], out);

    expect(code).toBe(1);
    expect(out.error).toHaveBeenCalledWith(
      expect.stringContaining('nenhuma alteração foi gravada'),
    );
  });
});
