import {
  IDEA_CATEGORIES,
  OTHER_DEPARTMENTS_LABEL,
  type InsightsEventType,
  type InsightsIdeaStatus,
  type RankingInsightsInput,
} from '../ai/ai.types';
import type {
  DepartmentTotals,
  EventTypeTotals,
  IdeaBreakdownRow,
  PeriodTotals,
  RankingItem,
  RankingPeriod,
} from './ranking.types';

/**
 * Regras puras dos insights do ranking: rótulos de período, período anterior
 * e montagem do input AGREGADO e PSEUDONIMIZADO enviado ao provider de IA.
 */

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

const EVENT_TYPE_ORDER: readonly InsightsEventType[] = [
  'IDEA_SUBMITTED',
  'IDEA_APPROVED',
  'IDEA_IMPLEMENTED',
  'MANUAL_ADJUSTMENT',
  'REVERSAL',
];

const IDEA_STATUS_ORDER: readonly InsightsIdeaStatus[] = [
  'SUBMITTED',
  'APPROVED_FOR_EVALUATION',
  'IMPLEMENTED',
  'REJECTED',
];

const ALIAS_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * k-anonimato dos departamentos: grupos com menos participantes que isto
 * viram "Outros departamentos" (os pontos de um departamento com 1 pessoa
 * são os pontos DELA e poderiam ser cruzados com o topo pseudonimizado).
 */
export const MIN_DEPARTMENT_GROUP_SIZE = 3;
export { OTHER_DEPARTMENTS_LABEL };

/** "setembro de 2026" (mensal) ou "ano de 2026" (anual). */
export function formatPeriodLabel(
  period: Pick<RankingPeriod, 'year' | 'month'>,
): string {
  return period.month === null
    ? `ano de ${period.year}`
    : `${MONTH_NAMES[period.month - 1]} de ${period.year}`;
}

/** Mês imediatamente anterior (jan → dez do ano anterior) ou ano anterior. */
export function previousPeriodOf(period: RankingPeriod): RankingPeriod {
  if (period.month === null) {
    const year = period.year - 1;
    return {
      type: 'year',
      year,
      month: null,
      start: new Date(Date.UTC(year, 0, 1)),
      end: new Date(Date.UTC(year + 1, 0, 1)),
    };
  }
  const year = period.month === 1 ? period.year - 1 : period.year;
  const month = period.month === 1 ? 12 : period.month - 1;
  return {
    type: 'month',
    year,
    month,
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

/** Pseudônimo pela POSIÇÃO: "Participante A", "B"… (depois "Participante 27"). */
export function participantAlias(index: number): string {
  const letter = ALIAS_LETTERS[index];
  return `Participante ${letter ?? String(index + 1)}`;
}

/**
 * Mantém departamentos com ao menos MIN_DEPARTMENT_GROUP_SIZE participantes;
 * os menores são somados em "Outros departamentos", que também só entra se
 * atingir o mínimo. Ordem: pontos DESC, nome ASC; o grupo "Outros" por último.
 */
export function anonymizeDepartments(
  rows: readonly DepartmentTotals[],
): DepartmentTotals[] {
  const kept: DepartmentTotals[] = [];
  const others = { points: 0, participants: 0 };
  for (const row of rows) {
    if (row.participants >= MIN_DEPARTMENT_GROUP_SIZE) {
      kept.push({
        department: row.department,
        points: row.points,
        participants: row.participants,
      });
    } else {
      others.points += row.points;
      others.participants += row.participants;
    }
  }
  kept.sort(
    (a, b) =>
      b.points - a.points || a.department.localeCompare(b.department, 'pt-BR'),
  );
  if (others.participants >= MIN_DEPARTMENT_GROUP_SIZE) {
    kept.push({ department: OTHER_DEPARTMENTS_LABEL, ...others });
  }
  return kept;
}

export interface InsightsInputParts {
  period: RankingPeriod;
  totals: PeriodTotals;
  eventTypes: readonly EventTypeTotals[];
  ideas: readonly IdeaBreakdownRow[];
  departments: readonly DepartmentTotals[];
  /** Topo do ranking já ordenado (com desempate). Só os pontos são usados. */
  top: readonly Pick<RankingItem, 'points'>[];
  previousPeriod: RankingPeriod;
  previousTotals: PeriodTotals;
}

/**
 * Monta o input do provider. Pseudonimização por construção: do topo do
 * ranking só entram os pontos (o apelido vem da posição); nome, e-mail, id
 * e departamento individual nunca são copiados; departamentos pequenos são
 * agrupados (anonymizeDepartments).
 */
export function buildInsightsInput(
  parts: InsightsInputParts,
): RankingInsightsInput {
  const byCategory = new Map<
    RankingInsightsInput['ideas']['byCategory'][number]['category'],
    number
  >();
  const byStatus = new Map<InsightsIdeaStatus, number>();
  let submitted = 0;
  for (const row of parts.ideas) {
    submitted += row.count;
    byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.count);
    byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + row.count);
  }

  const events = parts.eventTypes.reduce((sum, row) => sum + row.events, 0);

  return {
    period: parts.period.type,
    year: parts.period.year,
    month: parts.period.month,
    periodLabel: formatPeriodLabel(parts.period),
    totals: {
      points: parts.totals.points,
      participants: parts.totals.participants,
      events,
    },
    pointsByEventType: [...parts.eventTypes]
      .sort(
        (a, b) =>
          EVENT_TYPE_ORDER.indexOf(a.eventType) -
          EVENT_TYPE_ORDER.indexOf(b.eventType),
      )
      .map((row) => ({
        eventType: row.eventType,
        events: row.events,
        points: row.points,
      })),
    ideas: {
      submitted,
      byCategory: [...IDEA_CATEGORIES, null]
        .filter((category) => byCategory.has(category))
        .map((category) => ({
          category,
          count: byCategory.get(category) ?? 0,
        })),
      byStatus: IDEA_STATUS_ORDER.filter((status) => byStatus.has(status)).map(
        (status) => ({ status, count: byStatus.get(status) ?? 0 }),
      ),
    },
    departments: anonymizeDepartments(parts.departments),
    topParticipants: parts.top.map((row, index) => ({
      alias: participantAlias(index),
      points: row.points,
    })),
    previousPeriod: {
      periodLabel: formatPeriodLabel(parts.previousPeriod),
      points: parts.previousTotals.points,
      participants: parts.previousTotals.participants,
    },
  };
}
