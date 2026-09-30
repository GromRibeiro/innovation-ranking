import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAuth } from '../hooks/useAuth'
import { adminKeys, ideaKeys, rankingKeys } from '../hooks/queryKeys'
import { buildLoginResponse, adminUser } from '../test/fixtures'
import { createQueryWrapper, createTestQueryClient, loginAs } from '../test/render'
import { endSession } from './sessionStore'

describe('AuthProvider', () => {
  it('deve expor a sessão restaurada quando já existe login', () => {
    loginAs('ADMIN')

    const { result } = renderHook(() => useAuth(), { wrapper: createQueryWrapper() })

    expect(result.current.user).toEqual(adminUser)
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.isAdmin).toBe(true)
  })

  it('deve atualizar o contexto quando signIn recebe a resposta do login', () => {
    const { result } = renderHook(() => useAuth(), { wrapper: createQueryWrapper() })

    act(() => result.current.signIn(buildLoginResponse()))

    expect(result.current.user?.name).toBe('Rafael Castro')
    expect(result.current.isAdmin).toBe(false)
    expect(result.current.session?.accessToken).toBe('token-5')
  })

  it('deve remover do cache as queries do usuário quando ele sai', () => {
    loginAs('USER')
    const client = createTestQueryClient()
    client.setQueryData(ideaKeys.mine(5), [])
    client.setQueryData(adminKeys.rules(), [])
    client.setQueryData(rankingKeys.periods(), { current: { year: 2026, month: 9 }, years: [] })
    const { result } = renderHook(() => useAuth(), { wrapper: createQueryWrapper(client) })

    act(() => result.current.signOut())

    expect(result.current.user).toBeNull()
    expect(result.current.endReason).toBe('logout')
    expect(client.getQueryData(ideaKeys.mine(5))).toBeUndefined()
    expect(client.getQueryData(adminKeys.rules())).toBeUndefined()
    expect(client.getQueryData(rankingKeys.periods())).toEqual({ current: { year: 2026, month: 9 }, years: [] })
  })

  it('deve informar motivo "expired" quando a sessão é encerrada por 401', () => {
    loginAs('USER')
    const { result } = renderHook(() => useAuth(), { wrapper: createQueryWrapper() })

    act(() => endSession('expired'))

    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.endReason).toBe('expired')
  })
})
