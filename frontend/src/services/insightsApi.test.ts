import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ApiError } from './api'
import { apiErrorBody, buildInsights } from '../test/fixtures'
import { INSIGHTS_URL } from '../test/handlers'
import { server } from '../test/server'
import { getRankingInsights } from './insightsApi'

describe('insightsApi', () => {
  it('deve enviar período, ano e mês sem limit quando busca os insights de um mês', async () => {
    let search = ''
    server.use(
      http.get(INSIGHTS_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildInsights())
      }),
    )

    const response = await getRankingInsights({ period: 'month', year: 2026, month: 8 })

    expect(search).toBe('?period=month&year=2026&month=8')
    expect(response.insights.headline).toBe('Agosto de 2026: 1.460 pontos entre 11 participantes')
  })

  it('deve omitir ano e mês quando busca o ano atual', async () => {
    let search = ''
    server.use(
      http.get(INSIGHTS_URL, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json(buildInsights({ period: 'year', month: null }))
      }),
    )

    await getRankingInsights({ period: 'year' })

    expect(search).toBe('?period=year')
  })

  it('deve lançar ApiError com o código da API quando o filtro é inválido', async () => {
    server.use(
      http.get(INSIGHTS_URL, () =>
        HttpResponse.json(apiErrorBody(400, 'INCOMPLETE_PERIOD_FILTER', 'Informe year e month juntos.'), {
          status: 400,
        }),
      ),
    )

    await expect(getRankingInsights({ period: 'month', year: 2026 })).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INCOMPLETE_PERIOD_FILTER',
    } satisfies Partial<ApiError>)
  })
})
