import { useContext } from 'react'
import { AuthContext, type AuthContextValue } from '../auth/authContext'

/** Sessão atual do login mock. Deve ser usado dentro de `<AuthProvider>`. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.')
  return context
}
