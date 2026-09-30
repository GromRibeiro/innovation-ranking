import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/feedback/ToastProvider'
import { useToast } from './useToast'

describe('useToast', () => {
  it('deve expor success, error, info e dismiss quando está dentro do ToastProvider', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider>

    const { result } = renderHook(() => useToast(), { wrapper })

    expect(Object.keys(result.current).sort()).toEqual(['dismiss', 'error', 'info', 'success'])
  })

  it('deve lançar erro claro quando usado fora do ToastProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => renderHook(() => useToast())).toThrow('useToast deve ser usado dentro de <ToastProvider>.')
  })
})
