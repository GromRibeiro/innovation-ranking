import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getSession } from '../auth/sessionStore'
import { createQueryWrapper } from '../test/render'
import { useAuth } from './useAuth'
import { useLogin } from './useLogin'

function useLoginWithAuth() {
  return { login: useLogin(), auth: useAuth() }
}

describe('useLogin', () => {
  it('deve iniciar a sessão quando o login é bem-sucedido', async () => {
    const { result } = renderHook(() => useLoginWithAuth(), { wrapper: createQueryWrapper() })

    act(() => result.current.login.mutate(31))

    await waitFor(() => expect(result.current.auth.user?.role).toBe('ADMIN'))
    expect(getSession()?.accessToken).toBe('token-31')
  })

  it('deve expor INVALID_CREDENTIALS e manter deslogado quando o id não existe', async () => {
    const { result } = renderHook(() => useLoginWithAuth(), { wrapper: createQueryWrapper() })

    act(() => result.current.login.mutate(999))

    await waitFor(() => expect(result.current.login.isError).toBe(true))
    expect(result.current.login.error?.code).toBe('INVALID_CREDENTIALS')
    expect(result.current.auth.user).toBeNull()
  })
})
