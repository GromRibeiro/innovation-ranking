import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { getSession } from '../../auth/sessionStore'
import { loginAs, renderWithProviders } from '../../test/render'
import { Layout } from './Layout'

function renderLayout(route = '/') {
  return renderWithProviders(
    <Layout>
      <p>Conteúdo da página</p>
    </Layout>,
    { route, showLocation: true },
  )
}

function mainNav() {
  return screen.getByRole('navigation', { name: 'Navegação principal' })
}

describe('Layout', () => {
  it('deve exibir o título da aplicação no cabeçalho quando renderizado', () => {
    renderLayout()

    expect(screen.getByRole('banner')).toHaveTextContent('Ranking de Inovação')
    expect(screen.getByRole('link', { name: 'Ranking de Inovação' })).toHaveAttribute('href', '/')
  })

  it('deve marcar o link do ranking como página atual quando a rota é "/"', () => {
    renderLayout()

    expect(mainNav()).toContainElement(screen.getByRole('link', { name: 'Ranking', current: 'page' }))
  })

  it('deve renderizar o conteúdo dentro de main quando recebe children', () => {
    renderLayout()

    expect(screen.getByRole('main')).toHaveTextContent('Conteúdo da página')
  })

  it('deve mostrar "Entrar" e esconder links restritos quando não há sessão', () => {
    renderLayout()

    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: 'Minhas ideias' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('deve mostrar "Minhas ideias" e o nome do usuário quando o papel é USER', () => {
    loginAs('USER')

    renderLayout()

    expect(screen.getByRole('link', { name: 'Minhas ideias' })).toHaveAttribute('href', '/minhas-ideias')
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu da conta: Rafael Castro, Colaborador' })).toBeInTheDocument()
  })

  it('deve mostrar o link "Admin" quando o papel é ADMIN', () => {
    loginAs('ADMIN')

    renderLayout()

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
    expect(screen.queryByRole('link', { name: 'Minhas ideias' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Menu da conta: .+, Administrador$/ })).toBeInTheDocument()
  })

  it('deve abrir o menu com nome, papel e "Sair" quando o usuário clica no botão da conta', async () => {
    loginAs('ADMIN')
    renderLayout()

    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }))

    const menu = await screen.findByRole('menu')
    expect(menu).toHaveTextContent('Administrador')
    expect(screen.getByRole('menuitem', { name: 'Sair' })).toBeInTheDocument()
  })

  it('deve fechar o menu da conta quando o usuário pressiona Esc', async () => {
    loginAs('USER')
    renderLayout()
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }))
    await screen.findByRole('menu')

    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  })

  it('deve encerrar a sessão e ir para o ranking quando o usuário escolhe "Sair" no menu da conta', async () => {
    loginAs('USER')
    renderLayout('/minhas-ideias')

    await userEvent.click(screen.getByRole('button', { name: /Menu da conta: Rafael Castro/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sair' }))

    expect(getSession()).toBeNull()
    expect(screen.getByRole('status', { name: 'Rota atual' })).toHaveTextContent(/^\/$/)
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
  })
})
