import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, buildHistory, buildPage, historyEvents } from '../../test/fixtures'
import { ADJUSTMENTS_URL, HISTORY_URL, REVERT_URL } from '../../test/handlers'
import { loginAs, renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { AdminUserStatementPage } from './AdminUserStatementPage'

function renderPage(userId = '5') {
  loginAs('ADMIN')
  return renderWithProviders(
    <Routes>
      <Route path="/admin/usuarios/:userId" element={<AdminUserStatementPage />} />
    </Routes>,
    { route: `/admin/usuarios/${userId}` },
  )
}

function notifications() {
  return screen.getByRole('region', { name: 'Notificações' })
}

async function openAdjust() {
  await userEvent.click(await screen.findByRole('button', { name: 'Ajustar pontos' }))
  return screen.getByRole('dialog', { name: 'Ajustar pontos de Rafael Castro' })
}

async function fillAdjust(dialog: HTMLElement, { sign, amount, justification }: { sign: string; amount: string; justification: string }) {
  await userEvent.click(within(dialog).getByRole('radio', { name: sign }))
  await userEvent.type(within(dialog).getByRole('spinbutton', { name: 'Quantidade de pontos *' }), amount)
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Justificativa *' }), justification)
  await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar ajuste' }))
}

async function openRevert(name: string) {
  await userEvent.click(await screen.findByRole('button', { name }))
  return screen.getByRole('dialog', { name: /Estornar evento/ })
}

describe('AdminUserStatementPage', () => {
  it('deve mostrar skeleton quando o extrato está carregando', () => {
    server.use(
      http.get(HISTORY_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildHistory())
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando extrato' })).toBeInTheDocument()
  })

  it('deve exibir cabeçalho, totais mensais e eventos quando o extrato carrega', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Extrato de Rafael Castro' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Totais mensais' })).toHaveTextContent('Setembro de 2026')
    expect(screen.getByRole('table', { name: 'Eventos de pontuação' })).toBeInTheDocument()
  })

  it('deve mostrar erro traduzido quando o usuário não existe (404)', async () => {
    server.use(
      http.get(HISTORY_URL, () =>
        HttpResponse.json(apiErrorBody(404, 'USER_NOT_FOUND', 'x'), { status: 404 }),
      ),
    )

    renderPage('999')

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário não encontrado.')
    expect(screen.getByRole('link', { name: 'Voltar para usuários' })).toHaveAttribute('href', '/admin/usuarios')
  })

  it('deve avisar que o id é inválido quando a URL não tem um número', () => {
    renderPage('abc')

    expect(screen.getByRole('alert')).toHaveTextContent('Usuário inválido')
  })

  it('deve mostrar estado vazio quando o usuário não tem eventos', async () => {
    server.use(
      http.get(HISTORY_URL, () =>
        HttpResponse.json(buildHistory({ totalPoints: 0, monthlyTotals: [], events: buildPage([]) })),
      ),
    )

    renderPage()

    expect(await screen.findByRole('region', { name: 'Nenhum evento de pontuação' })).toBeInTheDocument()
  })

  it('deve lançar ajuste negativo, avisar e fechar o modal quando o admin confirma', async () => {
    let body: unknown
    server.use(
      http.post(ADJUSTMENTS_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { event: { ...historyEvents[3], id: 500, userId: 5, points: -25 }, auditLogId: 30 },
          { status: 201 },
        )
      }),
    )
    renderPage()
    const dialog = await openAdjust()

    await fillAdjust(dialog, { sign: 'Remover', amount: '25', justification: 'Correção de duplicidade' })

    expect(body).toEqual({ points: -25, justification: 'Correção de duplicidade' })
    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Ajuste de −25 pontos lançado para Rafael Castro.',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deve manter o modal aberto com o erro da API quando o alvo é administrador (422)', async () => {
    server.use(
      http.post(ADJUSTMENTS_URL, () =>
        HttpResponse.json(apiErrorBody(422, 'ADMIN_NOT_SCORABLE', 'x'), { status: 422 }),
      ),
    )
    renderPage()
    const dialog = await openAdjust()

    await fillAdjust(dialog, { sign: 'Adicionar', amount: '10', justification: 'Tentativa de pontuar' })

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Administradores não participam do ranking: não enviam ideias nem recebem pontos.',
    )
  })

  it('deve estornar o evento e avisar quando o admin confirma com justificativa', async () => {
    renderPage()
    const dialog = await openRevert('Estornar Ideia aprovada para avaliação #275')

    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Justificativa *' }), 'Aprovação por engano')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar estorno' }))

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Estorno de −50 pontos lançado (evento #275).',
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('deve explicar o conflito quando o evento já foi estornado (409)', async () => {
    server.use(
      http.post(REVERT_URL, () =>
        HttpResponse.json(apiErrorBody(409, 'EVENT_ALREADY_REVERSED', 'x', { reversalEventId: 278 }), {
          status: 409,
        }),
      ),
    )
    renderPage()
    const dialog = await openRevert('Estornar Ideia aprovada para avaliação #275')

    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Justificativa *' }), 'Segunda tentativa')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar estorno' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Este evento já foi estornado.')
  })

  it('deve manter o botão desabilitado quando o evento já foi estornado ou é um estorno', async () => {
    renderPage()

    expect(await screen.findByRole('button', { name: 'Estornar Ideia aprovada para avaliação #138' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Estornar Estorno #141' })).toBeDisabled()
  })

  it('deve pedir a página seguinte do extrato quando o admin clica em "Próxima"', async () => {
    const pages: string[] = []
    server.use(
      http.get(HISTORY_URL, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page') ?? '1'
        pages.push(page)
        return HttpResponse.json(
          buildHistory({ events: buildPage(historyEvents, { page: Number(page), total: 30, totalPages: 2 }) }),
        )
      }),
    )
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Próxima' }))

    await waitFor(() => expect(pages).toContain('2'))
  })
})
