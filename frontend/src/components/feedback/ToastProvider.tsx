import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Toaster } from './Toaster'
import { TOAST_DURATION_MS, ToastContext, type Toast, type ToastApi, type ToastVariant } from './toastContext'

interface ToastProviderProps {
  children: ReactNode
}

/** Máximo de avisos simultâneos (os mais antigos saem primeiro). */
export const MAX_TOASTS = 4

/**
 * Estado dos avisos + remoção automática. Consumido via `useToast()`.
 * Fechar um aviso só o marca como `open: false`; o `Toaster` anima a saída e
 * chama `onRemoved` ao terminar, quando ele sai da lista.
 */
export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const clearTimer = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const dismiss = useCallback(
    (id: number) => {
      clearTimer(id)
      setToasts((current) => current.map((toast) => (toast.id === id ? { ...toast, open: false } : toast)))
    },
    [clearTimer],
  )

  const remove = useCallback(
    (id: number) => {
      clearTimer(id)
      setToasts((current) => current.filter((toast) => toast.id !== id))
    },
    [clearTimer],
  )

  const show = useCallback(
    (variant: ToastVariant, message: string) => {
      const id = nextId.current++
      setToasts((current) => {
        const next = [...current, { id, variant, message, open: true }]
        // Acima do limite, fecha (com animação) os avisos abertos mais antigos.
        let excess = next.filter((toast) => toast.open).length - MAX_TOASTS
        return next.map((toast) => {
          if (excess > 0 && toast.open) {
            excess -= 1
            clearTimer(toast.id)
            return { ...toast, open: false }
          }
          return toast
        })
      })
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), TOAST_DURATION_MS[variant]),
      )
    },
    [clearTimer, dismiss],
  )

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((timer) => clearTimeout(timer))
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => show('success', message),
      error: (message) => show('error', message),
      info: (message) => show('info', message),
      dismiss,
    }),
    [show, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismiss} onRemoved={remove} />
    </ToastContext.Provider>
  )
}
