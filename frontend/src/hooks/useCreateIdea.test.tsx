import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiErrorBody } from '../test/fixtures'
import { IDEAS_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { ideaKeys, rankingKeys } from './queryKeys'
import { useCreateIdea } from './useCreateIdea'

const input = { title: 'Chatbot para onboarding', description: 'Assistente para novos colaboradores.' }

describe('useCreateIdea', () => {
  it('deve invalidar as ideias e o ranking quando a ideia é criada', async () => {
    loginAs('USER')
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useCreateIdea(), { wrapper: createQueryWrapper(client) })

    act(() => result.current.mutate(input))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.scoreEvent?.points).toBe(10)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ideaKeys.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: rankingKeys.all })
  })

  it('deve expor VALIDATION_ERROR sem invalidar o cache quando a API rejeita os dados', async () => {
    loginAs('USER')
    server.use(
      http.post(IDEAS_URL, () =>
        HttpResponse.json(apiErrorBody(400, 'VALIDATION_ERROR', 'Dados de entrada inválidos.'), { status: 400 }),
      ),
    )
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const { result } = renderHook(() => useCreateIdea(), { wrapper: createQueryWrapper(client) })

    act(() => result.current.mutate(input))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('VALIDATION_ERROR')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
