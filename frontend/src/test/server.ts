import { setupServer } from 'msw/node'
import { defaultHandlers } from './handlers'

/** Servidor MSW compartilhado. Nenhum teste faz requisição real. */
export const server = setupServer(...defaultHandlers)
