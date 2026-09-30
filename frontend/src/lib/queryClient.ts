import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../services/api'

export const MAX_QUERY_RETRIES = 1

/** Repete no máximo 1 vez, e nunca para erros 4xx (a resposta não mudaria). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.isClientError) return false
  return failureCount < MAX_QUERY_RETRIES
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  })
}
