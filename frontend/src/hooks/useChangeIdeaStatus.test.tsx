import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiErrorBody } from '../test/fixtures'
import { IDEA_STATUS_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { historyKeys, ideaKeys, rankingKeys } from './queryKeys'
import { useChangeIdeaStatus } from './useChangeIdeaStatus'

function setup() {
  loginAs('USER')
  const client = createTestQueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useChangeIdeaStatus(), { wrapper: createQueryWrapper(client) })
  return { ...hook, invalidate }
}

describe('useChangeIdeaStatus', () => {
  it('deve invalidar ideias, ranking e extrato do autor quando a aprovação é registrada', async () => {
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ ideaId: 148, status: 'APPROVED_FOR_EVALUATION' }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.scoreEvent?.points).toBe(50)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: rankingKeys.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: historyKeys.user(5) })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ideaKeys.all })
  })

  it('deve retornar scoreEvent nulo quando a ideia é rejeitada', async () => {
    const { result } = setup()

    act(() => result.current.mutate({ ideaId: 148, status: 'REJECTED' }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.scoreEvent).toBeNull()
  })

  it('deve recarregar as ideias sem mexer no ranking quando há conflito de status (409)', async () => {
    server.use(
      http.patch(IDEA_STATUS_URL, () =>
        HttpResponse.json(apiErrorBody(409, 'IDEA_STATUS_CONFLICT', 'Conflito.'), { status: 409 }),
      ),
    )
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ ideaId: 148, status: 'IMPLEMENTED' }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('IDEA_STATUS_CONFLICT')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ideaKeys.all })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: rankingKeys.all })
  })

  it('deve expor FORBIDDEN_IDEA quando o usuário não é o autor (403)', async () => {
    server.use(
      http.patch(IDEA_STATUS_URL, () =>
        HttpResponse.json(apiErrorBody(403, 'FORBIDDEN_IDEA', 'Proibido.'), { status: 403 }),
      ),
    )
    const { result } = setup()

    act(() => result.current.mutate({ ideaId: 1, status: 'APPROVED_FOR_EVALUATION' }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.statusCode).toBe(403)
  })
})
