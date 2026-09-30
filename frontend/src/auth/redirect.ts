import type { UserRole } from './sessionStore'

export interface FromLocation {
  pathname: string
  search?: string
}

/** Página inicial de cada papel depois do login. */
export function defaultRouteFor(role: UserRole): string {
  return role === 'ADMIN' ? '/admin' : '/'
}

/**
 * Para onde ir depois do login: a rota de origem (guardada pelo RequireAuth),
 * se o papel tiver acesso a ela; senão, a página inicial do papel.
 */
export function resolvePostLoginRoute(from: FromLocation | null | undefined, role: UserRole): string {
  if (!from || from.pathname === '/login') return defaultRouteFor(role)
  const isAdminArea = from.pathname === '/admin' || from.pathname.startsWith('/admin/')
  const isUserArea = from.pathname === '/minhas-ideias'
  if ((isAdminArea && role !== 'ADMIN') || (isUserArea && role !== 'USER')) return defaultRouteFor(role)
  return `${from.pathname}${from.search ?? ''}`
}

/** Lê `state.from` gravado pelo RequireAuth, sem confiar no formato. */
export function readFromState(state: unknown): FromLocation | null {
  if (typeof state !== 'object' || state === null) return null
  const from = (state as { from?: unknown }).from
  if (typeof from !== 'object' || from === null) return null
  const { pathname, search } = from as { pathname?: unknown; search?: unknown }
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return null
  return { pathname, search: typeof search === 'string' ? search : '' }
}
