import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { adminUsersItems } from '../../test/fixtures'
import { UserList } from './UserList'

function renderList() {
  render(
    <MemoryRouter>
      <UserList users={adminUsersItems} />
    </MemoryRouter>,
  )
}

describe('UserList', () => {
  it('deve listar nome, e-mail, departamento e total de pontos quando recebe usuários', () => {
    renderList()

    const row = screen.getByRole('row', { name: /Rafael Castro/ })
    expect(within(row).getByText('rafael.castro@example.com')).toBeInTheDocument()
    expect(row).toHaveTextContent('Recursos Humanos')
    expect(row).toHaveTextContent('1.840 pontos')
  })

  it('deve destacar o papel de administrador quando o usuário é ADMIN', () => {
    renderList()

    const row = screen.getByRole('row', { name: /Administrador do Programa/ })
    expect(within(row).getByText('Administrador')).toBeInTheDocument()
  })

  it('deve apontar o link do extrato para a rota do usuário quando renderizado', () => {
    renderList()

    expect(screen.getByRole('link', { name: 'Ver extrato de Ana Teixeira' })).toHaveAttribute(
      'href',
      '/admin/usuarios/14',
    )
  })

  it('deve manter os cabeçalhos da tabela quando renderizado', () => {
    renderList()

    expect(screen.getByRole('columnheader', { name: 'Pontos (total)' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(adminUsersItems.length + 1)
  })
})
