/** Total de um usuário num mês UTC (do ledger ou do agregado). */
export interface MonthlyAggregateRow {
  userId: number;
  year: number;
  month: number;
  points: number;
}

/** Diferença entre ledger e agregado; null = linha ausente de um dos lados. */
export interface AggregateDivergence {
  userId: number;
  year: number;
  month: number;
  ledgerPoints: number | null;
  aggregatePoints: number | null;
}

export interface RecalculationSummary {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  ledger: { events: number; points: number };
  aggregateBefore: { rows: number; points: number };
  /** No dry run: como o agregado ficaria (nada é gravado). */
  aggregateAfter: { rows: number; points: number };
  divergences: { count: number; items: AggregateDivergence[] };
}
