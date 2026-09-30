import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { buildHistory } from '../test/fixtures'
import { HISTORY_URL } from '../test/handlers'
import { server } from '../test/server'
import { canRevertEvent, getUserHistory } from './usersApi'

describe('getUserHistory', () => {
  it('deve enviar page e pageSize quando busca o extrato do usuário', async () => {
    let url: URL | undefined
    server.use(
      http.get(HISTORY_URL, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json(buildHistory())
      }),
    )

    await getUserHistory(5, { page: 2, pageSize: 10 })

    expect(url?.pathname).toBe('/api/users/5/history')
    expect(url?.search).toBe('?page=2&pageSize=10')
  })
})

describe('canRevertEvent', () => {
  it('deve permitir estorno quando o evento é original e não foi estornado', () => {
    expect(canRevertEvent({ eventType: 'IDEA_SUBMITTED', reversedByEventId: null })).toBe(true)
  })

  it('deve bloquear estorno quando o evento já foi estornado', () => {
    expect(canRevertEvent({ eventType: 'IDEA_APPROVED', reversedByEventId: 141 })).toBe(false)
  })

  it('deve bloquear estorno quando o evento é um REVERSAL', () => {
    expect(canRevertEvent({ eventType: 'REVERSAL', reversedByEventId: null })).toBe(false)
  })
})
