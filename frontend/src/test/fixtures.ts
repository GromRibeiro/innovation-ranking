import type { SessionUser } from '../auth/sessionStore'
import type { AdminUser, AuditLog, ScoringRule } from '../services/adminApi'
import type { Page, RankingItem, RankingPeriods, RankingResponse } from '../services/api'
import type { LoginResponse, LoginUserOption } from '../services/authApi'
import type { IdeaStatus, MyIdea } from '../services/ideasApi'
import type { RankingInsightsResponse } from '../services/insightsApi'
import type { HistoryEvent, UserHistory } from '../services/usersApi'

export const septemberItems: RankingItem[] = [
  { rank: 1, userId: 12, name: 'Beatriz Melo', department: 'Produto', points: 260 },
  { rank: 2, userId: 2, name: 'Fernando Dias', department: 'Produto', points: 250 },
  { rank: 3, userId: 11, name: 'Juliana Nascimento', department: 'Engenharia', points: 200 },
  { rank: 4, userId: 6, name: 'Bruno Ribeiro', department: 'Engenharia', points: 130 },
  { rank: 5, userId: 4, name: 'Igor Moreira', department: 'Comercial', points: -50 },
]

/** Ago/2026: empate no 1º lugar (Bruno à frente por ter chegado antes a 230). */
export const augustTieItems: RankingItem[] = [
  { rank: 1, userId: 6, name: 'Bruno Ribeiro', department: 'Engenharia', points: 230 },
  { rank: 2, userId: 5, name: 'Rafael Castro', department: 'Recursos Humanos', points: 230 },
  { rank: 3, userId: 24, name: 'Sabrina Azevedo', department: 'Comercial', points: 210 },
  { rank: 4, userId: 21, name: 'Renata Oliveira', department: 'Engenharia', points: 200 },
]

export function buildRanking(overrides: Partial<RankingResponse> = {}): RankingResponse {
  const items = overrides.items ?? septemberItems
  return {
    period: 'month',
    year: 2026,
    month: 9,
    range: { start: '2026-09-01T00:00:00.000Z', end: '2026-10-01T00:00:00.000Z' },
    generatedAt: '2026-09-29T21:18:53.029Z',
    limit: 50,
    totalParticipants: items.length,
    items,
    ...overrides,
  }
}

export const periodsFixture: RankingPeriods = {
  current: { year: 2026, month: 9 },
  years: [
    { year: 2026, months: [9, 8, 7] },
    { year: 2025, months: [11, 10] },
  ],
}

export const onlyCurrentPeriods: RankingPeriods = {
  current: { year: 2026, month: 9 },
  years: [{ year: 2026, months: [9] }],
}

export const apiErrorBody = (statusCode: number, code: string, message: string, details?: unknown) => ({
  statusCode,
  error: statusCode >= 500 ? 'Internal Server Error' : 'Bad Request',
  code,
  message,
  ...(details === undefined ? {} : { details }),
  path: '/api/ranking',
  timestamp: '2026-09-29T21:18:53.066Z',
})

// ---------------------------------------------------------------------------
// Auth (login mock)
// ---------------------------------------------------------------------------

export const regularUser: SessionUser = { id: 5, name: 'Rafael Castro', role: 'USER' }
export const adminUser: SessionUser = { id: 31, name: 'Administrador do Programa', role: 'ADMIN' }

export const loginUsersFixture: LoginUserOption[] = [
  { id: 31, name: 'Administrador do Programa', department: 'Operações', role: 'ADMIN' },
  { id: 14, name: 'Ana Teixeira', department: 'Comercial', role: 'USER' },
  { id: 5, name: 'Rafael Castro', department: 'Recursos Humanos', role: 'USER' },
]

export function buildLoginResponse(user: SessionUser = regularUser): LoginResponse {
  return { accessToken: `token-${user.id}`, tokenType: 'Bearer', expiresIn: 3600, user }
}

// ---------------------------------------------------------------------------
// Ideias
// ---------------------------------------------------------------------------

/**
 * `allowedTransitions` como o servidor devolve com IDEA_SELF_REVIEW=true para
 * um USER (docs/examples/ideas.md). Com a flag desligada, o servidor manda [].
 */
export const SELF_REVIEW_TRANSITIONS: Record<IdeaStatus, IdeaStatus[]> = {
  SUBMITTED: ['APPROVED_FOR_EVALUATION', 'REJECTED'],
  APPROVED_FOR_EVALUATION: ['IMPLEMENTED', 'REJECTED'],
  IMPLEMENTED: [],
  REJECTED: [],
}

export function buildIdea(overrides: Partial<MyIdea> = {}): MyIdea {
  const status = overrides.status ?? 'SUBMITTED'
  return {
    id: 148,
    title: 'Padronizar a gestão de contratos com chatbot interno',
    description: 'Proposta para padronizar a gestão de contratos com chatbot interno.',
    status: 'SUBMITTED',
    submittedAt: '2026-09-17T13:25:00.000Z',
    approvedAt: null,
    implementedAt: null,
    rejectedAt: null,
    category: 'PROCESS',
    summary: 'Melhoria de processo: padronizar a gestão de contratos com chatbot interno.',
    aiStatus: 'COMPLETED',
    aiProvider: 'heuristic',
    aiProcessedAt: '2026-09-30T00:03:27.961Z',
    points: 10,
    allowedTransitions: SELF_REVIEW_TRANSITIONS[status],
    ...overrides,
  }
}

/** Ideia recém-criada: classificação por IA ainda pendente. */
export function buildPendingIdea(overrides: Partial<MyIdea> = {}): MyIdea {
  return buildIdea({
    id: 200,
    title: 'Reduzir despesas com estoque parado',
    category: null,
    summary: null,
    aiStatus: 'PENDING',
    aiProvider: null,
    aiProcessedAt: null,
    ...overrides,
  })
}

export const myIdeasFixture: MyIdea[] = [
  buildIdea(),
  buildIdea({
    id: 139,
    title: 'Criar indicadores para o atendimento ao cliente',
    status: 'APPROVED_FOR_EVALUATION',
    approvedAt: '2026-09-24T14:17:00.000Z',
    points: 60,
  }),
  buildIdea({
    id: 151,
    title: 'Chatbot para onboarding',
    status: 'IMPLEMENTED',
    approvedAt: '2026-09-29T22:30:39.846Z',
    implementedAt: '2026-09-29T22:30:40.122Z',
    category: 'PRODUCT',
    summary: 'Novo produto: chatbot para onboarding de novos colaboradores.',
    points: 260,
  }),
  buildIdea({
    id: 144,
    title: 'Reduzir o tempo do controle de estoque via RPA',
    status: 'REJECTED',
    rejectedAt: '2026-09-26T17:56:00.000Z',
    category: null,
    summary: null,
    aiStatus: 'FAILED',
    points: 10,
  }),
]

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const adminUsersItems: AdminUser[] = [
  {
    id: 31,
    name: 'Administrador do Programa',
    email: 'admin@example.com',
    department: 'Operações',
    role: 'ADMIN',
    totalPoints: 0,
  },
  {
    id: 14,
    name: 'Ana Teixeira',
    email: 'ana.teixeira@example.com',
    department: 'Comercial',
    role: 'USER',
    totalPoints: 270,
  },
  {
    id: 5,
    name: 'Rafael Castro',
    email: 'rafael.castro@example.com',
    department: 'Recursos Humanos',
    role: 'USER',
    totalPoints: 1840,
  },
]

export function buildPage<T>(items: T[], overrides: Partial<Page<T>> = {}): Page<T> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides }
}

export const historyEvents: HistoryEvent[] = [
  {
    id: 275,
    eventType: 'IDEA_APPROVED',
    points: 50,
    occurredAt: '2026-09-24T14:17:00.000Z',
    ideaId: 139,
    ideaTitle: 'Criar indicadores para o atendimento ao cliente',
    justification: null,
    reversedEventId: null,
    reversedByEventId: null,
  },
  {
    id: 141,
    eventType: 'REVERSAL',
    points: -50,
    occurredAt: '2026-04-23T15:26:00.000Z',
    ideaId: 70,
    ideaTitle: 'Reformular o atendimento ao cliente via RPA',
    justification: 'Estorno: aprovação registrada por engano pelo comitê',
    reversedEventId: 138,
    reversedByEventId: null,
  },
  {
    id: 138,
    eventType: 'IDEA_APPROVED',
    points: 50,
    occurredAt: '2026-04-16T13:39:00.000Z',
    ideaId: 70,
    ideaTitle: 'Reformular o atendimento ao cliente via RPA',
    justification: null,
    reversedEventId: null,
    reversedByEventId: 141,
  },
  {
    id: 277,
    eventType: 'MANUAL_ADJUSTMENT',
    points: -25,
    occurredAt: '2026-03-10T10:00:00.000Z',
    ideaId: null,
    ideaTitle: null,
    justification: 'Correção de pontos lançados em duplicidade',
    reversedEventId: null,
    reversedByEventId: null,
  },
]

export function buildHistory(overrides: Partial<UserHistory> = {}): UserHistory {
  return {
    user: { id: 5, name: 'Rafael Castro', department: 'Recursos Humanos' },
    totalPoints: 840,
    monthlyTotals: [
      { year: 2026, month: 9, points: 70 },
      { year: 2026, month: 4, points: -200 },
    ],
    events: buildPage(historyEvents),
    ...overrides,
  }
}

export const scoringRulesFixture: ScoringRule[] = [
  {
    id: 1,
    eventType: 'IDEA_SUBMITTED',
    points: 10,
    description: 'Peso padrão de IDEA_SUBMITTED',
    updatedAt: '2025-10-01T00:00:00.000Z',
    updatedBy: null,
  },
  {
    id: 2,
    eventType: 'IDEA_APPROVED',
    points: 50,
    description: 'Peso padrão de IDEA_APPROVED',
    updatedAt: '2025-10-01T00:00:00.000Z',
    updatedBy: null,
  },
  {
    id: 3,
    eventType: 'IDEA_IMPLEMENTED',
    points: 200,
    description: 'Peso padrão de IDEA_IMPLEMENTED',
    updatedAt: '2026-09-29T21:18:53.131Z',
    updatedBy: { id: 31, name: 'Administrador do Programa' },
  },
]

export const auditLogsItems: AuditLog[] = [
  {
    id: 18,
    action: 'SCORE_REVERSAL',
    targetType: 'USER',
    targetId: 4,
    justification: 'Aprovação registrada por engano pelo comitê',
    payload: { points: -50, eventType: 'REVERSAL', scoreEventId: 279, reversedEventId: 117 },
    createdAt: '2026-09-29T21:18:53.249Z',
    actor: { id: 31, name: 'Administrador do Programa' },
  },
  {
    id: 16,
    action: 'SCORE_ADJUSTMENT',
    targetType: 'USER',
    targetId: 5,
    justification: 'Correção de pontos lançados em duplicidade',
    payload: { points: -25, eventType: 'MANUAL_ADJUSTMENT', scoreEventId: 277 },
    createdAt: '2026-09-29T21:18:53.184Z',
    actor: { id: 31, name: 'Administrador do Programa' },
  },
  {
    id: 14,
    action: 'SCORING_RULE_UPDATE',
    targetType: 'SCORING_RULE',
    targetId: 2,
    justification: 'Incentivo trimestral para aprovações de ideias',
    payload: { eventType: 'IDEA_APPROVED', previousPoints: 50, newPoints: 60 },
    createdAt: '2026-09-29T21:18:53.131Z',
    actor: { id: 31, name: 'Administrador do Programa' },
  },
]

// ---------------------------------------------------------------------------
// Insights do ranking (docs/examples/insights.md, ago/2026 com empate)
// ---------------------------------------------------------------------------

export function buildInsights(overrides: Partial<RankingInsightsResponse> = {}): RankingInsightsResponse {
  return {
    period: 'month',
    year: 2026,
    month: 8,
    range: { start: '2026-08-01T00:00:00.000Z', end: '2026-09-01T00:00:00.000Z' },
    generatedAt: '2026-09-30T00:04:44.487Z',
    provider: 'heuristic',
    insights: {
      headline: 'Agosto de 2026: 1.460 pontos entre 11 participantes',
      highlights: [
        'Participante A liderou com 230 pontos (16% do total).',
        'Projetos implementados foram a maior fonte de pontos: 800 pontos em 4 eventos.',
        '19 ideias enviadas; categoria mais frequente: Produto (6).',
        'Departamento com mais pontos: Engenharia (550 pontos).',
        'Pontuação 68% maior que no período anterior (julho de 2026).',
      ],
    },
    stats: {
      period: 'month',
      year: 2026,
      month: 8,
      periodLabel: 'agosto de 2026',
      totals: { points: 1460, participants: 11, events: 33 },
      pointsByEventType: [
        { eventType: 'IDEA_SUBMITTED', events: 19, points: 190 },
        { eventType: 'IDEA_APPROVED', events: 9, points: 450 },
        { eventType: 'IDEA_IMPLEMENTED', events: 4, points: 800 },
        { eventType: 'MANUAL_ADJUSTMENT', events: 1, points: 20 },
      ],
      ideas: {
        submitted: 19,
        byCategory: [
          { category: 'PROCESS', count: 4 },
          { category: 'PRODUCT', count: 6 },
          { category: 'COST', count: 3 },
          { category: 'SUSTAINABILITY', count: 4 },
          { category: 'OTHER', count: 2 },
        ],
        byStatus: [
          { status: 'SUBMITTED', count: 5 },
          { status: 'APPROVED_FOR_EVALUATION', count: 9 },
          { status: 'IMPLEMENTED', count: 1 },
          { status: 'REJECTED', count: 4 },
        ],
      },
      departments: [
        { department: 'Engenharia', points: 550, participants: 3 },
        { department: 'Produto', points: 320, participants: 3 },
        { department: 'Outros departamentos', points: 590, participants: 5 },
      ],
      topParticipants: [
        { alias: 'Participante A', points: 230 },
        { alias: 'Participante B', points: 230 },
        { alias: 'Participante C', points: 210 },
      ],
      previousPeriod: { periodLabel: 'julho de 2026', points: 870, participants: 11 },
    },
    ...overrides,
  }
}

/** Dez/2025: período sem atividade (resposta padrão, sem chamar o LLM). */
export const emptyInsightsFixture: RankingInsightsResponse = buildInsights({
  year: 2025,
  month: 12,
  range: { start: '2025-12-01T00:00:00.000Z', end: '2026-01-01T00:00:00.000Z' },
  generatedAt: '2026-09-30T00:04:44.894Z',
  insights: {
    headline: 'Nenhuma atividade no período',
    highlights: ['Não houve pontuação nem ideias enviadas em dezembro de 2025.'],
  },
  stats: {
    period: 'month',
    year: 2025,
    month: 12,
    periodLabel: 'dezembro de 2025',
    totals: { points: 0, participants: 0, events: 0 },
    pointsByEventType: [],
    ideas: { submitted: 0, byCategory: [], byStatus: [] },
    departments: [],
    topParticipants: [],
    previousPeriod: { periodLabel: 'novembro de 2025', points: 590, participants: 13 },
  },
})
