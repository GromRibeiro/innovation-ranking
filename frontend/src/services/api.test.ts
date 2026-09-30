import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiErrorBody, buildRanking, periodsFixture } from '../test/fixtures'
import { PERIODS_URL, RANKING_URL } from '../test/handlers'
import { server } from '../test/server'
import { getSession, getSessionEndReason } from '../auth/sessionStore'
import { loginAs } from '../test/render'
import { ApiError, getApiBaseUrl, getRanking, getRankingPeriods, request } from './api'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getRanking', () => {
  it('deve enviar os filtros na query string quando recebe ano, mês e limit', async () => {
    let requested: URL | undefined
    server.use(
      http.get(RANKING_URL, ({ request }) => {
        requested = new URL(request.url)
        return HttpResponse.json(buildRanking())
      }),
    )

    await getRanking({ period: 'month', year: 2026, month: 8, limit: 5 })

    expect(requested?.pathname).toBe('/api/ranking')
    expect(Object.fromEntries(requested?.searchParams ?? [])).toEqual({
      period: 'month',
      year: '2026',
      month: '8',
      limit: '5',
    })
  })

  it('deve omitir parâmetros indefinidos quando o filtro é o mês atual', async () => {
    let search = ''
    server.use(
      http.get(RANKING_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildRanking())
      }),
    )

    await getRanking({ period: 'month' })

    expect(search).toBe('?period=month')
  })

  it('deve retornar o corpo tipado quando a API responde 200', async () => {
    const result = await getRanking({ period: 'month' })

    expect(result.items[0]).toMatchObject({ rank: 1, name: 'Beatriz Melo' })
  })

  it('deve lançar ApiError com statusCode, code e message quando a API responde no formato padrão', async () => {
    server.use(
      http.get(RANKING_URL, () =>
        HttpResponse.json(
          apiErrorBody(400, 'INCOMPLETE_PERIOD_FILTER', 'Para period=month informe year e month juntos.'),
          { status: 400 },
        ),
      ),
    )

    const error = await getRanking({ period: 'month', year: 2026 }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      statusCode: 400,
      code: 'INCOMPLETE_PERIOD_FILTER',
      message: 'Para period=month informe year e month juntos.',
      isClientError: true,
    })
  })

  it('deve lançar ApiError genérico quando o corpo de erro não segue o formato padrão', async () => {
    server.use(http.get(RANKING_URL, () => new HttpResponse('Bad gateway', { status: 502 })))

    const error = await getRanking({ period: 'month' }).catch((e: unknown) => e)

    expect(error).toMatchObject({
      statusCode: 502,
      code: 'UNKNOWN_ERROR',
      message: 'Erro inesperado ao acessar a API (status 502).',
      isClientError: false,
    })
  })

  it('deve lançar ApiError de rede quando o servidor está inacessível', async () => {
    server.use(http.get(RANKING_URL, () => HttpResponse.error()))

    const error = await getRanking({ period: 'month' }).catch((e: unknown) => e)

    expect(error).toMatchObject({
      statusCode: 0,
      code: 'NETWORK_ERROR',
      message: 'Não foi possível conectar ao servidor.',
    })
  })

  it('deve propagar o cancelamento quando a requisição é abortada', async () => {
    const controller = new AbortController()
    controller.abort()

    const error = await getRanking({ period: 'month' }, controller.signal).catch((e: unknown) => e)

    expect(error).not.toBeInstanceOf(ApiError)
    expect((error as Error).name).toBe('AbortError')
  })
})

describe('getRankingPeriods', () => {
  it('deve retornar os períodos disponíveis quando a API responde 200', async () => {
    server.use(http.get(PERIODS_URL, () => HttpResponse.json(periodsFixture)))

    await expect(getRankingPeriods()).resolves.toEqual(periodsFixture)
  })
})

describe('getApiBaseUrl', () => {
  it('deve usar /api quando VITE_API_URL não está definida', () => {
    vi.stubEnv('VITE_API_URL', undefined)

    expect(getApiBaseUrl()).toBe('/api')
  })

  it('deve montar a URL a partir de VITE_API_URL quando ela está definida', async () => {
    vi.stubEnv('VITE_API_URL', 'http://api.example.test/v1/')
    let requestedUrl = ''
    server.use(
      http.get('http://api.example.test/v1/ranking/periods', ({ request }) => {
        requestedUrl = request.url
        return HttpResponse.json(periodsFixture)
      }),
    )

    await getRankingPeriods()

    expect(requestedUrl).toBe('http://api.example.test/v1/ranking/periods')
  })
})

describe('request', () => {
  const ECHO_URL = '*/api/echo'

  it('deve enviar Authorization Bearer quando há sessão ativa', async () => {
    loginAs('USER')
    let authorization: string | null = null
    server.use(
      http.get(ECHO_URL, ({ request: req }) => {
        authorization = req.headers.get('Authorization')
        return HttpResponse.json({ ok: true })
      }),
    )

    await request('/echo')

    expect(authorization).toBe('Bearer token-5')
  })

  it('deve omitir Authorization quando não há sessão', async () => {
    let authorization: string | null = 'x'
    server.use(
      http.get(ECHO_URL, ({ request: req }) => {
        authorization = req.headers.get('Authorization')
        return HttpResponse.json({ ok: true })
      }),
    )

    await request('/echo')

    expect(authorization).toBeNull()
  })

  it('deve serializar o body em JSON com Content-Type quando o método é POST', async () => {
    let received: { method: string; contentType: string | null; body: unknown } | undefined
    server.use(
      http.post(ECHO_URL, async ({ request: req }) => {
        received = { method: req.method, contentType: req.headers.get('Content-Type'), body: await req.json() }
        return HttpResponse.json({ ok: true }, { status: 201 })
      }),
    )

    await request('/echo', { method: 'POST', body: { points: -25 } })

    expect(received).toEqual({ method: 'POST', contentType: 'application/json', body: { points: -25 } })
  })

  it('deve retornar undefined quando a API responde 204', async () => {
    server.use(http.delete(ECHO_URL, () => new HttpResponse(null, { status: 204 })))

    await expect(request('/echo', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('deve encerrar a sessão como expirada quando uma requisição autenticada recebe 401', async () => {
    loginAs('USER')
    server.use(
      http.get(ECHO_URL, () =>
        HttpResponse.json(apiErrorBody(401, 'TOKEN_EXPIRED', 'Token expirado.'), { status: 401 }),
      ),
    )

    const error = await request('/echo').catch((e: unknown) => e)

    expect(error).toMatchObject({ statusCode: 401, code: 'TOKEN_EXPIRED' })
    expect(getSession()).toBeNull()
    expect(getSessionEndReason()).toBe('expired')
  })

  it('deve manter a sessão quando o 401 é INVALID_CREDENTIALS', async () => {
    loginAs('USER')
    server.use(
      http.get(ECHO_URL, () =>
        HttpResponse.json(apiErrorBody(401, 'INVALID_CREDENTIALS', 'Usuário não encontrado.'), { status: 401 }),
      ),
    )

    await request('/echo').catch(() => undefined)

    expect(getSession()).not.toBeNull()
  })

  it('deve omitir parâmetros vazios da query quando o valor é string vazia', async () => {
    let search = 'x'
    server.use(
      http.get(ECHO_URL, ({ request: req }) => {
        search = new URL(req.url).search
        return HttpResponse.json({})
      }),
    )

    await request('/echo', { query: { search: '', page: 2 } })

    expect(search).toBe('?page=2')
  })
})
