import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiErrorBody } from '../test/fixtures'
import { SCORING_RULE_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { adminKeys, rankingKeys } from './queryKeys'
import { useUpdateScoringRule } from './useUpdateScoringRule'

function setup() {
  loginAs('ADMIN')
  const client = createTestQueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const hook = renderHook(() => useUpdateScoringRule(), { wrapper: createQueryWrapper(client) })
  return { ...hook, invalidate }
}

describe('useUpdateScoringRule', () => {
  it('deve invalidar regras e auditoria, mas não o ranking, quando o peso muda', async () => {
    const { result, invalidate } = setup()

    act(() => result.current.mutate({ eventType: 'IDEA_APPROVED', points: 60, justification: 'Incentivo trimestral' }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toMatchObject({ changed: true, previousPoints: 50 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.rules() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.audit() })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: rankingKeys.all })
  })

  it('deve retornar changed false quando o peso enviado é igual ao vigente', async () => {
    const { result } = setup()

    act(() => result.current.mutate({ eventType: 'IDEA_APPROVED', points: 50, justification: 'Reenvio do mesmo peso' }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toMatchObject({ changed: false, auditLogId: null })
  })

  it('deve expor VALIDATION_ERROR quando a justificativa é recusada pela API', async () => {
    server.use(
      http.put(SCORING_RULE_URL, () =>
        HttpResponse.json(apiErrorBody(400, 'VALIDATION_ERROR', 'Dados de entrada inválidos.'), { status: 400 }),
      ),
    )
    const { result } = setup()

    act(() => result.current.mutate({ eventType: 'IDEA_APPROVED', points: 70, justification: 'curta' }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.code).toBe('VALIDATION_ERROR')
  })
})
