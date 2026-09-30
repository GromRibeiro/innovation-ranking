import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { buildPage } from '../test/fixtures'
import { ADJUSTMENTS_URL, ADMIN_USERS_URL, AUDIT_LOGS_URL, REVERT_URL, SCORING_RULE_URL } from '../test/handlers'
import { server } from '../test/server'
import { adjustPoints, getAdminUsers, getAuditLogs, getScoringRules, revertEvent, updateScoringRule } from './adminApi'

function captureBody(method: 'post' | 'put', url: string) {
  const captured: { body?: unknown; params?: Record<string, unknown> } = {}
  server.use(
    http[method](url, async ({ request, params }) => {
      captured.body = await request.json()
      captured.params = params
      return HttpResponse.json({}, { status: 201 })
    }),
  )
  return captured
}

describe('adminApi', () => {
  it('deve enviar a busca sem espaços e a paginação quando lista usuários', async () => {
    let search = ''
    server.use(
      http.get(ADMIN_USERS_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildPage([]))
      }),
    )

    await getAdminUsers({ search: '  debora ', page: 2, pageSize: 20 })

    expect(search).toBe('?search=debora&page=2&pageSize=20')
  })

  it('deve listar as regras quando chama GET /admin/scoring-rules', async () => {
    const rules = await getScoringRules()

    expect(rules.map((rule) => rule.eventType)).toEqual(['IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'])
  })

  it('deve enviar pontos e justificativa sem espaços nas pontas quando altera um peso', async () => {
    const captured = captureBody('put', SCORING_RULE_URL)

    await updateScoringRule('IDEA_APPROVED', { points: 60, justification: '  Incentivo trimestral  ' })

    expect(captured.params?.eventType).toBe('IDEA_APPROVED')
    expect(captured.body).toEqual({ points: 60, justification: 'Incentivo trimestral' })
  })

  it('deve enviar pontos negativos quando o ajuste remove pontos', async () => {
    const captured = captureBody('post', ADJUSTMENTS_URL)

    await adjustPoints(5, { points: -25, justification: 'Correção de duplicidade' })

    expect(captured.params?.id).toBe('5')
    expect(captured.body).toEqual({ points: -25, justification: 'Correção de duplicidade' })
  })

  it('deve enviar apenas a justificativa quando estorna um evento', async () => {
    const captured = captureBody('post', REVERT_URL)

    await revertEvent(251, 'Ideia duplicada de outra')

    expect(captured.params?.id).toBe('251')
    expect(captured.body).toEqual({ justification: 'Ideia duplicada de outra' })
  })

  it('deve enviar só os filtros informados quando busca a auditoria', async () => {
    let search = ''
    server.use(
      http.get(AUDIT_LOGS_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildPage([]))
      }),
    )

    await getAuditLogs({ action: 'SCORE_REVERSAL', from: '2026-09-01T03:00:00.000Z', page: 1 })

    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      action: 'SCORE_REVERSAL',
      from: '2026-09-01T03:00:00.000Z',
      page: '1',
    })
  })
})
