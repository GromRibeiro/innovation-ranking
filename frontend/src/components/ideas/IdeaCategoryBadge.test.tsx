import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { IdeaCategoryBadge } from './IdeaCategoryBadge'

describe('IdeaCategoryBadge', () => {
  it.each([
    ['PROCESS', 'Processo'],
    ['PRODUCT', 'Produto'],
    ['COST', 'Custo'],
    ['SUSTAINABILITY', 'Sustentabilidade'],
    ['OTHER', 'Outro'],
  ] as const)('deve exibir o rótulo em pt-BR quando a categoria é %s', (category, label) => {
    render(<IdeaCategoryBadge category={category} />)

    expect(screen.getByText('Categoria:')).toBeInTheDocument()
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('deve exibir "Sem categoria" quando a categoria é nula', () => {
    render(<IdeaCategoryBadge category={null} />)

    expect(screen.getByText('Sem categoria')).toBeInTheDocument()
    expect(screen.queryByText('Categoria:')).not.toBeInTheDocument()
  })
})
