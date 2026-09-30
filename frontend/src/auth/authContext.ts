import { createContext } from 'react'
import type { LoginResponse } from '../services/authApi'
import type { Session, SessionEndReason, SessionUser } from './sessionStore'

export interface AuthContextValue {
  session: Session | null
  user: SessionUser | null
  isAuthenticated: boolean
  isAdmin: boolean
  /** Por que a última sessão terminou (`expired` → aviso na tela de login). */
  endReason: SessionEndReason | null
  signIn: (response: LoginResponse) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
