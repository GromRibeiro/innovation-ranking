import { describe, expect, it } from 'vitest'
import { adminKeys, historyKeys, ideaKeys, rankingKeys, userScopedKeys } from './queryKeys'

describe('rankingKeys', () => {
  it('deve normalizar parâmetros ausentes para null quando monta a chave do ranking', () => {
    expect(rankingKeys.list({ period: 'month' })).toEqual([
      'ranking',
      'list',
      { period: 'month', year: null, month: null, limit: null },
    ])
  })

  it('deve incluir período, ano, mês e limit quando todos são informados', () => {
    expect(rankingKeys.list({ period: 'month', year: 2026, month: 8, limit: 50 })).toEqual([
      'ranking',
      'list',
      { period: 'month', year: 2026, month: 8, limit: 50 },
    ])
  })

  it('deve normalizar ano e mês ausentes para null quando monta a chave dos insights', () => {
    expect(rankingKeys.insights({ period: 'year' })).toEqual(['ranking', 'insights', { period: 'year', year: null, month: null }])
  })

  it('deve compartilhar o prefixo "ranking" quando gera a chave dos insights', () => {
    expect(rankingKeys.insights({ period: 'month', year: 2026, month: 8 }).slice(0, 1)).toEqual(rankingKeys.all)
  })

  it('deve compartilhar o prefixo "ranking" quando gera as chaves de períodos', () => {
    expect(rankingKeys.periods().slice(0, 1)).toEqual(rankingKeys.all)
  })
})

describe('chaves das novas áreas', () => {
  it('deve incluir o id do usuário quando monta a chave das ideias', () => {
    expect(ideaKeys.mine(5)).toEqual(['ideas', 'mine', 5])
  })

  it('deve compartilhar o prefixo do usuário quando monta a chave de uma página do extrato', () => {
    expect(historyKeys.page(5, 2, 20).slice(0, 2)).toEqual(historyKeys.user(5))
  })

  it('deve normalizar a busca e a página quando monta a chave da lista de usuários', () => {
    expect(adminKeys.userList({ search: '  ana ' })).toEqual(['admin', 'users', { search: 'ana', page: 1, pageSize: null }])
  })

  it('deve normalizar filtros ausentes para null quando monta a chave da auditoria', () => {
    expect(adminKeys.auditList({})).toEqual([
      'admin',
      'audit-logs',
      { action: null, targetType: null, targetId: null, from: null, to: null, page: 1, pageSize: null },
    ])
  })

  it('deve incluir ideias, extrato e admin quando lista as chaves ligadas ao usuário', () => {
    expect(userScopedKeys).toEqual([['ideas'], ['history'], ['admin']])
  })
})
