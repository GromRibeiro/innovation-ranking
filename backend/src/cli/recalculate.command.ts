import type { RecalculationService } from '../recalculation/recalculation.service';
import type { RecalculationSummary } from '../recalculation/recalculation.types';

const MAX_DIVERGENCES_PRINTED = 20;

export interface RecalculateArgs {
  dryRun: boolean;
  json: boolean;
}

/** `--dry-run` só compara; `--json` imprime o resumo completo em JSON. */
export function parseRecalculateArgs(argv: readonly string[]): RecalculateArgs {
  const unknown = argv.filter((a) => a !== '--dry-run' && a !== '--json');
  if (unknown.length > 0) {
    throw new Error(
      `Argumento(s) desconhecido(s): ${unknown.join(' ')}. Use --dry-run e/ou --json.`,
    );
  }
  return { dryRun: argv.includes('--dry-run'), json: argv.includes('--json') };
}

/** Resumo legível do comando (sem dados pessoais: apenas ids e números). */
export function formatSummary(summary: RecalculationSummary): string {
  const { ledger, aggregateBefore, aggregateAfter, divergences } = summary;
  const lines = [
    summary.dryRun
      ? 'Recálculo de user_monthly_scores (DRY RUN: nada foi gravado)'
      : 'Recálculo de user_monthly_scores concluído (transação confirmada)',
    `Ledger: ${ledger.events} eventos, ${ledger.points} pontos`,
    `Agregado antes: ${aggregateBefore.rows} linhas, ${aggregateBefore.points} pontos`,
    `Agregado ${summary.dryRun ? 'esperado' : 'depois'}: ${aggregateAfter.rows} linhas, ${aggregateAfter.points} pontos`,
    `Divergências encontradas: ${divergences.count}`,
  ];
  for (const d of divergences.items.slice(0, MAX_DIVERGENCES_PRINTED)) {
    lines.push(
      `  user ${d.userId} ${d.year}-${String(d.month).padStart(2, '0')}: ledger=${d.ledgerPoints ?? '—'} agregado=${d.aggregatePoints ?? '—'}`,
    );
  }
  if (divergences.count > MAX_DIVERGENCES_PRINTED) {
    lines.push(
      `  ... e mais ${divergences.count - MAX_DIVERGENCES_PRINTED} (use --json)`,
    );
  }
  return lines.join('\n');
}

/** Executa o comando e devolve o exit code (0 = ok, 1 = erro). */
export async function runRecalculateCommand(
  service: Pick<RecalculationService, 'recalculate'>,
  argv: readonly string[],
  out: { log: (text: string) => void; error: (text: string) => void },
): Promise<number> {
  let args: RecalculateArgs;
  try {
    args = parseRecalculateArgs(argv);
  } catch (error) {
    out.error((error as Error).message);
    return 1;
  }
  try {
    const summary = await service.recalculate({ dryRun: args.dryRun });
    out.log(
      args.json ? JSON.stringify(summary, null, 2) : formatSummary(summary),
    );
    return 0;
  } catch (error) {
    out.error(
      `Falha no recálculo (nenhuma alteração foi gravada): ${(error as Error).message}`,
    );
    return 1;
  }
}
