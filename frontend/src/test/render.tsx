import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../auth/AuthProvider'
import { startSession, type SessionUser } from '../auth/sessionStore'
import { ToastProvider } from '../components/feedback/ToastProvider'
import { adminUser, regularUser } from './fixtures'
import { LocationDisplay } from './LocationDisplay'

/** QueryClient isolado por teste, sem retry (erros aparecem na hora). */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  })
}

/** Wrapper para `renderHook`: QueryClient + AuthProvider. */
export function createQueryWrapper(client = createTestQueryClient()) {
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    )
  }
}

/** Inicia uma sessão de teste (token fictício, válido por 1 h). */
export function loginAs(user: SessionUser | 'USER' | 'ADMIN' = 'USER'): SessionUser {
  const resolved = user === 'USER' ? regularUser : user === 'ADMIN' ? adminUser : user
  startSession(`token-${resolved.id}`, resolved, 3600)
  return resolved
}

interface ProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  route?: string | { pathname: string; state?: unknown }
  client?: QueryClient
  /** Renderiza um <output> com a rota atual (role "status", nome "Rota atual"). */
  showLocation?: boolean
}

export function renderWithProviders(
  ui: ReactElement,
  { route = '/', client = createTestQueryClient(), showLocation = false, ...options }: ProvidersOptions = {},
) {
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>
            <ToastProvider>
              {ui}
              {showLocation && <LocationDisplay />}
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
      options,
    ),
  }
}
