import { Injectable } from '@nestjs/common';
import {
  MAX_HEADLINE_LENGTH,
  MAX_HIGHLIGHTS,
  MAX_HIGHLIGHT_LENGTH,
  TARGET_SUMMARY_LENGTH,
  foldText,
  lowerFirst,
  toSingleLine,
} from './ai-text';
import {
  IDEA_CATEGORY_LABELS,
  OTHER_DEPARTMENTS_LABEL,
  type AiProvider,
  type IdeaCategory,
  type IdeaClassification,
  type IdeaClassificationInput,
  type InsightsEventType,
  type RankingInsights,
  type RankingInsightsInput,
} from './ai.types';

type ScoredCategory = Exclude<IdeaCategory, 'OTHER'>;

/**
 * Radicais (sem acento, minúsculos) comparados com o INÍCIO de cada palavra.
 * A ordem das chaves é a prioridade de desempate.
 */
export const CATEGORY_KEYWORDS: Readonly<
  Record<ScoredCategory, readonly string[]>
> = {
  SUSTAINABILITY: [
    'sustentab',
    'energia',
    'energetic',
    'recicl',
    'descarte',
    'carbono',
    'emisso',
    'emissao',
    'residuo',
    'lixo',
    'agua',
    'solar',
    'ambient',
    'verde',
    'plastico',
    'compost',
  ],
  COST: [
    'custo',
    'economi',
    'despesa',
    'gasto',
    'orcament',
    'estoque',
    'desperdic',
    'compra',
    'fornecedor',
    'preco',
    'financ',
    'reembolso',
    'licenca',
  ],
  PRODUCT: [
    'produto',
    'cliente',
    'feedback',
    'aplicativo',
    'app',
    'funcionalidade',
    'lancament',
    'comercia',
    'venda',
    'atendimento',
    'experiencia',
    'portal',
    'servico',
  ],
  PROCESS: [
    'processo',
    'fluxo',
    'automat',
    'automac',
    'rpa',
    'onboarding',
    'padroniz',
    'aprovac',
    'triagem',
    'chamado',
    'contrato',
    'burocra',
    'retrabalho',
    'workflow',
    'eficien',
    'produtividade',
  ],
};

/** Palavras do título valem mais que as da descrição. */
const TITLE_WEIGHT = 2;

const SUMMARY_PREFIX: Readonly<Record<IdeaCategory, string>> = {
  PROCESS: 'Melhoria de processo',
  PRODUCT: 'Melhoria de produto ou serviço',
  COST: 'Redução de custos',
  SUSTAINABILITY: 'Iniciativa de sustentabilidade',
  OTHER: 'Iniciativa interna',
};

const EVENT_TYPE_LABELS: Readonly<Record<InsightsEventType, string>> = {
  IDEA_SUBMITTED: 'Envios de ideias',
  IDEA_APPROVED: 'Aprovações para avaliação',
  IDEA_IMPLEMENTED: 'Projetos implementados',
  MANUAL_ADJUSTMENT: 'Ajustes manuais',
  REVERSAL: 'Estornos',
};

export const EMPTY_PERIOD_HEADLINE = 'Nenhuma atividade no período';

const numberFormat = new Intl.NumberFormat('pt-BR');
const fmt = (value: number): string => numberFormat.format(value);
const plural = (count: number, singular: string, pluralForm: string): string =>
  `${fmt(count)} ${count === 1 ? singular : pluralForm}`;

/** true quando o período tem pontuação, eventos ou ideias. */
export function hasActivity(input: RankingInsightsInput): boolean {
  return (
    input.totals.participants > 0 ||
    input.totals.events > 0 ||
    input.ideas.submitted > 0
  );
}

/** Pontuação por categoria (palavras-chave no início de cada palavra). */
export function scoreCategories(
  input: IdeaClassificationInput,
): Record<ScoredCategory, number> {
  const titleWords = words(input.title);
  const descriptionWords = words(input.description);
  const scores = {} as Record<ScoredCategory, number>;
  for (const [category, stems] of Object.entries(CATEGORY_KEYWORDS) as [
    ScoredCategory,
    readonly string[],
  ][]) {
    scores[category] =
      TITLE_WEIGHT * countMatches(titleWords, stems) +
      countMatches(descriptionWords, stems);
  }
  return scores;
}

/**
 * Categoria de maior pontuação; empate → ordem de CATEGORY_KEYWORDS; nenhuma
 * palavra-chave → OTHER.
 */
export function classifyByKeywords(
  input: IdeaClassificationInput,
): IdeaCategory {
  const scores = scoreCategories(input);
  let best: IdeaCategory = 'OTHER';
  let bestScore = 0;
  for (const category of Object.keys(CATEGORY_KEYWORDS) as ScoredCategory[]) {
    if (scores[category] > bestScore) {
      best = category;
      bestScore = scores[category];
    }
  }
  return best;
}

/** "Prefixo da categoria: título." em uma linha, até TARGET_SUMMARY_LENGTH. */
export function summarizeByTemplate(
  category: IdeaCategory,
  title: string,
): string {
  const cleanTitle = toSingleLine(title, TARGET_SUMMARY_LENGTH).replace(
    /[.!?…]+$/,
    '',
  );
  const text = cleanTitle
    ? `${SUMMARY_PREFIX[category]}: ${lowerFirst(cleanTitle)}.`
    : `${SUMMARY_PREFIX[category]}.`;
  return toSingleLine(text, TARGET_SUMMARY_LENGTH);
}

/**
 * Provider determinístico, sem rede: palavras-chave → categoria, resumo por
 * template e insights por templates a partir dos números agregados. É o
 * provider padrão (sem AI_API_KEY) e o fallback do Claude.
 */
@Injectable()
export class HeuristicProvider implements AiProvider {
  readonly name = 'heuristic' as const;

  classifyIdea(input: IdeaClassificationInput): Promise<IdeaClassification> {
    const category = classifyByKeywords(input);
    return Promise.resolve({
      category,
      summary: summarizeByTemplate(category, input.title),
      provider: this.name,
    });
  }

  summarizeRankingInsights(
    input: RankingInsightsInput,
  ): Promise<RankingInsights> {
    if (!hasActivity(input)) {
      return Promise.resolve({
        headline: EMPTY_PERIOD_HEADLINE,
        highlights: [
          `Não houve pontuação nem ideias enviadas em ${input.periodLabel}.`,
        ],
        provider: this.name,
      });
    }

    const highlights = [
      leaderHighlight(input),
      mainSourceHighlight(input),
      ideasHighlight(input),
      departmentHighlight(input),
      variationHighlight(input),
      deductionsHighlight(input),
    ]
      .filter((text): text is string => text !== null)
      .slice(0, MAX_HIGHLIGHTS)
      .map((text) => toSingleLine(text, MAX_HIGHLIGHT_LENGTH));

    const label =
      input.periodLabel.charAt(0).toUpperCase() + input.periodLabel.slice(1);
    return Promise.resolve({
      headline: toSingleLine(
        `${label}: ${plural(input.totals.points, 'ponto', 'pontos')} entre ${plural(input.totals.participants, 'participante', 'participantes')}`,
        MAX_HEADLINE_LENGTH,
      ),
      highlights,
      provider: this.name,
    });
  }
}

function words(text: string): string[] {
  return foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0);
}

function countMatches(
  textWords: readonly string[],
  stems: readonly string[],
): number {
  let count = 0;
  for (const word of textWords) {
    if (stems.some((stem) => word.startsWith(stem))) count += 1;
  }
  return count;
}

function leaderHighlight(input: RankingInsightsInput): string | null {
  const leader = input.topParticipants[0];
  if (!leader || leader.points <= 0) return null;
  const share =
    input.totals.points > 0
      ? ` (${Math.round((leader.points / input.totals.points) * 100)}% do total)`
      : '';
  return `${leader.alias} liderou com ${plural(leader.points, 'ponto', 'pontos')}${share}.`;
}

function mainSourceHighlight(input: RankingInsightsInput): string | null {
  const main = [...input.pointsByEventType]
    .filter((row) => row.points > 0)
    .sort((a, b) => b.points - a.points)[0];
  if (!main) return null;
  return `${EVENT_TYPE_LABELS[main.eventType]} foram a maior fonte de pontos: ${plural(main.points, 'ponto', 'pontos')} em ${plural(main.events, 'evento', 'eventos')}.`;
}

function ideasHighlight(input: RankingInsightsInput): string | null {
  const { submitted, byCategory } = input.ideas;
  if (submitted === 0) return null;
  const sent = `${plural(submitted, 'ideia enviada', 'ideias enviadas')}`;
  const top = byCategory
    .filter(
      (row): row is { category: IdeaCategory; count: number } =>
        row.category !== null && row.count > 0,
    )
    .sort(
      (a, b) =>
        b.count - a.count ||
        IDEA_CATEGORY_LABELS[a.category].localeCompare(
          IDEA_CATEGORY_LABELS[b.category],
          'pt-BR',
        ),
    )[0];
  if (!top) return `${sent}, ainda sem classificação.`;
  return `${sent}; categoria mais frequente: ${IDEA_CATEGORY_LABELS[top.category]} (${fmt(top.count)}).`;
}

function departmentHighlight(input: RankingInsightsInput): string | null {
  const top = [...input.departments]
    .filter(
      (row) => row.points > 0 && row.department !== OTHER_DEPARTMENTS_LABEL,
    )
    .sort(
      (a, b) =>
        b.points - a.points || a.department.localeCompare(b.department, 'pt-BR'),
    )[0];
  if (!top) return null;
  return `Departamento com mais pontos: ${top.department} (${plural(top.points, 'ponto', 'pontos')}).`;
}

function variationHighlight(input: RankingInsightsInput): string | null {
  const previous = input.previousPeriod;
  if (previous.points <= 0) return null;
  const change = Math.round(
    ((input.totals.points - previous.points) / previous.points) * 100,
  );
  if (change === 0) {
    return `Pontuação estável em relação ao período anterior (${previous.periodLabel}).`;
  }
  const direction = change > 0 ? 'maior' : 'menor';
  return `Pontuação ${fmt(Math.abs(change))}% ${direction} que no período anterior (${previous.periodLabel}).`;
}

function deductionsHighlight(input: RankingInsightsInput): string | null {
  const deducted = input.pointsByEventType
    .filter(
      (row) =>
        row.eventType === 'MANUAL_ADJUSTMENT' || row.eventType === 'REVERSAL',
    )
    .reduce((sum, row) => sum + row.points, 0);
  if (deducted >= 0) return null;
  return `Ajustes e estornos retiraram ${plural(-deducted, 'ponto', 'pontos')} no período.`;
}
