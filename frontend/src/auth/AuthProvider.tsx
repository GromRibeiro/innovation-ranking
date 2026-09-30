import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { userScopedKeys } from '../hooks/queryKeys'
import type { LoginResponse } from '../services/authApi'
import { AuthContext, type AuthContextValue } from './authContext'
import { endSession, getSession, getSessionEndReason, startSession, subscribe } from './sessionStore'

interface AuthProviderProps {
  children: ReactNode
}

/**
 * Expõe a sessão do login mock. A fonte da verdade é o `sessionStore`
 * (também lido pelo cliente da API para enviar o Bearer e encerrar a sessão
 * em 401). Quando o usuário muda ou sai, o cache das queries que dependem
 * dele é descartado.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const session = useSyncExternalStore(subscribe, getSession, getSession)
  const endReason = session ? null : getSessionEndReason()
  const userId = session?.user.id ?? null
  const previousUserId = useRef(userId)

  useEffect(() => {
    if (previousUserId.current === userId) return
    previousUserId.current = userId
    userScopedKeys.forEach((queryKey) => queryClient.removeQueries({ queryKey }))
  }, [userId, queryClient])

  const signIn = useCallback((response: LoginResponse) => {
    startSession(response.accessToken, response.user, response.expiresIn)
  }, [])

  const signOut = useCallback(() => endSession('logout'), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isAdmin: session?.user.role === 'ADMIN',
      endReason,
      signIn,
      signOut,
    }),
    [session, endReason, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
