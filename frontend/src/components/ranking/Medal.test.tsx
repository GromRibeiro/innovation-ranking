import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Medal } from './Medal'

describe('Medal', () => {
  it.each([
    [1, '1º lugar — ouro'],
    [2, '2º lugar — prata'],
    [3, '3º lugar — bronze'],
  ] as const)('deve ter rótulo acessível quando a posição é %i', (rank, label) => {
    render(<Medal rank={rank} />)

    expect(screen.getByRole('img', { name: label })).toHaveTextContent(`${rank}º`)
  })

  it('deve manter o rótulo acessível quando renderizada no tamanho grande', () => {
    render(<Medal rank={1} size="lg" />)

    expect(screen.getByRole('img', { name: '1º lugar — ouro' })).toBeInTheDocument()
  })
})
