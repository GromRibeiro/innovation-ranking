import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { loginAs, renderWithProviders } from '../../test/render'
import { RequireAuth } from './RequireAuth'

function renderRoutes(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<h1>Tela de login</h1>} />
      <Route element={<RequireAuth role="ADMIN" />}>
        <Route path="/admin" element={<h1>Área admin</h1>} />
      </Route>
      <Route
        path="/privada"
        element={
          <RequireAuth>
            <h1>Área logada</h1>
          </RequireAuth>
        }
      />
    </Routes>,
    { route, showLocation: true },
  )
}

describe('RequireAuth', () => {
  it('deve redirecionar para o login quando o visitante é anônimo', () => {
    renderRoutes('/admin')

    expect(screen.getByRole('heading', { name: 'Tela de login' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Rota atual' })).toHaveTextContent('/login')
  })

  it('deve mostrar a tela 403 quando o papel é USER em rota de ADMIN', () => {
    loginAs('USER')

    renderRoutes('/admin')

    expect(screen.getByRole('heading', { name: 'Acesso não permitido' })).toBeInTheDocument()
    expect(screen.getByText(/restrita a administradores/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Área admin' })).not.toBeInTheDocument()
  })

  it('deve renderizar a rota filha quando o papel é ADMIN', () => {
    loginAs('ADMIN')

    renderRoutes('/admin')

    expect(screen.getByRole('heading', { name: 'Área admin' })).toBeInTheDocument()
  })

  it('deve renderizar os children quando basta estar logado', () => {
    loginAs('USER')

    renderRoutes('/privada')

    expect(screen.getByRole('heading', { name: 'Área logada' })).toBeInTheDocument()
  })

  it('deve explicar que a área é de colaboradores quando ADMIN acessa rota de USER', () => {
    loginAs('ADMIN')

    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth role="USER" />}>
          <Route path="/minhas-ideias" element={<h1>Ideias</h1>} />
        </Route>
      </Routes>,
      { route: '/minhas-ideias' },
    )

    expect(screen.getByText(/destinada aos colaboradores/)).toBeInTheDocument()
  })
})
