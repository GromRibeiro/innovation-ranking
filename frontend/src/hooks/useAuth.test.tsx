import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createQueryWrapper } from '../test/render'
import { useAuth } from './useAuth'

describe('useAuth', () => {
  it('deve retornar sessão vazia quando ninguém está logado', () => {
    const { result } = renderHook(() => useAuth(), { wrapper: createQueryWrapper() })

    expect(result.current).toMatchObject({ user: null, isAuthenticated: false, isAdmin: false, endReason: null })
  })

  it('deve lançar erro claro quando usado fora do AuthProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => renderHook(() => useAuth())).toThrow('useAuth deve ser usado dentro de <AuthProvider>.')
  })
})
