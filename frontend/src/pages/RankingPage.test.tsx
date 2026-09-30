import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, augustTieItems, buildInsights, buildRanking, emptyInsightsFixture } from '../test/fixtures'
import { INSIGHTS_URL, PERIODS_URL, RANKING_URL } from '../test/handlers'
import { renderWithProviders } from '../test/render'
import { server } from '../test/server'
import { RANKING_LIMIT, RankingPage } from './RankingPage'

/** Exibe a query string atual para verificar a sincronização com a URL. */
function LocationProbe() {
  const location = useLocation()
  return <output aria-label="URL atual">{location.search}</output>
}

function renderPage(route = '/') {
  return renderWithProviders(
    <>
      <RankingPage />
      <LocationProbe />
    </>,
    { route },
  )
}

/** Registra as query strings recebidas pelo endpoint de ranking. */
function captureRankingRequests() {
  const searches: string[] = []
  server.use(
    http.get(RANKING_URL, ({ request }) => {
      const url = new URL(request.url)
      searches.push(url.search)
      const isYear = url.searchParams.get('period') === 'year'
      return HttpResponse.json(
        buildRanking({
          period: isYear ? 'year' : 'month',
          year: Number(url.searchParams.get('year') ?? 2026),
          month: isYear ? null : Number(url.searchParams.get('month') ?? 9),
        }),
      )
    }),
  )
  return searches
}

async function expectPeriodLabel(label: string) {
  const heading = screen.getByRole('heading', { level: 1 })
  await waitFor(() => expect(heading).toHaveAccessibleDescription(label))
}

/** Tabela do ranking (a tabela oculta dos gráficos também tem role table). */
const RANKING_TABLE = 'Classificação do período'
const currentUrl = () => screen.getByRole('status', { name: 'URL atual' }).textContent

describe('RankingPage', () => {
  it('deve exibir skeletons quando o ranking está carregando', async () => {
    server.use(
      http.get(RANKING_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildRanking())
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando pódio' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Carregando classificação' })).toBeInTheDocument()
  })

  it('deve exibir pódio e classificação do mês atual quando a API responde com dados', async () => {
    renderPage()

    expect(await screen.findByRole('article', { name: '1º lugar: Beatriz Melo' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ranking de colaboradores' })).toBeInTheDocument()
    await expectPeriodLabel('Setembro de 2026')
    expect(screen.getByRole('table', { name: 'Classificação do período' })).toBeInTheDocument()
    expect(screen.getByText(/Exibindo 5 de 5 participantes/)).toBeInTheDocument()
  })

  it('deve pedir o mês atual com o limite padrão quando a URL não tem filtros', async () => {
    const searches = captureRankingRequests()

    renderPage()

    await screen.findByRole('table', { name: RANKING_TABLE })
    expect(searches).toEqual([`?period=month&limit=${RANKING_LIMIT}`])
    expect(screen.getByRole('tab', { name: 'Mês atual' })).toHaveAttribute('aria-selected', 'true')
  })

  it('deve exibir o estado vazio quando o período não tem pontuação', async () => {
    server.use(
      http.get(RANKING_URL, () => HttpResponse.json(buildRanking({ items: [], totalParticipants: 0 }))),
    )

    renderPage('/?period=month&year=2025&month=12')

    expect(await screen.findByText('Nenhuma pontuação neste período')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: RANKING_TABLE })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Top 3' })).not.toBeInTheDocument()
  })

  it('deve exibir o erro com a mensagem da API quando o ranking falha', async () => {
    server.use(
      http.get(RANKING_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar o ranking')
    expect(alert).toHaveTextContent('Erro interno do servidor.')
  })

  it('deve recarregar o ranking quando o usuário clica em "Tentar novamente" após um erro', async () => {
    server.use(
      http.get(
        RANKING_URL,
        () => HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
        { once: true },
      ),
    )
    renderPage()
    const alert = await screen.findByRole('alert')

    await userEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByRole('article', { name: '1º lugar: Beatriz Melo' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('deve ler um mês anterior da URL quando period=month traz ano e mês', async () => {
    const searches = captureRankingRequests()

    renderPage('/?period=month&year=2026&month=8')

    await expectPeriodLabel('Agosto de 2026')
    expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toHaveAttribute('aria-selected', 'true')
    expect(searches).toEqual([`?period=month&year=2026&month=8&limit=${RANKING_LIMIT}`])
  })

  it('deve ler o filtro anual da URL quando period=year traz o ano', async () => {
    const searches = captureRankingRequests()

    renderPage('/?period=year&year=2025')

    await expectPeriodLabel('Ano de 2025')
    expect(await screen.findByRole('combobox', { name: 'Ano' })).toHaveDisplayValue('2025')
    expect(searches).toEqual([`?period=year&year=2025&limit=${RANKING_LIMIT}`])
  })

  it('deve cair no mês atual quando a URL tem parâmetros inválidos', async () => {
    const searches = captureRankingRequests()

    renderPage('/?period=month&year=2026&month=13')

    await screen.findByRole('table', { name: RANKING_TABLE })
    expect(screen.getByRole('tab', { name: 'Mês atual' })).toHaveAttribute('aria-selected', 'true')
    expect(searches).toEqual([`?period=month&limit=${RANKING_LIMIT}`])
  })

  it('deve tratar como mês atual quando a URL aponta para o mês corrente', async () => {
    renderPage('/?period=month&year=2026&month=9')

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Mês atual' })).toHaveAttribute('aria-selected', 'true'),
    )
    expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toHaveAttribute('aria-selected', 'false')
  })

  it('deve atualizar a URL e buscar o anual quando o usuário troca para a aba "Anual"', async () => {
    const searches = captureRankingRequests()
    renderPage()
    await screen.findByRole('table', { name: RANKING_TABLE })

    await userEvent.click(screen.getByRole('tab', { name: 'Anual' }))

    expect(currentUrl()).toBe('?period=year')
    await expectPeriodLabel('Ano de 2026')
    expect(searches).toContain(`?period=year&limit=${RANKING_LIMIT}`)
  })

  it('deve atualizar a URL com ano e mês quando o usuário escolhe um mês anterior', async () => {
    renderPage()
    await screen.findByRole('table', { name: RANKING_TABLE })
    await userEvent.click(await screen.findByRole('tab', { name: 'Meses anteriores' }))

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Mês' }), 'Outubro de 2025')

    expect(currentUrl()).toBe('?period=month&year=2025&month=10')
    await expectPeriodLabel('Outubro de 2025')
  })

  it('deve manter os dados anteriores e avisar a atualização quando o novo período demora', async () => {
    server.use(
      http.get(RANKING_URL, async ({ request }) => {
        if (new URL(request.url).searchParams.get('period') === 'year') await delay('infinite')
        return HttpResponse.json(buildRanking({ items: augustTieItems }))
      }),
    )
    renderPage()
    await screen.findByRole('table', { name: RANKING_TABLE })

    await userEvent.click(screen.getByRole('tab', { name: 'Anual' }))

    expect(await screen.findByText('Atualizando ranking…')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: RANKING_TABLE })).toBeInTheDocument()
  })

  it('deve avisar e permitir tentar novamente quando os períodos falham', async () => {
    server.use(
      http.get(PERIODS_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar os períodos')
    expect(within(alert).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: RANKING_TABLE })).toBeInTheDocument()
  })

  it('deve recarregar os períodos quando o usuário tenta novamente após a falha', async () => {
    server.use(
      http.get(
        PERIODS_URL,
        () => HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
        { once: true },
      ),
    )
    renderPage()
    const alert = await screen.findByRole('alert')

    await userEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(screen.getByRole('tab', { name: 'Meses anteriores' })).toBeEnabled()
  })

  describe('resumo do período (insights)', () => {
    const insightsCard = () => screen.getByRole('region', { name: 'Resumo do período' })

    it('deve exibir o resumo do período junto com o ranking quando as duas APIs respondem', async () => {
      renderPage('/?period=month&year=2026&month=8')

      expect(
        await within(insightsCard()).findByText('Agosto de 2026: 1.460 pontos entre 11 participantes'),
      ).toBeInTheDocument()
      expect(within(insightsCard()).getByText('Resumo automático')).toBeInTheDocument()
      expect(await screen.findByRole('table', { name: 'Classificação do período' })).toBeInTheDocument()
    })

    it('deve pedir os insights com o mesmo filtro da URL e sem limit quando a página abre', async () => {
      const searches: string[] = []
      server.use(
        http.get(INSIGHTS_URL, ({ request }) => {
          searches.push(new URL(request.url).search)
          return HttpResponse.json(buildInsights())
        }),
      )

      renderPage('/?period=year&year=2025')

      await within(insightsCard()).findByText('Agosto de 2026: 1.460 pontos entre 11 participantes')
      expect(searches).toEqual(['?period=year&year=2025'])
    })

    it('deve buscar os insights do novo período quando o usuário troca o filtro', async () => {
      const searches: string[] = []
      server.use(
        http.get(INSIGHTS_URL, ({ request }) => {
          searches.push(new URL(request.url).search)
          return HttpResponse.json(buildInsights())
        }),
      )
      renderPage()
      await screen.findByRole('table', { name: RANKING_TABLE })

      await userEvent.click(screen.getByRole('tab', { name: 'Anual' }))

      await waitFor(() => expect(searches).toEqual(['?period=month', '?period=year']))
    })

    it('deve exibir o skeleton do resumo quando os insights estão carregando', async () => {
      server.use(
        http.get(INSIGHTS_URL, async () => {
          await delay('infinite')
          return HttpResponse.json(buildInsights())
        }),
      )

      renderPage()

      expect(
        within(insightsCard()).getByRole('status', { name: 'Carregando resumo do período' }),
      ).toBeInTheDocument()
      expect(await screen.findByRole('table', { name: RANKING_TABLE })).toBeInTheDocument()
    })

    it('deve exibir o estado vazio do resumo quando o período não tem atividade', async () => {
      server.use(http.get(INSIGHTS_URL, () => HttpResponse.json(emptyInsightsFixture)))

      renderPage('/?period=month&year=2025&month=12')

      expect(await within(insightsCard()).findByText('Nenhuma atividade no período')).toBeInTheDocument()
    })

    it('deve manter o ranking visível quando a API de insights falha', async () => {
      server.use(
        http.get(INSIGHTS_URL, () =>
          HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
        ),
      )

      renderPage()

      const alert = await within(insightsCard()).findByRole('alert')
      expect(alert).toHaveTextContent('Não foi possível carregar o resumo do período')
      expect(await screen.findByRole('table', { name: 'Classificação do período' })).toBeInTheDocument()
      expect(screen.getByRole('article', { name: '1º lugar: Beatriz Melo' })).toBeInTheDocument()
      expect(screen.getAllByRole('alert')).toHaveLength(1)
    })

    it('deve recarregar o resumo quando o usuário clica em "Tentar novamente" no card', async () => {
      server.use(
        http.get(
          INSIGHTS_URL,
          () => HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
          { once: true },
        ),
      )
      renderPage()
      const alert = await within(insightsCard()).findByRole('alert')

      await userEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))

      expect(await within(insightsCard()).findByText('Resumo automático')).toBeInTheDocument()
      expect(within(insightsCard()).queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('gráficos do período', () => {
    const chartSection = () => screen.findByRole('region', { name: 'Gráficos do período' })

    it('deve exibir os gráficos com um único request de insights quando a página abre', async () => {
      let requests = 0
      server.use(
        http.get(INSIGHTS_URL, () => {
          requests += 1
          return HttpResponse.json(buildInsights())
        }),
      )

      renderPage('/?period=month&year=2026&month=8')

      expect(await within(await chartSection()).findByRole('table', { name: 'Pontos por tipo de evento' })).toBeInTheDocument()
      await screen.findByText('Agosto de 2026: 1.460 pontos entre 11 participantes')
      expect(requests).toBe(1)
    })

    it('deve esconder os gráficos e manter um único aviso quando a API de insights falha', async () => {
      server.use(
        http.get(INSIGHTS_URL, () =>
          HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
        ),
      )

      renderPage()

      await screen.findByRole('alert')
      expect(screen.queryByRole('region', { name: 'Gráficos do período' })).not.toBeInTheDocument()
      expect(await screen.findByRole('table', { name: RANKING_TABLE })).toBeInTheDocument()
    })
  })
})
