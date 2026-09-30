import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { resetSessionStore } from '../auth/sessionStore'
import { server } from './server'

/**
 * jsdom não implementa ResizeObserver, usado pelo posicionamento do Headless UI
 * (menus ancorados) e pelo ResponsiveContainer do Recharts. O stub não mede nada:
 * os testes do gráfico verificam a alternativa textual e o seletor de visões.
 */
class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  window.sessionStorage.clear()
  resetSessionStore()
})
afterAll(() => server.close())
