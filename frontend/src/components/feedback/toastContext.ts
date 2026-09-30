import { createContext } from 'react'

export type ToastVariant = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  variant: ToastVariant
  message: string
  /** false = saindo (animação de saída em curso); removido da lista ao fim da transição. */
  open: boolean
}

export interface ToastApi {
  success: (message: string) => void
  error: (message: string) => void
  info: (message: string) => void
  dismiss: (id: number) => void
}

export const ToastContext = createContext<ToastApi | null>(null)

/** Tempo na tela: erros ficam mais (precisam ser lidos com calma). */
export const TOAST_DURATION_MS: Record<ToastVariant, number> = {
  success: 5000,
  info: 6000,
  error: 8000,
}
