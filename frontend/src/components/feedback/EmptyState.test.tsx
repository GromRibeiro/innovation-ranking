import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('deve exibir título e descrição quando ambos são informados', () => {
    render(<EmptyState title="Nenhuma pontuação neste período" description="Volte mais tarde." />)

    const region = screen.getByRole('region', { name: 'Nenhuma pontuação neste período' })
    expect(region).toHaveTextContent('Nenhuma pontuação neste período')
    expect(region).toHaveTextContent('Volte mais tarde.')
  })

  it('deve exibir apenas o título quando não há descrição', () => {
    render(<EmptyState title="Sem dados" />)

    expect(screen.getByRole('region', { name: 'Sem dados' })).toHaveTextContent(/^Sem dados$/)
  })
})
