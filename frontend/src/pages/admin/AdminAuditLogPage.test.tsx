import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody, auditLogsItems, buildPage } from '../../test/fixtures'
import { AUDIT_LOGS_URL } from '../../test/handlers'
import { loginAs, renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { AdminAuditLogPage } from './AdminAuditLogPage'

function renderPage() {
  loginAs('ADMIN')
  return renderWithProviders(<AdminAuditLogPage />, { route: '/admin/auditoria' })
}

function captureRequests(totalPages = 3) {
  const requests: URLSearchParams[] = []
  server.use(
    http.get(AUDIT_LOGS_URL, ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      return HttpResponse.json(
        buildPage(auditLogsItems, { page: Number(params.get('page') ?? 1), total: 50, totalPages }),
      )
    }),
  )
  return requests
}

describe('AdminAuditLogPage', () => {
  it('deve mostrar skeleton quando a auditoria está carregando', () => {
    server.use(
      http.get(AUDIT_LOGS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json(buildPage([]))
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando auditoria' })).toBeInTheDocument()
  })

  it('deve listar os registros quando a API responde', async () => {
    renderPage()

    expect(await screen.findByRole('table', { name: 'Registros de auditoria' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(auditLogsItems.length + 1)
  })

  it('deve mostrar estado vazio quando não há registros', async () => {
    server.use(http.get(AUDIT_LOGS_URL, () => HttpResponse.json(buildPage([]))))

    renderPage()

    expect(await screen.findByRole('region', { name: 'Nenhum registro de auditoria' })).toHaveTextContent(
      'Ajustes, estornos e alterações de peso aparecerão aqui.',
    )
  })

  it('deve mostrar erro com "Tentar novamente" quando a API falha', async () => {
    server.use(
      http.get(AUDIT_LOGS_URL, () => HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'x'), { status: 500 })),
    )

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a auditoria')
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('deve filtrar pela ação escolhida e voltar à página 1 quando o filtro muda', async () => {
    const requests = captureRequests()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Próxima' }))
    await waitFor(() => expect(requests.at(-1)?.get('page')).toBe('2'))

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ação' }), 'SCORE_ADJUSTMENT')

    await waitFor(() => expect(requests.at(-1)?.get('action')).toBe('SCORE_ADJUSTMENT'))
    expect(requests.at(-1)?.get('page')).toBe('1')
  })

  it('deve enviar o período como intervalo ISO quando as datas são preenchidas', async () => {
    const requests = captureRequests()
    renderPage()
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-09-01' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-09-30' } })

    await waitFor(() => expect(requests.at(-1)?.get('to')).toBe(new Date(2026, 9, 1).toISOString()))
    expect(requests.at(-1)?.get('from')).toBe(new Date(2026, 8, 1).toISOString())
  })

  it('deve alertar e não consultar a API quando o início é depois do fim', async () => {
    const requests = captureRequests()
    renderPage()
    await screen.findByRole('table')
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-09-01' } })
    await waitFor(() => expect(requests.at(-1)?.get('to')).not.toBeNull())
    const count = requests.length

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-10-01' } })

    expect(screen.getByRole('alert')).toHaveTextContent('A data inicial deve ser anterior ou igual à data final.')
    expect(requests).toHaveLength(count)
  })

  it('deve mostrar mensagem de filtros quando a busca filtrada não retorna registros', async () => {
    server.use(http.get(AUDIT_LOGS_URL, () => HttpResponse.json(buildPage([]))))
    renderPage()
    await screen.findByRole('region', { name: 'Nenhum registro de auditoria' })

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ação' }), 'SCORE_REVERSAL')

    expect(await screen.findByText('Nenhuma ação corresponde aos filtros selecionados.')).toBeInTheDocument()
  })
})
