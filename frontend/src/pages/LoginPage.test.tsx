import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { endSession } from '../auth/sessionStore'
import { apiErrorBody } from '../test/fixtures'
import { LOGIN_URL, LOGIN_USERS_URL } from '../test/handlers'
import { loginAs, renderWithProviders } from '../test/render'
import { server } from '../test/server'
import { LoginPage, SESSION_EXPIRED_MESSAGE } from './LoginPage'

function renderLogin(route: string | { pathname: string; state?: unknown } = '/login') {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<p>Outra página</p>} />
    </Routes>,
    { route, showLocation: true },
  )
}

async function chooseAndEnter(userId: string) {
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Usuário' }), userId)
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

function currentRoute() {
  return screen.getByRole('status', { name: 'Rota atual' })
}

describe('LoginPage', () => {
  it('deve avisar que é um login de demonstração sem senha quando renderizada', () => {
    renderLogin()

    expect(screen.getByRole('note')).toHaveTextContent('Login de demonstração, sem senha.')
  })

  it('deve mostrar skeleton quando a lista de usuários está carregando', () => {
    server.use(
      http.get(LOGIN_USERS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json([])
      }),
    )

    renderLogin()

    expect(screen.getByRole('status', { name: 'Carregando usuários' })).toBeInTheDocument()
  })

  it('deve listar os usuários vindos da API quando a lista carrega', async () => {
    renderLogin()

    expect(await screen.findByRole('option', { name: 'Ana Teixeira — Comercial' })).toBeInTheDocument()
  })

  it('deve mostrar erro com "Tentar novamente" quando a lista falha', async () => {
    server.use(
      http.get(LOGIN_USERS_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    renderLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os usuários')
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('deve orientar a rodar o seed quando não há usuários', async () => {
    server.use(http.get(LOGIN_USERS_URL, () => HttpResponse.json([])))

    renderLogin()

    expect(await screen.findByRole('region', { name: 'Nenhum usuário cadastrado' })).toBeInTheDocument()
  })

  it('deve levar o ADMIN para /admin quando entra sem rota de origem', async () => {
    renderLogin()

    await chooseAndEnter('31')

    expect(await screen.findByText('Outra página')).toBeInTheDocument()
    expect(currentRoute()).toHaveTextContent('/admin')
  })

  it('deve voltar para a rota de origem quando o login foi exigido por uma rota protegida', async () => {
    renderLogin({ pathname: '/login', state: { from: { pathname: '/minhas-ideias', search: '' } } })

    await chooseAndEnter('5')

    expect(await screen.findByText('Outra página')).toBeInTheDocument()
    expect(currentRoute()).toHaveTextContent('/minhas-ideias')
  })

  it('deve exibir a mensagem traduzida quando o login responde INVALID_CREDENTIALS', async () => {
    server.use(
      http.post(LOGIN_URL, () =>
        HttpResponse.json(apiErrorBody(401, 'INVALID_CREDENTIALS', 'Usuário não encontrado para login.'), {
          status: 401,
        }),
      ),
    )
    renderLogin()

    await chooseAndEnter('14')

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário não encontrado. Atualize a lista')
    expect(currentRoute()).toHaveTextContent('/login')
  })

  it('deve mostrar "Entrando…" enquanto o login está em andamento', async () => {
    server.use(
      http.post(LOGIN_URL, async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    renderLogin()

    await chooseAndEnter('14')

    expect(screen.getByRole('button', { name: 'Entrando…' })).toBeDisabled()
  })

  it('deve avisar que a sessão expirou quando o usuário foi desconectado por 401', () => {
    loginAs('USER')
    endSession('expired')

    renderLogin()

    expect(screen.getByText(SESSION_EXPIRED_MESSAGE)).toBeInTheDocument()
  })

  it('deve redirecionar para a inicial do papel quando o usuário já está logado', () => {
    loginAs('USER')

    renderLogin()

    expect(screen.getByText('Outra página')).toBeInTheDocument()
    expect(currentRoute()).toHaveTextContent(/^\/$/)
  })
})
