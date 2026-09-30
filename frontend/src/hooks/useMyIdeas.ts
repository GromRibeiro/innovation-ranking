import { useQuery, type Query } from '@tanstack/react-query'
import { useRef } from 'react'
import { getPendingClassificationIds } from '../lib/ideas'
import type { ApiError } from '../services/api'
import { getMyIdeas, type MyIdea } from '../services/ideasApi'
import { ideaKeys } from './queryKeys'
import { useAuth } from './useAuth'

/** Intervalo do polling enquanto houver ideia com classificação pendente. */
export const CLASSIFICATION_POLL_INTERVAL_MS = 2500
/** Máximo de consultas seguidas para o mesmo conjunto de pendentes (~1 min). */
export const CLASSIFICATION_POLL_MAX_ATTEMPTS = 24

interface PollingState {
  /** Ids pendentes observados ("148,151"). */
  key: string
  /** `dataUpdateCount` quando esse conjunto de pendentes apareceu. */
  startedAt: number
}

/**
 * Ideias do usuário logado (desabilitado sem sessão).
 *
 * A classificação por IA é assíncrona: enquanto alguma ideia estiver
 * `PENDING`, a lista é consultada a cada 2,5 s para a categoria aparecer sem
 * recarregar a página. O polling para quando nenhuma estiver pendente ou após
 * {@link CLASSIFICATION_POLL_MAX_ATTEMPTS} consultas com os mesmos pendentes
 * (uma nova ideia pendente reinicia a contagem).
 */
export function useMyIdeas() {
  const { user } = useAuth()
  const pollingRef = useRef<PollingState | null>(null)

  const refetchInterval = (query: Query<MyIdea[], ApiError>): number | false => {
    const data = query.state.data
    const pendingIds = data ? getPendingClassificationIds(data) : []
    if (pendingIds.length === 0) {
      pollingRef.current = null
      return false
    }
    const key = pendingIds.join(',')
    if (pollingRef.current?.key !== key) {
      pollingRef.current = { key, startedAt: query.state.dataUpdateCount }
    }
    const attempts = query.state.dataUpdateCount - pollingRef.current.startedAt
    return attempts < CLASSIFICATION_POLL_MAX_ATTEMPTS ? CLASSIFICATION_POLL_INTERVAL_MS : false
  }

  return useQuery<MyIdea[], ApiError>({
    queryKey: ideaKeys.mine(user?.id ?? 0),
    queryFn: ({ signal }) => getMyIdeas(signal),
    enabled: user !== null,
    refetchInterval,
  })
}
