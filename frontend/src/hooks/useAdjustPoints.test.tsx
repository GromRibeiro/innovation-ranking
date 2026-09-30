import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiErrorBody } from '../test/fixtures'
import { ADJUSTMENTS_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { adminKeys, historyKeys, rankingKeys } from './queryKeys'
import { useAdjustPoints } from './useAdjustPoints'

function setup() {
  loginAs('ADMIN')
  const client = createTestQueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useAdjustPoints(), { wrapper: createQueryWrapper(client) })
  return { ...hook, invalidate }
}

describe('useAdjustPoints', () => {
  it('deve invalidar ranking, extrato, usuários e auditoria quando o ajuste é gravado', async () => {
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ userId: 5, points: -25, justification: 'Correção de duplicidade' }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.event.points).toBe(-25)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: rankingKeys.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: historyKeys.user(5) })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.users() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.audit() })
  })

  it('deve expor ADMIN_NOT_SCORABLE sem invalidar quando o alvo é administrador (422)', async () => {
    server.use(
      http.post(ADJUSTMENTS_URL, () =>
        HttpResponse.json(apiErrorBody(422, 'ADMIN_NOT_SCORABLE', 'Administradores não recebem pontos.'), {
          status: 422,
        }),
      ),
    )
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ userId: 31, points: 10, justification: 'Tentativa de pontuar' }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('ADMIN_NOT_SCORABLE')
    expect(invalidate).not.toHaveBeenCalled()
  })
})
