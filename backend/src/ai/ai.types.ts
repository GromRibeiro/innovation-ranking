/**
 * Tipos de domínio do módulo de IA. Não dependem do SDK do provider nem do
 * Prisma: os providers traduzem de/para esses tipos.
 */

/** Categorias de ideia (espelham o enum IdeaCategory do banco). */
export const IDEA_CATEGORIES = [
  'PROCESS',
  'PRODUCT',
  'COST',
  'SUSTAINABILITY',
  'OTHER',
] as const;
export type IdeaCategory = (typeof IDEA_CATEGORIES)[number];

/** Rótulos pt-BR (a interface e os textos heurísticos usam estes nomes). */
export const IDEA_CATEGORY_LABELS: Readonly<Record<IdeaCategory, string>> = {
  PROCESS: 'Processo',
  PRODUCT: 'Produto',
  COST: 'Custo',
  SUSTAINABILITY: 'Sustentabilidade',
  OTHER: 'Outro',
};

/**
 * Rótulo do grupo que soma departamentos pequenos nos insights (k-anonimato).
 * Não é um departamento real: o heurístico não o destaca como tal.
 */
export const OTHER_DEPARTMENTS_LABEL = 'Outros departamentos';

/** Identificador gravado em ideas.ai_provider (`^[a-z][a-z0-9_-]{0,31}$`). */
export type AiProviderName = 'claude' | 'heuristic';

/**
 * Entrada da classificação: SOMENTE título e descrição da ideia. Não existe
 * campo para autor, id, nome, e-mail ou departamento — por construção nada
 * disso chega ao provider.
 */
export interface IdeaClassificationInput {
  title: string;
  description: string;
}

export interface IdeaClassification {
  category: IdeaCategory;
  /** Uma linha, pt-BR, até MAX_SUMMARY_LENGTH caracteres. */
  summary: string;
  /** Provider que efetivamente produziu o resultado (após fallback). */
  provider: AiProviderName;
}

export type InsightsPeriodType = 'month' | 'year';

/** Tipos de evento do ledger (espelham ScoreEventType). */
export type InsightsEventType =
  | 'IDEA_SUBMITTED'
  | 'IDEA_APPROVED'
  | 'IDEA_IMPLEMENTED'
  | 'MANUAL_ADJUSTMENT'
  | 'REVERSAL';

/** Status de ideia (espelham IdeaStatus). */
export type InsightsIdeaStatus =
  | 'SUBMITTED'
  | 'APPROVED_FOR_EVALUATION'
  | 'IMPLEMENTED'
  | 'REJECTED';

/**
 * Números AGREGADOS e PSEUDONIMIZADOS de um período do ranking. É exatamente
 * o que vai ao provider (e o que a API devolve em `stats`, para
 * auditabilidade). Não contém nome, e-mail, id de usuário nem a combinação
 * departamento + posição individual.
 */
export interface RankingInsightsInput {
  period: InsightsPeriodType;
  year: number;
  month: number | null;
  /** Ex.: "setembro de 2026" ou "ano de 2026". */
  periodLabel: string;
  totals: {
    /** Soma dos pontos no agregado mensal (usuários não-admin). */
    points: number;
    /** Usuários com linha no agregado do período. */
    participants: number;
    /** Eventos do ledger no período. */
    events: number;
  };
  pointsByEventType: {
    eventType: InsightsEventType;
    events: number;
    points: number;
  }[];
  ideas: {
    /** Ideias enviadas no período (submitted_at no intervalo). */
    submitted: number;
    /** `category: null` = ainda não classificada (PENDING/FAILED). */
    byCategory: { category: IdeaCategory | null; count: number }[];
    /** Status ATUAL das ideias enviadas no período. */
    byStatus: { status: InsightsIdeaStatus; count: number }[];
  };
  /**
   * Pontos por departamento (agregado; sem ligação com posições individuais).
   * Departamentos com poucos participantes são somados em
   * OTHER_DEPARTMENTS_LABEL (ou omitidos).
   */
  departments: { department: string; points: number; participants: number }[];
  /** Top N como "Participante A/B/C…", na ordem do ranking (com desempate). */
  topParticipants: { alias: string; points: number }[];
  /** Totais do período anterior (mês ou ano imediatamente anterior). */
  previousPeriod: { periodLabel: string; points: number; participants: number };
}

export interface RankingInsights {
  headline: string;
  highlights: string[];
  provider: AiProviderName;
}

/**
 * Porta de IA. Implementações: ClaudeProvider (LLM), HeuristicProvider
 * (determinístico, sem rede) e FallbackAiProvider (Claude → heurístico).
 * Implementações podem lançar AiProviderError; o composto nunca lança por
 * falha do LLM.
 */
export interface AiProvider {
  readonly name: AiProviderName;
  classifyIdea(input: IdeaClassificationInput): Promise<IdeaClassification>;
  summarizeRankingInsights(
    input: RankingInsightsInput,
  ): Promise<RankingInsights>;
}

/** Motivo normalizado de falha de um provider (vai para os logs). */
export type AiFailureReason =
  | 'rate_limited'
  | 'authentication'
  | 'timeout'
  | 'connection'
  | 'api_error'
  | 'refusal'
  | 'max_tokens'
  | 'invalid_output'
  | 'unknown';

/** Configuração resolvida do módulo de IA (sem expor a chave em logs). */
export interface ResolvedAiConfig {
  /** null = sem chave: somente o provider heurístico. */
  apiKey: string | null;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  maxTokens: number;
  /** Ideias PENDING reprocessadas no boot (0 desliga). */
  reprocessLimit: number;
  /** TTL do cache de insights por período, em ms. */
  insightsCacheTtlMs: number;
}
