import { renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ApiError, type RankingParams } from '../services/api'
import { apiErrorBody, augustTieItems, buildRanking } from '../test/fixtures'
import { RANKING_URL } from '../test/handlers'
import { createQueryWrapper } from '../test/render'
import { server } from '../test/server'
import { useRanking } from './useRanking'

describe('useRanking', () => {
  it('deve iniciar em loading quando a requisição ainda não respondeu', () => {
    server.use(
      http.get(RANKING_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildRanking())
      }),
    )

    const { result } = renderHook(() => useRanking({ period: 'month' }), {
      wrapper: createQueryWrapper(),
    })

    expect(result.current.isPending).toBe(true)
    expect(result.current.data).toBeUndefined()
  })

  it('deve retornar o ranking quando a API responde com sucesso', async () => {
    const { result } = renderHook(() => useRanking({ period: 'month' }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.items.map((item) => item.name)).toEqual([
      'Beatriz Melo',
      'Fernando Dias',
      'Juliana Nascimento',
      'Bruno Ribeiro',
      'Igor Moreira',
    ])
  })

  it('deve retornar lista vazia quando o período não tem pontuação', async () => {
    server.use(
      http.get(RANKING_URL, () => HttpResponse.json(buildRanking({ items: [], totalParticipants: 0 }))),
    )

    const { result } = renderHook(() => useRanking({ period: 'month', year: 2025, month: 12 }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.items).toEqual([])
    expect(result.current.data?.totalParticipants).toBe(0)
  })

  it('deve expor ApiError quando a API responde com erro', async () => {
    server.use(
      http.get(RANKING_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), {
          status: 500,
        }),
      ),
    )

    const { result } = renderHook(() => useRanking({ period: 'month' }), {
      wrapper: createQueryWrapper(),
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect(result.current.error).toMatchObject({ statusCode: 500, code: 'INTERNAL_ERROR' })
  })

  it('deve manter os dados anteriores como placeholder quando o filtro muda', async () => {
    server.use(
      http.get(RANKING_URL, async ({ request }) => {
        const month = new URL(request.url).searchParams.get('month')
        if (month === '8') {
          await delay(50)
          return HttpResponse.json(buildRanking({ month: 8, items: augustTieItems }))
        }
        return HttpResponse.json(buildRanking())
      }),
    )
    const { result, rerender } = renderHook((params: RankingParams) => useRanking(params), {
      wrapper: createQueryWrapper(),
      initialProps: { period: 'month' },
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    rerender({ period: 'month', year: 2026, month: 8 })

    expect(result.current.isPlaceholderData).toBe(true)
    expect(result.current.data?.month).toBe(9)
    await waitFor(() => expect(result.current.data?.month).toBe(8))
    expect(result.current.isPlaceholderData).toBe(false)
  })
})
