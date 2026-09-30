import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, buildHistory, buildPage } from '../test/fixtures'
import { HISTORY_URL } from '../test/handlers'
import { createQueryWrapper, loginAs } from '../test/render'
import { server } from '../test/server'
import { useUserHistory } from './useUserHistory'

describe('useUserHistory', () => {
  it('deve retornar o extrato com eventos quando a API responde com sucesso', async () => {
    loginAs('ADMIN')

    const { result } = renderHook(() => useUserHistory(5, 1), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.user.name).toBe('Rafael Castro')
    expect(result.current.data?.events.items).toHaveLength(4)
  })

  it('deve retornar extrato vazio quando o usuário não tem eventos', async () => {
    loginAs('ADMIN')
    server.use(
      http.get(HISTORY_URL, () =>
        HttpResponse.json(buildHistory({ totalPoints: 0, monthlyTotals: [], events: buildPage([]) })),
      ),
    )

    const { result } = renderHook(() => useUserHistory(20, 1), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.events.items).toEqual([])
  })

  it('deve expor USER_NOT_FOUND quando o usuário não existe (404)', async () => {
    loginAs('ADMIN')
    server.use(
      http.get(HISTORY_URL, () =>
        HttpResponse.json(apiErrorBody(404, 'USER_NOT_FOUND', 'Usuário não encontrado.'), { status: 404 }),
      ),
    )

    const { result } = renderHook(() => useUserHistory(999, 1), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('USER_NOT_FOUND')
  })

  it('deve ficar desabilitado quando o id não é um inteiro positivo', () => {
    const { result } = renderHook(() => useUserHistory(Number.NaN, 1), { wrapper: createQueryWrapper() })

    expect(result.current.fetchStatus).toBe('idle')
  })
})
