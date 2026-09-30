import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'
import { loginAs, renderWithProviders } from './test/render'

describe('App', () => {
  it('deve renderizar a página de ranking dentro do layout quando a rota é "/"', async () => {
    renderWithProviders(<App />, { route: '/' })

    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ranking de colaboradores' }),
    ).toBeInTheDocument()
  })

  it('deve exibir "Página não encontrada" quando a rota não existe', () => {
    renderWithProviders(<App />, { route: '/rota-inexistente' })

    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao ranking' })).toHaveAttribute('href', '/')
  })

  it('deve levar o visitante anônimo para o login quando acessa /admin', async () => {
    renderWithProviders(<App />, { route: '/admin', showLocation: true })

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Rota atual' })).toHaveTextContent('/login')
  })

  it('deve mostrar a tela 403 quando um USER acessa /admin', () => {
    loginAs('USER')

    renderWithProviders(<App />, { route: '/admin' })

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso não permitido' })).toBeInTheDocument()
  })

  it('deve abrir a lista de usuários quando um ADMIN acessa /admin', async () => {
    loginAs('ADMIN')

    renderWithProviders(<App />, { route: '/admin', showLocation: true })

    expect(await screen.findByRole('heading', { level: 2, name: 'Usuários' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Rota atual' })).toHaveTextContent('/admin/usuarios')
  })

  it('deve levar o visitante anônimo para o login quando acessa /minhas-ideias', async () => {
    renderWithProviders(<App />, { route: '/minhas-ideias' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
  })

  it('deve abrir "Minhas ideias" quando um USER está logado', () => {
    loginAs('USER')

    renderWithProviders(<App />, { route: '/minhas-ideias' })

    expect(screen.getByRole('heading', { level: 1, name: 'Minhas ideias' })).toBeInTheDocument()
  })
})
