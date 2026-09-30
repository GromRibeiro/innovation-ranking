import { afterEach, describe, expect, it, vi } from 'vitest'
import { regularUser } from '../test/fixtures'
import {
  SESSION_STORAGE_KEY,
  endSession,
  getAccessToken,
  getSession,
  getSessionEndReason,
  resetSessionStore,
  startSession,
  subscribe,
} from './sessionStore'

afterEach(() => {
  vi.useRealTimers()
})

function storeRaw(value: unknown) {
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value))
}

describe('sessionStore', () => {
  it('deve retornar null quando não há sessão salva', () => {
    expect(getSession()).toBeNull()
    expect(getAccessToken()).toBeNull()
  })

  it('deve persistir a sessão no sessionStorage quando o login é iniciado', () => {
    startSession('abc', regularUser, 3600)

    const stored = JSON.parse(window.sessionStorage.getItem(SESSION_STORAGE_KEY) ?? 'null')
    expect(stored).toMatchObject({ accessToken: 'abc', user: regularUser })
    expect(getAccessToken()).toBe('abc')
  })

  it('deve calcular expiresAt a partir de expiresIn em segundos quando inicia a sessão', () => {
    vi.useFakeTimers({ now: new Date('2026-09-29T12:00:00Z') })

    const session = startSession('abc', regularUser, 60)

    expect(session.expiresAt).toBe(new Date('2026-09-29T12:01:00Z').getTime())
  })

  it('deve restaurar a sessão salva quando a página é recarregada', () => {
    storeRaw({ accessToken: 'salvo', user: regularUser, expiresAt: Date.now() + 60_000 })
    resetSessionStore()

    expect(getSession()).toMatchObject({ accessToken: 'salvo', user: regularUser })
  })

  it('deve descartar a sessão salva quando o formato é inválido', () => {
    storeRaw({ accessToken: 'x', user: { id: '5', name: 'X', role: 'ROOT' }, expiresAt: Date.now() + 1000 })
    resetSessionStore()

    expect(getSession()).toBeNull()
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('deve descartar a sessão salva quando o JSON está corrompido', () => {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, '{quebrado')
    resetSessionStore()

    expect(getSession()).toBeNull()
  })

  it('deve descartar a sessão salva quando o token já expirou', () => {
    storeRaw({ accessToken: 'velho', user: regularUser, expiresAt: Date.now() - 1 })
    resetSessionStore()

    expect(getSession()).toBeNull()
  })

  it('deve encerrar com motivo "expired" quando a sessão em memória expira', () => {
    vi.useFakeTimers({ now: new Date('2026-09-29T12:00:00Z') })
    startSession('abc', regularUser, 60)

    vi.setSystemTime(new Date('2026-09-29T12:02:00Z'))

    expect(getSession()).toBeNull()
    expect(getSessionEndReason()).toBe('expired')
  })

  it('deve limpar o storage e registrar o motivo quando a sessão é encerrada', () => {
    startSession('abc', regularUser, 3600)

    endSession('logout')

    expect(getSession()).toBeNull()
    expect(getSessionEndReason()).toBe('logout')
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('deve ignorar o encerramento quando não há sessão ativa', () => {
    const listener = vi.fn()
    subscribe(listener)

    endSession('expired')

    expect(listener).not.toHaveBeenCalled()
    expect(getSessionEndReason()).toBeNull()
  })

  it('deve notificar e depois parar de notificar o assinante quando ele cancela a inscrição', () => {
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)

    startSession('abc', regularUser, 3600)
    unsubscribe()
    endSession('logout')

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('deve manter a sessão em memória quando o sessionStorage está indisponível', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    startSession('abc', regularUser, 3600)

    expect(getAccessToken()).toBe('abc')
  })

  it('deve retornar null quando a leitura do sessionStorage falha', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(getSession()).toBeNull()
  })
})
