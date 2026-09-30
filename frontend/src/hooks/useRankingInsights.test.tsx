import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { RankingFilter } from '../lib/period'
import { apiErrorBody, buildInsights, emptyInsightsFixture } from '../test/fixtures'
import { INSIGHTS_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient } from '../test/render'
import { server } from '../test/server'
import { rankingKeys } from './queryKeys'
import { INSIGHTS_STALE_TIME_MS, useRankingInsights } from './useRankingInsights'

function captureSearches() {
  const searches: string[] = []
  server.use(
    http.get(INSIGHTS_URL, ({ request }) => {
      searches.push(new URL(request.url).search)
      return HttpResponse.json(buildInsights())
    }),
  )
  return searches
}

describe('useRankingInsights', () => {
  it('deve iniciar em loading quando a requisição ainda não respondeu', () => {
    server.use(
      http.get(INSIGHTS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildInsights())
      }),
    )

    const { result } = renderHook(() => useRankingInsights({ kind: 'current' }), { wrapper: createQueryWrapper() })

    expect(result.current.isPending).toBe(true)
  })

  it('deve retornar o resumo quando a API responde com sucesso', async () => {
    const { result } = renderHook(() => useRankingInsights({ kind: 'past', year: 2026, month: 8 }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.insights.highlights).toHaveLength(5)
  })

  it('deve retornar o resumo padrão quando o período não tem atividade', async () => {
    server.use(http.get(INSIGHTS_URL, () => HttpResponse.json(emptyInsightsFixture)))

    const { result } = renderHook(() => useRankingInsights({ kind: 'past', year: 2025, month: 12 }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.insights.headline).toBe('Nenhuma atividade no período')
  })

  it('deve expor ApiError quando a API falha', async () => {
    server.use(
      http.get(INSIGHTS_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    const { result } = renderHook(() => useRankingInsights({ kind: 'current' }), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toMatchObject({ code: 'INTERNAL_ERROR', statusCode: 500 })
  })

  it.each<[string, RankingFilter, string]>([
    ['mês atual', { kind: 'current' }, '?period=month'],
    ['mês anterior', { kind: 'past', year: 2026, month: 8 }, '?period=month&year=2026&month=8'],
    ['ano atual', { kind: 'year' }, '?period=year'],
    ['ano específico', { kind: 'year', year: 2025 }, '?period=year&year=2025'],
  ])('deve enviar os filtros sem limit quando o filtro é %s', async (_label, filter, expected) => {
    const searches = captureSearches()

    const { result } = renderHook(() => useRankingInsights(filter), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(searches).toEqual([expected])
  })

  it('deve buscar um novo resumo e manter o anterior como placeholder quando o período muda', async () => {
    const searches = captureSearches()
    const { result, rerender } = renderHook(({ filter }) => useRankingInsights(filter), {
      wrapper: createQueryWrapper(),
      initialProps: { filter: { kind: 'current' } as RankingFilter },
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    server.use(
      http.get(INSIGHTS_URL, async ({ request }) => {
        searches.push(new URL(request.url).search)
        await delay('infinite')
        return HttpResponse.json(buildInsights())
      }),
    )

    rerender({ filter: { kind: 'year', year: 2026 } })

    await waitFor(() => expect(searches).toEqual(['?period=month', '?period=year&year=2026']))
    expect(result.current.isPlaceholderData).toBe(true)
    // O placeholder é o resumo do mês anterior à troca, não o do ano.
    expect(result.current.data).toMatchObject({ period: 'month' })
  })

  it('deve usar staleTime alinhado ao cache de 10 min do servidor e não refazer ao focar a janela', async () => {
    const client: QueryClient = createTestQueryClient()
    const { result } = renderHook(() => useRankingInsights({ kind: 'current' }), {
      wrapper: createQueryWrapper(client),
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const query = client.getQueryCache().find({ queryKey: rankingKeys.insights({ period: 'month' }) })

    expect(INSIGHTS_STALE_TIME_MS).toBe(600_000)
    expect(query?.isStale()).toBe(false)
    expect(query?.observers[0]?.options.refetchOnWindowFocus).toBe(false)
  })
})
