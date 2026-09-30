import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiErrorBody } from '../../test/fixtures'
import { SCORING_RULES_URL, SCORING_RULE_URL } from '../../test/handlers'
import { loginAs, renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { AdminScoringRulesPage } from './AdminScoringRulesPage'

function renderPage() {
  loginAs('ADMIN')
  return renderWithProviders(<AdminScoringRulesPage />, { route: '/admin/regras' })
}

function notifications() {
  return screen.getByRole('region', { name: 'Notificações' })
}

async function saveRule(name: string, points: string, justification: string) {
  const form = await screen.findByRole('form', { name })
  const input = within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' })
  await userEvent.clear(input)
  await userEvent.type(input, points)
  await userEvent.type(within(form).getByRole('textbox', { name: 'Justificativa *' }), justification)
  await userEvent.click(within(form).getByRole('button', { name: 'Salvar peso' }))
}

describe('AdminScoringRulesPage', () => {
  it('deve mostrar skeleton quando as regras estão carregando', () => {
    server.use(
      http.get(SCORING_RULES_URL, async () => {
        await delay('infinite')
        return HttpResponse.json([])
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando regras' })).toBeInTheDocument()
  })

  it('deve mostrar estado vazio quando não há regras', async () => {
    server.use(http.get(SCORING_RULES_URL, () => HttpResponse.json([])))

    renderPage()

    expect(await screen.findByRole('region', { name: 'Nenhuma regra configurada' })).toBeInTheDocument()
  })

  it('deve mostrar erro com "Tentar novamente" quando a API falha', async () => {
    server.use(
      http.get(SCORING_RULES_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'x'), { status: 500 }),
      ),
    )

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar as regras')
  })

  it('deve avisar a alteração do peso quando o salvamento muda o valor', async () => {
    renderPage()

    await saveRule('Ideia aprovada para avaliação', '60', 'Incentivo trimestral')

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Peso de “Ideia aprovada para avaliação” alterado de 50 para 60 pontos.',
    )
  })

  it('deve informar que nada foi gravado quando a API responde changed false', async () => {
    renderPage()

    await saveRule('Envio de ideia', '10', 'Reenvio do mesmo peso')

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Nenhuma alteração: 10 já é o peso de “Envio de ideia”. Nada foi gravado.',
    )
  })

  it('deve mostrar toast de erro quando a API recusa a alteração', async () => {
    server.use(
      http.put(SCORING_RULE_URL, () =>
        HttpResponse.json(apiErrorBody(422, 'INVALID_RULE_POINTS', 'x'), { status: 422 }),
      ),
    )
    renderPage()

    await saveRule('Projeto executado', '300', 'Mais peso para execução')

    expect(await within(notifications()).findByRole('alert')).toHaveTextContent(
      'O peso deve ser um número inteiro entre 0 e 10.000.',
    )
  })
})
