import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSession } from '../auth/sessionStore'
import type { MyIdea } from '../services/ideasApi'
import { apiErrorBody, buildIdea, buildPendingIdea, myIdeasFixture } from '../test/fixtures'
import { MY_IDEAS_URL } from '../test/handlers'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { server } from '../test/server'
import { ideaKeys } from './queryKeys'
import { CLASSIFICATION_POLL_INTERVAL_MS, CLASSIFICATION_POLL_MAX_ATTEMPTS, useMyIdeas } from './useMyIdeas'

const classified = buildPendingIdea({
  category: 'COST',
  summary: 'Redução de custos: reduzir despesas com estoque parado.',
  aiStatus: 'COMPLETED',
  aiProvider: 'heuristic',
  aiProcessedAt: '2026-09-30T00:03:28.238Z',
})

/** Responde cada GET com o próximo item da sequência (o último se repete) e conta as chamadas. */
function serveSequence(responses: MyIdea[][]) {
  const calls = { count: 0 }
  server.use(
    http.get(MY_IDEAS_URL, () => {
      const body = responses[Math.min(calls.count, responses.length - 1)]
      calls.count += 1
      return HttpResponse.json(body)
    }),
  )
  return calls
}

async function advancePolls(times = 1) {
  for (let index = 0; index < times; index += 1) {
    await vi.advanceTimersByTimeAsync(CLASSIFICATION_POLL_INTERVAL_MS)
  }
}

describe('useMyIdeas', () => {
  it('deve ficar desabilitado quando não há sessão', () => {
    const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })

    expect(result.current.fetchStatus).toBe('idle')
    expect(result.current.data).toBeUndefined()
  })

  it('deve retornar as ideias do usuário quando está logado', async () => {
    loginAs('USER')

    const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(myIdeasFixture)
  })

  it('deve retornar lista vazia quando o usuário não tem ideias', async () => {
    loginAs('USER')
    server.use(http.get(MY_IDEAS_URL, () => HttpResponse.json([])))

    const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
  })

  it('deve encerrar a sessão quando a API responde 401 por token expirado', async () => {
    loginAs('USER')
    server.use(
      http.get(MY_IDEAS_URL, () =>
        HttpResponse.json(apiErrorBody(401, 'TOKEN_EXPIRED', 'Token expirado.'), { status: 401 }),
      ),
    )

    const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })

    await waitFor(() => expect(getSession()).toBeNull())
    expect(result.current.data).toBeUndefined()
  })

  describe('polling da classificação por IA', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('deve refazer a busca e trazer a categoria quando havia ideia pendente', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      loginAs('USER')
      const calls = serveSequence([[buildPendingIdea(), buildIdea()], [classified, buildIdea()]])
      const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })
      await waitFor(() => expect(result.current.data?.[0].aiStatus).toBe('PENDING'))

      await advancePolls()

      await waitFor(() => expect(result.current.data?.[0].category).toBe('COST'))
      expect(calls.count).toBe(2)
    })

    it('deve parar o polling quando nenhuma ideia está mais pendente', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      loginAs('USER')
      const calls = serveSequence([[buildPendingIdea()], [classified]])
      const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })
      await waitFor(() => expect(result.current.data?.[0].aiStatus).toBe('PENDING'))
      await advancePolls()
      await waitFor(() => expect(result.current.data?.[0].aiStatus).toBe('COMPLETED'))

      await advancePolls(3)

      expect(calls.count).toBe(2)
    })

    it('deve não fazer polling quando nenhuma ideia está pendente', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      loginAs('USER')
      const calls = serveSequence([myIdeasFixture])
      const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))

      await advancePolls(3)

      expect(calls.count).toBe(1)
    })

    it('deve desistir após o limite de tentativas quando a ideia continua pendente', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      loginAs('USER')
      const calls = serveSequence([[buildPendingIdea()]])
      const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper() })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))

      await advancePolls(CLASSIFICATION_POLL_MAX_ATTEMPTS + 5)

      expect(calls.count).toBe(1 + CLASSIFICATION_POLL_MAX_ATTEMPTS)
    })

    it('deve reiniciar a contagem quando surge uma nova ideia pendente após o limite', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      loginAs('USER')
      const stuck = [buildPendingIdea()]
      const withNew = [buildPendingIdea({ id: 201, title: 'Nova ideia' }), ...stuck]
      const calls = serveSequence([stuck])
      const client = createTestQueryClient()
      const { result } = renderHook(() => useMyIdeas(), { wrapper: createQueryWrapper(client) })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      await advancePolls(CLASSIFICATION_POLL_MAX_ATTEMPTS + 2)
      const exhausted = calls.count
      server.use(
        http.get(MY_IDEAS_URL, () => {
          calls.count += 1
          return HttpResponse.json(withNew)
        }),
      )

      await client.invalidateQueries({ queryKey: ideaKeys.all })
      await advancePolls(2)

      expect(calls.count).toBe(exhausted + 3)
    })
  })
})
