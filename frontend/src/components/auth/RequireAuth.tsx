import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { UserRole } from '../../auth/sessionStore'
import { useAuth } from '../../hooks/useAuth'
import { ForbiddenState } from '../feedback/ForbiddenState'

interface RequireAuthProps {
  /** Papel exigido. Sem papel: basta estar logado. */
  role?: UserRole
  children?: ReactNode
}

const FORBIDDEN_MESSAGES: Record<UserRole, string> = {
  ADMIN: 'A área administrativa é restrita a administradores. Entre com um usuário administrador para acessá-la.',
  USER: 'Esta área é destinada aos colaboradores que enviam ideias. Administradores não participam do ranking.',
}

/**
 * Guarda de rota: sem sessão → /login (guardando a origem para voltar depois);
 * papel diferente do exigido → tela 403. A API continua sendo quem de fato
 * autoriza (401/403); isto é só navegação.
 */
export function RequireAuth({ role, children }: RequireAuthProps) {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (role && user.role !== role) {
    return <ForbiddenState message={FORBIDDEN_MESSAGES[role]} />
  }
  return children ?? <Outlet />
}
