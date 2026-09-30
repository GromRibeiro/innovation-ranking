import { renderHook, waitFor } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, loginUsersFixture } from '../test/fixtures'
import { LOGIN_USERS_URL } from '../test/handlers'
import { createQueryWrapper } from '../test/render'
import { server } from '../test/server'
import { useLoginUsers } from './useLoginUsers'

describe('useLoginUsers', () => {
  it('deve iniciar em loading quando a lista ainda não respondeu', () => {
    server.use(
      http.get(LOGIN_USERS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json([])
      }),
    )

    const { result } = renderHook(() => useLoginUsers(), { wrapper: createQueryWrapper() })

    expect(result.current.isPending).toBe(true)
  })

  it('deve retornar os usuários quando a API responde com sucesso', async () => {
    const { result } = renderHook(() => useLoginUsers(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(loginUsersFixture)
  })

  it('deve retornar lista vazia quando não há usuários cadastrados', async () => {
    server.use(http.get(LOGIN_USERS_URL, () => HttpResponse.json([])))

    const { result } = renderHook(() => useLoginUsers(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
  })

  it('deve expor o erro quando a API falha', async () => {
    server.use(
      http.get(LOGIN_USERS_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    const { result } = renderHook(() => useLoginUsers(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('INTERNAL_ERROR')
  })
})
