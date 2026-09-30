import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListSkeleton } from './ListSkeleton'

describe('ListSkeleton', () => {
  it('deve anunciar o carregamento com o rótulo informado quando renderizado', () => {
    render(<ListSkeleton label="Carregando usuários" />)

    expect(screen.getByRole('status', { name: 'Carregando usuários' })).toHaveTextContent('Carregando usuários…')
  })
})
