import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, scoringRulesFixture } from '../test/fixtures'
import { SCORING_RULES_URL } from '../test/handlers'
import { createQueryWrapper, loginAs } from '../test/render'
import { server } from '../test/server'
import { useScoringRules } from './useScoringRules'

describe('useScoringRules', () => {
  it('deve retornar as regras quando a API responde com sucesso', async () => {
    loginAs('ADMIN')

    const { result } = renderHook(() => useScoringRules(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(scoringRulesFixture)
  })

  it('deve retornar lista vazia quando não há regras', async () => {
    loginAs('ADMIN')
    server.use(http.get(SCORING_RULES_URL, () => HttpResponse.json([])))

    const { result } = renderHook(() => useScoringRules(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
  })

  it('deve expor AUTHENTICATION_REQUIRED quando não há token (401)', async () => {
    server.use(
      http.get(SCORING_RULES_URL, () =>
        HttpResponse.json(apiErrorBody(401, 'AUTHENTICATION_REQUIRED', 'Autenticação necessária.'), {
          status: 401,
        }),
      ),
    )

    const { result } = renderHook(() => useScoringRules(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.statusCode).toBe(401)
  })
})
