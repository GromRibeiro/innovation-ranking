import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { augustTieItems, septemberItems } from '../../test/fixtures'
import { RankingTable } from './RankingTable'

const CAPTION = 'Classificação do período'

describe('RankingTable', () => {
  it('deve renderizar tabela semântica com cabeçalhos quando há itens', () => {
    render(<RankingTable items={septemberItems} />)

    const table = screen.getByRole('table', { name: CAPTION })
    const headers = within(table).getAllByRole('columnheader').map((cell) => cell.textContent)
    expect(headers).toEqual(['Posição', 'Colaborador', 'Departamento', 'Pontos'])
  })

  it('deve listar todos os participantes na ordem do rank quando há itens (inclui o Top 3)', () => {
    render(<RankingTable items={[...septemberItems].reverse()} />)

    const rows = within(screen.getByRole('table', { name: CAPTION })).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      'Beatriz Melo',
      'Fernando Dias',
      'Juliana Nascimento',
      'Bruno Ribeiro',
      'Igor Moreira',
    ])
    expect(within(rows[0]).getByRole('cell', { name: '1º' })).toBeInTheDocument()
  })

  it('deve renderizar lista de cartões com posição, nome, departamento e pontos quando há itens', () => {
    render(<RankingTable items={septemberItems} />)

    const cards = within(screen.getByRole('list', { name: CAPTION })).getAllByRole('listitem')
    expect(cards).toHaveLength(5)
    expect(cards[3]).toHaveTextContent('4º')
    expect(cards[3]).toHaveTextContent('Bruno Ribeiro')
    expect(cards[3]).toHaveTextContent('Engenharia')
    expect(cards[3]).toHaveTextContent('130 pontos')
  })

  it('deve formatar pontos em pt-BR quando o valor tem milhar', () => {
    render(
      <RankingTable items={[{ rank: 1, userId: 1, name: 'Ana', department: 'TI', points: 12345 }]} />,
    )

    const row = within(screen.getByRole('table')).getByRole('row', { name: /Ana/ })
    expect(within(row).getByRole('cell', { name: '12.345' })).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getByText('12.345 pontos')).toBeInTheDocument()
  })

  it('deve exibir pontos negativos quando o participante tem saldo negativo', () => {
    render(<RankingTable items={septemberItems} />)

    const row = within(screen.getByRole('table')).getByRole('row', { name: /Igor Moreira/ })
    expect(within(row).getByRole('cell', { name: '-50' })).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getByText('-50 pontos')).toBeInTheDocument()
  })

  it('deve marcar empatados e explicar o desempate quando há pontos iguais', () => {
    render(<RankingTable items={augustTieItems} />)

    const table = screen.getByRole('table')
    expect(within(within(table).getByRole('row', { name: /Bruno Ribeiro/ })).getByText('Empate')).toBeInTheDocument()
    expect(within(within(table).getByRole('row', { name: /Rafael Castro/ })).getByText('Empate')).toBeInTheDocument()
    expect(within(within(table).getByRole('row', { name: /Sabrina Azevedo/ })).queryByText('Empate')).not.toBeInTheDocument()
    expect(screen.getByText(/fica à frente quem atingiu a pontuação primeiro/)).toBeInTheDocument()
  })

  it('deve manter posições distintas na ordem do backend quando há empate', () => {
    render(<RankingTable items={augustTieItems} />)

    const cards = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(cards[0]).toHaveTextContent('1ºBruno Ribeiro')
    expect(cards[1]).toHaveTextContent('2ºRafael Castro')
  })

  it('deve omitir a nota de desempate quando não há pontos iguais', () => {
    render(<RankingTable items={septemberItems.slice(0, 3)} />)

    expect(screen.queryByText('Empate')).not.toBeInTheDocument()
    expect(screen.queryByText(/fica à frente/)).not.toBeInTheDocument()
  })

  it('deve exibir o estado vazio quando o período não tem pontuação', () => {
    render(<RankingTable items={[]} />)

    expect(screen.getByText('Nenhuma pontuação neste período')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('deve usar a legenda informada quando recebe caption', () => {
    render(<RankingTable items={septemberItems} caption="Ranking anual de 2025" />)

    expect(screen.getByRole('table', { name: 'Ranking anual de 2025' })).toBeInTheDocument()
  })
})
