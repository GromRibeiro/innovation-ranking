import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiErrorBody } from '../test/fixtures'
import { REVERT_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { historyKeys, rankingKeys } from './queryKeys'
import { useRevertEvent } from './useRevertEvent'

function setup() {
  loginAs('ADMIN')
  const client = createTestQueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useRevertEvent(), { wrapper: createQueryWrapper(client) })
  return { ...hook, invalidate }
}

const variables = { eventId: 275, userId: 5, justification: 'Aprovação registrada por engano' }

describe('useRevertEvent', () => {
  it('deve invalidar ranking e extrato do dono quando o estorno é gravado', async () => {
    const { result, invalidate } = setup()

    act(() => result.current.mutate(variables))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.event).toMatchObject({ eventType: 'REVERSAL', reversedEventId: 275 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: rankingKeys.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: historyKeys.user(5) })
  })

  it('deve recarregar o extrato quando o evento já foi estornado (409)', async () => {
    server.use(
      http.post(REVERT_URL, () =>
        HttpResponse.json(apiErrorBody(409, 'EVENT_ALREADY_REVERSED', 'Este evento já foi estornado.'), {
          status: 409,
        }),
      ),
    )
    const { result, invalidate } = setup()

    act(() => result.current.mutate(variables))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('EVENT_ALREADY_REVERSED')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: historyKeys.user(5) })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: rankingKeys.all })
  })

  it('deve expor CANNOT_REVERSE_REVERSAL sem invalidar quando o evento é um estorno (422)', async () => {
    server.use(
      http.post(REVERT_URL, () =>
        HttpResponse.json(apiErrorBody(422, 'CANNOT_REVERSE_REVERSAL', 'Não é possível estornar um estorno.'), {
          status: 422,
        }),
      ),
    )
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ ...variables, eventId: 141 }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('CANNOT_REVERSE_REVERSAL')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
