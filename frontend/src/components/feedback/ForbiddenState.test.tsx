import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ForbiddenState } from './ForbiddenState'

describe('ForbiddenState', () => {
  it('deve exibir título, mensagem e caminho de volta quando o acesso é negado', () => {
    render(
      <MemoryRouter>
        <ForbiddenState message="Área restrita a administradores." />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso não permitido' })).toBeInTheDocument()
    expect(screen.getByText('Área restrita a administradores.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao ranking' })).toHaveAttribute('href', '/')
  })
})
