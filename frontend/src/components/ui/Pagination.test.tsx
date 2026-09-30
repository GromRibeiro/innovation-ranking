import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Pagination } from './Pagination'

describe('Pagination', () => {
  it('deve não renderizar nada quando há apenas uma página', () => {
    render(<Pagination label="Paginação" page={1} totalPages={1} total={3} onPageChange={vi.fn()} />)

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('deve desabilitar "Anterior" e mostrar a posição quando está na primeira página', () => {
    render(<Pagination label="Paginação" page={1} totalPages={3} total={45} onPageChange={vi.fn()} />)

    expect(screen.getByRole('navigation', { name: 'Paginação' })).toHaveTextContent('Página 1 de 3')
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeEnabled()
  })

  it('deve pedir a página seguinte quando o usuário clica em "Próxima"', async () => {
    const onPageChange = vi.fn()
    render(<Pagination label="Paginação" page={2} totalPages={3} total={45} onPageChange={onPageChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(onPageChange).toHaveBeenCalledWith(3)
  })

  it('deve pedir a página anterior quando o usuário clica em "Anterior"', async () => {
    const onPageChange = vi.fn()
    render(<Pagination label="Paginação" page={2} totalPages={3} total={45} onPageChange={onPageChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))

    expect(onPageChange).toHaveBeenCalledWith(1)
  })

  it('deve desabilitar "Próxima" quando está na última página', () => {
    render(<Pagination label="Paginação" page={3} totalPages={3} total={45} onPageChange={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  })

  it('deve desabilitar os dois botões quando está carregando', () => {
    render(<Pagination label="Paginação" page={2} totalPages={3} total={45} onPageChange={vi.fn()} disabled />)

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
  })
})
