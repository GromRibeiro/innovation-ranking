import { useContext } from 'react'
import { ToastContext, type ToastApi } from '../components/feedback/toastContext'

/** Dispara avisos (sucesso, erro, informação). Requer `<ToastProvider>`. */
export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast deve ser usado dentro de <ToastProvider>.')
  return context
}
