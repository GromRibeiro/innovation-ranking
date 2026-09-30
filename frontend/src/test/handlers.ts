import { http, HttpResponse } from 'msw'
import {
  adminUsersItems,
  auditLogsItems,
  buildHistory,
  buildInsights,
  buildLoginResponse,
  buildPage,
  buildRanking,
  loginUsersFixture,
  myIdeasFixture,
  periodsFixture,
  scoringRulesFixture,
} from './fixtures'

export const RANKING_URL = '*/api/ranking'
export const PERIODS_URL = '*/api/ranking/periods'
export const INSIGHTS_URL = '*/api/ranking/insights'
export const LOGIN_USERS_URL = '*/api/auth/users'
export const LOGIN_URL = '*/api/auth/login'
export const MY_IDEAS_URL = '*/api/ideas/mine'
export const IDEAS_URL = '*/api/ideas'
export const IDEA_STATUS_URL = '*/api/ideas/:id/status'
export const HISTORY_URL = '*/api/users/:id/history'
export const ADMIN_USERS_URL = '*/api/admin/users'
export const SCORING_RULES_URL = '*/api/admin/scoring-rules'
export const SCORING_RULE_URL = '*/api/admin/scoring-rules/:eventType'
export const ADJUSTMENTS_URL = '*/api/admin/users/:id/adjustments'
export const REVERT_URL = '*/api/admin/events/:id/revert'
export const AUDIT_LOGS_URL = '*/api/admin/audit-logs'

/** Handlers padrão (caminho feliz). Testes sobrescrevem com server.use(...). */
export const rankingHandlers = [
  http.get(PERIODS_URL, () => HttpResponse.json(periodsFixture)),
  http.get(RANKING_URL, ({ request }) => {
    const url = new URL(request.url)
    const period = url.searchParams.get('period') === 'year' ? 'year' : 'month'
    const year = Number(url.searchParams.get('year') ?? 2026)
    const month = period === 'year' ? null : Number(url.searchParams.get('month') ?? 9)
    return HttpResponse.json(buildRanking({ period, year, month }))
  }),
  http.get(INSIGHTS_URL, ({ request }) => {
    const url = new URL(request.url)
    const period = url.searchParams.get('period') === 'year' ? 'year' : 'month'
    const year = Number(url.searchParams.get('year') ?? 2026)
    const month = period === 'year' ? null : Number(url.searchParams.get('month') ?? 9)
    return HttpResponse.json(buildInsights({ period, year, month }))
  }),
]

export const authHandlers = [
  http.get(LOGIN_USERS_URL, () => HttpResponse.json(loginUsersFixture)),
  http.post(LOGIN_URL, async ({ request }) => {
    const { userId } = (await request.json()) as { userId: number }
    const option = loginUsersFixture.find((user) => user.id === userId)
    if (!option) {
      return HttpResponse.json(
        { statusCode: 401, error: 'Unauthorized', code: 'INVALID_CREDENTIALS', message: 'Usuário não encontrado para login.' },
        { status: 401 },
      )
    }
    return HttpResponse.json(buildLoginResponse({ id: option.id, name: option.name, role: option.role }))
  }),
]

export const ideaHandlers = [
  http.get(MY_IDEAS_URL, () => HttpResponse.json(myIdeasFixture)),
  http.post(IDEAS_URL, async ({ request }) => {
    const body = (await request.json()) as { title: string; description: string }
    return HttpResponse.json(
      {
        idea: {
          id: 200,
          authorId: 5,
          ...body,
          status: 'SUBMITTED',
          submittedAt: '2026-09-29T22:30:39.449Z',
          approvedAt: null,
          implementedAt: null,
          rejectedAt: null,
          category: null,
          summary: null,
          aiStatus: 'PENDING',
          aiProvider: null,
          aiProcessedAt: null,
          createdAt: '2026-09-29T22:30:39.449Z',
          updatedAt: '2026-09-29T22:30:39.449Z',
        },
        scoreEvent: {
          id: 300,
          userId: 5,
          ideaId: 200,
          eventType: 'IDEA_SUBMITTED',
          points: 10,
          occurredAt: '2026-09-29T22:30:39.449Z',
          createdAt: '2026-09-29T22:30:39.449Z',
        },
      },
      { status: 201 },
    )
  }),
  http.patch(IDEA_STATUS_URL, async ({ request, params }) => {
    const { status } = (await request.json()) as { status: string }
    const points: Record<string, number | null> = {
      APPROVED_FOR_EVALUATION: 50,
      IMPLEMENTED: 200,
      REJECTED: null,
    }
    const eventTypes: Record<string, string> = {
      APPROVED_FOR_EVALUATION: 'IDEA_APPROVED',
      IMPLEMENTED: 'IDEA_IMPLEMENTED',
    }
    const ideaId = Number(params.id)
    const value = points[status] ?? null
    return HttpResponse.json({
      idea: { id: ideaId, authorId: 5, title: 'Ideia', description: 'Descrição', status },
      scoreEvent:
        value === null
          ? null
          : { id: 301, userId: 5, ideaId, eventType: eventTypes[status], points: value, occurredAt: '', createdAt: '' },
    })
  }),
]

export const adminHandlers = [
  http.get(HISTORY_URL, () => HttpResponse.json(buildHistory())),
  http.get(ADMIN_USERS_URL, () => HttpResponse.json(buildPage(adminUsersItems))),
  http.get(SCORING_RULES_URL, () => HttpResponse.json(scoringRulesFixture)),
  http.put(SCORING_RULE_URL, async ({ request, params }) => {
    const { points } = (await request.json()) as { points: number }
    const rule = scoringRulesFixture.find((item) => item.eventType === params.eventType)!
    const changed = rule.points !== points
    return HttpResponse.json({
      rule: { ...rule, points, updatedBy: { id: 31, name: 'Administrador do Programa' } },
      previousPoints: rule.points,
      changed,
      auditLogId: changed ? 20 : null,
    })
  }),
  http.post(ADJUSTMENTS_URL, async ({ request, params }) => {
    const { points, justification } = (await request.json()) as { points: number; justification: string }
    return HttpResponse.json(
      {
        event: {
          id: 400,
          userId: Number(params.id),
          ideaId: null,
          eventType: 'MANUAL_ADJUSTMENT',
          points,
          occurredAt: '2026-09-29T21:18:53.184Z',
          createdAt: '2026-09-29T21:18:53.187Z',
          justification,
          createdById: 31,
          reversedEventId: null,
        },
        auditLogId: 21,
      },
      { status: 201 },
    )
  }),
  http.post(REVERT_URL, async ({ request, params }) => {
    const { justification } = (await request.json()) as { justification: string }
    const eventId = Number(params.id)
    return HttpResponse.json(
      {
        event: {
          id: 401,
          userId: 5,
          ideaId: 139,
          eventType: 'REVERSAL',
          points: -50,
          occurredAt: '2026-09-29T21:18:53.214Z',
          createdAt: '2026-09-29T21:18:53.220Z',
          justification,
          createdById: 31,
          reversedEventId: eventId,
        },
        reversedEvent: { id: eventId, eventType: 'IDEA_APPROVED', points: 50, occurredAt: '2026-09-24T14:17:00.000Z' },
        auditLogId: 22,
      },
      { status: 201 },
    )
  }),
  http.get(AUDIT_LOGS_URL, () => HttpResponse.json(buildPage(auditLogsItems))),
]

export const defaultHandlers = [...rankingHandlers, ...authHandlers, ...ideaHandlers, ...adminHandlers]
