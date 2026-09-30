import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { augustTieItems, septemberItems } from '../../test/fixtures'
import { Podium } from './Podium'

const podiumList = () =>
  within(screen.getByRole('region', { name: 'Top 3' })).getByRole('list')

describe('Podium', () => {
  it('deve exibir somente os 3 primeiros em ordem 1, 2, 3 quando há mais participantes', () => {
    render(<Podium items={septemberItems} />)

    const places = within(podiumList()).getAllByRole('listitem')
    expect(places).toHaveLength(3)
    expect(places[0]).toHaveTextContent('Beatriz Melo')
    expect(places[1]).toHaveTextContent('Fernando Dias')
    expect(places[2]).toHaveTextContent('Juliana Nascimento')
    expect(screen.queryByText('Bruno Ribeiro')).not.toBeInTheDocument()
  })

  it('deve atribuir ouro, prata e bronze às posições corretas quando há 3 ou mais participantes', () => {
    render(<Podium items={septemberItems} />)

    const [first, second, third] = within(podiumList()).getAllByRole('listitem')
    expect(within(first).getByRole('img', { name: '1º lugar — ouro' })).toBeInTheDocument()
    expect(within(second).getByRole('img', { name: '2º lugar — prata' })).toBeInTheDocument()
    expect(within(third).getByRole('img', { name: '3º lugar — bronze' })).toBeInTheDocument()
  })

  it('deve identificar cada cartão com posição e nome quando renderiza o pódio', () => {
    render(<Podium items={septemberItems} />)

    expect(screen.getByRole('article', { name: '1º lugar: Beatriz Melo' })).toHaveTextContent(
      '260 pontos',
    )
    expect(screen.getByRole('article', { name: '2º lugar: Fernando Dias' })).toHaveTextContent('Produto')
  })

  it('deve ordenar pelo rank quando os itens chegam fora de ordem', () => {
    render(<Podium items={[...septemberItems].reverse()} />)

    const [first] = within(podiumList()).getAllByRole('listitem')
    expect(first).toHaveTextContent('Beatriz Melo')
  })

  it('deve respeitar o desempate do backend quando o 1º e o 2º têm os mesmos pontos', () => {
    render(<Podium items={augustTieItems} />)

    expect(screen.getByRole('article', { name: '1º lugar: Bruno Ribeiro' })).toHaveTextContent('230 pontos')
    expect(screen.getByRole('article', { name: '2º lugar: Rafael Castro' })).toHaveTextContent('230 pontos')
  })

  it('deve exibir apenas a medalha de ouro quando há 1 participante', () => {
    render(<Podium items={septemberItems.slice(0, 1)} />)

    expect(within(podiumList()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('img', { name: '1º lugar — ouro' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /prata|bronze/ })).not.toBeInTheDocument()
  })

  it('deve exibir ouro e prata sem bronze quando há 2 participantes', () => {
    render(<Podium items={septemberItems.slice(0, 2)} />)

    expect(within(podiumList()).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('img', { name: '2º lugar — prata' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: '3º lugar — bronze' })).not.toBeInTheDocument()
  })

  it('deve não renderizar nada quando não há participantes', () => {
    const { container } = render(<Podium items={[]} />)

    expect(screen.queryByRole('region', { name: 'Top 3' })).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })

  it('deve formatar pontos negativos em pt-BR quando um medalhista tem saldo negativo', () => {
    render(<Podium items={[{ rank: 1, userId: 1, name: 'Ana', department: 'TI', points: -1500 }]} />)

    expect(screen.getByRole('article', { name: '1º lugar: Ana' })).toHaveTextContent('-1.500 pontos')
  })
})
