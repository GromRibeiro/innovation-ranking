import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { adminUsersItems, apiErrorBody, buildPage } from '../../test/fixtures'
import { ADMIN_USERS_URL } from '../../test/handlers'
import { loginAs, renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { AdminUsersPage } from './AdminUsersPage'

function renderPage(route: string | { pathname: string; state?: unknown } = '/admin/usuarios') {
  loginAs('ADMIN')
  return renderWithProviders(<AdminUsersPage />, { route })
}

function captureRequests() {
  const requests: URLSearchParams[] = []
  server.use(
    http.get(ADMIN_USERS_URL, ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      const search = params.get('search')
      const page = Number(params.get('page') ?? 1)
      const items = search ? adminUsersItems.filter((user) => user.name.toLowerCase().includes(search)) : adminUsersItems
      return HttpResponse.json(buildPage(items, { page, total: 45, totalPages: 3 }))
    }),
  )
  return requests
}

describe('AdminUsersPage', () => {
  it('deve mostrar skeleton quando a lista está carregando', () => {
    server.use(
      http.get(ADMIN_USERS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildPage([]))
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando usuários' })).toBeInTheDocument()
  })

  it('deve listar os usuários com total de pontos quando a API responde', async () => {
    renderPage()

    expect(await screen.findByRole('row', { name: /Rafael Castro/ })).toHaveTextContent('1.840 pontos')
  })

  it('deve buscar com debounce e reiniciar na página 1 quando o usuário digita', async () => {
    const requests = captureRequests()
    renderPage()
    await screen.findByRole('row', { name: /Ana Teixeira/ })

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar usuário' }), 'ana')

    await waitFor(() => expect(requests.at(-1)?.get('search')).toBe('ana'))
    expect(requests.some((params) => params.get('search') === 'a')).toBe(false)
    expect(requests.at(-1)?.get('page')).toBe('1')
  })

  it('deve pedir a próxima página quando o usuário clica em "Próxima"', async () => {
    const requests = captureRequests()
    renderPage()
    await screen.findByRole('row', { name: /Ana Teixeira/ })

    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))

    await waitFor(() => expect(requests.at(-1)?.get('page')).toBe('2'))
  })

  it('deve mostrar estado vazio com o termo buscado quando ninguém é encontrado', async () => {
    server.use(http.get(ADMIN_USERS_URL, () => HttpResponse.json(buildPage([]))))
    renderPage()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar usuário' }), 'zzz')

    expect(await screen.findByText('Nenhum resultado para “zzz”. Tente outro termo.')).toBeInTheDocument()
  })

  it('deve mostrar erro traduzido com "Tentar novamente" quando a API responde 403', async () => {
    server.use(
      http.get(ADMIN_USERS_URL, () =>
        HttpResponse.json(apiErrorBody(403, 'FORBIDDEN_ROLE', 'x'), { status: 403 }),
      ),
    )

    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Acesso restrito a administradores.')
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('deve restaurar a busca quando volta do extrato com o estado da lista', async () => {
    const requests = captureRequests()

    renderPage({ pathname: '/admin/usuarios', state: { search: 'rafael', page: 1 } })

    expect(screen.getByRole('searchbox', { name: 'Buscar usuário' })).toHaveValue('rafael')
    await waitFor(() => expect(requests[0]?.get('search')).toBe('rafael'))
  })
})
