import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { IdeaClassification } from './IdeaClassification'

describe('IdeaClassification', () => {
  it('deve exibir "Classificando…" em região aria-live educada quando a classificação está pendente', () => {
    render(<IdeaClassification aiStatus="PENDING" category={null} />)

    const region = screen.getByRole('status')
    expect(region).toHaveTextContent('Classificando…')
    expect(region).toHaveAttribute('aria-live', 'polite')
  })

  it('deve exibir a categoria quando a classificação foi concluída', () => {
    render(<IdeaClassification aiStatus="COMPLETED" category="SUSTAINABILITY" />)

    expect(screen.getByText('Sustentabilidade')).toBeInTheDocument()
    expect(screen.queryByText('Classificando…')).not.toBeInTheDocument()
  })

  it('deve exibir "Sem categoria" quando a classificação falhou', () => {
    render(<IdeaClassification aiStatus="FAILED" category={null} />)

    expect(screen.getByText('Sem categoria')).toBeInTheDocument()
  })

  it('deve manter a mesma região aria-live quando a ideia passa de pendente a classificada', () => {
    const { rerender } = render(<IdeaClassification aiStatus="PENDING" category={null} />)
    const region = screen.getByRole('status')

    rerender(<IdeaClassification aiStatus="COMPLETED" category="COST" />)

    expect(region).toHaveTextContent('Categoria:Custo')
  })
})
