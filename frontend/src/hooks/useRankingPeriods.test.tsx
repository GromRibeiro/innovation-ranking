import { renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../services/api'
import { apiErrorBody, periodsFixture } from '../test/fixtures'
import { PERIODS_URL } from '../test/handlers'
import { createQueryWrapper } from '../test/render'
import { server } from '../test/server'
import { useRankingPeriods } from './useRankingPeriods'

describe('useRankingPeriods', () => {
  it('deve iniciar em loading quando a requisição ainda não respondeu', () => {
    server.use(
      http.get(PERIODS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(periodsFixture)
      }),
    )

    const { result } = renderHook(() => useRankingPeriods(), { wrapper: createQueryWrapper() })

    expect(result.current.isPending).toBe(true)
  })

  it('deve retornar os períodos quando a API responde com sucesso', async () => {
    const { result } = renderHook(() => useRankingPeriods(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(periodsFixture)
  })

  it('deve retornar lista de anos vazia quando ainda não há pontuação', async () => {
    const empty = { current: { year: 2026, month: 9 }, years: [] }
    server.use(http.get(PERIODS_URL, () => HttpResponse.json(empty)))

    const { result } = renderHook(() => useRankingPeriods(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.years).toEqual([])
  })

  it('deve expor ApiError quando a API responde com erro', async () => {
    server.use(
      http.get(PERIODS_URL, () =>
        HttpResponse.json(apiErrorBody(503, 'DATABASE_UNAVAILABLE', 'Banco indisponível.'), {
          status: 503,
        }),
      ),
    )

    const { result } = renderHook(() => useRankingPeriods(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect(result.current.error?.code).toBe('DATABASE_UNAVAILABLE')
  })
})
