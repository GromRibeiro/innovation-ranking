import { describe, expect, it } from 'vitest'
import { defaultRouteFor, readFromState, resolvePostLoginRoute } from './redirect'

describe('defaultRouteFor', () => {
  it('deve levar o ADMIN para /admin quando não há rota de origem', () => {
    expect(defaultRouteFor('ADMIN')).toBe('/admin')
  })

  it('deve levar o USER para o ranking quando não há rota de origem', () => {
    expect(defaultRouteFor('USER')).toBe('/')
  })
})

describe('resolvePostLoginRoute', () => {
  it('deve voltar para a rota de origem com a query quando o papel tem acesso', () => {
    expect(resolvePostLoginRoute({ pathname: '/admin/auditoria', search: '?x=1' }, 'ADMIN')).toBe(
      '/admin/auditoria?x=1',
    )
  })

  it('deve ir para a inicial do papel quando USER vinha da área admin', () => {
    expect(resolvePostLoginRoute({ pathname: '/admin' }, 'USER')).toBe('/')
  })

  it('deve ir para a inicial do papel quando ADMIN vinha de "Minhas ideias"', () => {
    expect(resolvePostLoginRoute({ pathname: '/minhas-ideias' }, 'ADMIN')).toBe('/admin')
  })

  it('deve ignorar a origem quando ela é a própria tela de login', () => {
    expect(resolvePostLoginRoute({ pathname: '/login' }, 'USER')).toBe('/')
  })

  it('deve usar a inicial do papel quando não há origem', () => {
    expect(resolvePostLoginRoute(null, 'ADMIN')).toBe('/admin')
  })
})

describe('readFromState', () => {
  it('deve extrair pathname e search quando o state veio do RequireAuth', () => {
    expect(readFromState({ from: { pathname: '/minhas-ideias', search: '?a=1' } })).toEqual({
      pathname: '/minhas-ideias',
      search: '?a=1',
    })
  })

  it('deve retornar null quando o state é inválido ou aponta para fora da aplicação', () => {
    expect(readFromState(null)).toBeNull()
    expect(readFromState({})).toBeNull()
    expect(readFromState({ from: 'x' })).toBeNull()
    expect(readFromState({ from: { pathname: 'https://evil.example' } })).toBeNull()
  })

  it('deve assumir search vazia quando o state não traz search', () => {
    expect(readFromState({ from: { pathname: '/admin' } })).toEqual({ pathname: '/admin', search: '' })
  })
})
