import { describe, expect, it } from 'vitest'
import { ApiError } from '../services/api'
import { createQueryClient, shouldRetry } from './queryClient'

describe('shouldRetry', () => {
  it('deve não repetir quando o erro é 4xx da API', () => {
    expect(shouldRetry(0, new ApiError(400, 'VALIDATION_ERROR', 'x'))).toBe(false)
  })

  it('deve repetir uma única vez quando o erro é 5xx ou de rede', () => {
    expect(shouldRetry(0, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(true)
    expect(shouldRetry(0, new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true)
    expect(shouldRetry(1, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(false)
  })
})

describe('createQueryClient', () => {
  it('deve configurar retry, staleTime e sem refetch ao focar quando cria o client', () => {
    const defaults = createQueryClient().getDefaultOptions().queries

    expect(defaults?.retry).toBe(shouldRetry)
    expect(defaults?.staleTime).toBe(30_000)
    expect(defaults?.refetchOnWindowFocus).toBe(false)
  })
})
