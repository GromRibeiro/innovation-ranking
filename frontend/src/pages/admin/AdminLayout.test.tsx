import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AdminLayout } from './AdminLayout'

function renderLayout(route: string) {
  render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route path="regras" element={<p>Conteúdo das regras</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('AdminLayout', () => {
  it('deve exibir a navegação das seções e marcar a atual quando a rota é uma seção', () => {
    renderLayout('/admin/regras')

    const nav = screen.getByRole('navigation', { name: 'Seções da administração' })
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Usuários' }))
    expect(screen.getByRole('link', { name: 'Regras de pontuação', current: 'page' })).toHaveAttribute(
      'href',
      '/admin/regras',
    )
    expect(screen.getByRole('link', { name: 'Auditoria' })).toHaveAttribute('href', '/admin/auditoria')
  })

  it('deve renderizar o conteúdo da sub-rota quando a seção é aberta', () => {
    renderLayout('/admin/regras')

    expect(screen.getByRole('heading', { level: 1, name: 'Administração' })).toBeInTheDocument()
    expect(screen.getByText('Conteúdo das regras')).toBeInTheDocument()
  })
})
