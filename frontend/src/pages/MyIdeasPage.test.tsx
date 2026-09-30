import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiErrorBody, buildIdea, buildPendingIdea, myIdeasFixture } from '../test/fixtures'
import { IDEAS_URL, IDEA_STATUS_URL, MY_IDEAS_URL } from '../test/handlers'
import { loginAs, renderWithProviders } from '../test/render'
import { server } from '../test/server'
import { CLASSIFICATION_POLL_INTERVAL_MS } from '../hooks/useMyIdeas'
import { MyIdeasPage } from './MyIdeasPage'

function renderPage() {
  loginAs('USER')
  return renderWithProviders(<MyIdeasPage />, { route: '/minhas-ideias' })
}

function notifications() {
  return screen.getByRole('region', { name: 'Notificações' })
}

async function ideaCard(title: string) {
  return screen.findByRole('article', { name: title })
}

describe('MyIdeasPage', () => {
  it('deve mostrar skeleton quando as ideias estão carregando', () => {
    server.use(
      http.get(MY_IDEAS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json([])
      }),
    )

    renderPage()

    expect(screen.getByRole('status', { name: 'Carregando ideias' })).toBeInTheDocument()
  })

  it('deve listar as ideias do usuário quando a API responde', async () => {
    renderPage()

    expect(await screen.findAllByRole('article')).toHaveLength(myIdeasFixture.length)
  })

  it('deve mostrar estado vazio quando o usuário não tem ideias', async () => {
    server.use(http.get(MY_IDEAS_URL, () => HttpResponse.json([])))

    renderPage()

    expect(await screen.findByRole('region', { name: 'Você ainda não enviou ideias' })).toBeInTheDocument()
  })

  it('deve mostrar erro com "Tentar novamente" quando a lista falha', async () => {
    server.use(
      http.get(MY_IDEAS_URL, () =>
        HttpResponse.json(apiErrorBody(500, 'INTERNAL_ERROR', 'Erro interno do servidor.'), { status: 500 }),
      ),
    )

    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar suas ideias')
    expect(within(alert).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('deve enviar a ideia e mostrar toast de sucesso com os pontos quando o formulário é válido', async () => {
    renderPage()

    await userEvent.type(screen.getByRole('textbox', { name: 'Título *' }), 'Chatbot para onboarding')
    await userEvent.type(screen.getByRole('textbox', { name: 'Descrição *' }), 'Assistente para novos colaboradores.')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ideia' }))

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Ideia enviada! Você ganhou +10 pontos. A categoria será definida automaticamente em instantes.',
    )
  })

  it('deve mostrar toast de erro e manter os dados quando o envio falha', async () => {
    server.use(
      http.post(IDEAS_URL, () =>
        HttpResponse.json(apiErrorBody(400, 'VALIDATION_ERROR', 'Dados de entrada inválidos.'), { status: 400 }),
      ),
    )
    renderPage()

    await userEvent.type(screen.getByRole('textbox', { name: 'Título *' }), 'Chatbot para onboarding')
    await userEvent.type(screen.getByRole('textbox', { name: 'Descrição *' }), 'Assistente para novos colaboradores.')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ideia' }))

    expect(await within(notifications()).findByRole('alert')).toHaveTextContent('Alguns dados estão inválidos')
    expect(screen.getByRole('textbox', { name: 'Título *' })).toHaveValue('Chatbot para onboarding')
  })

  it('deve registrar a aprovação e avisar os pontos quando o usuário simula a aprovação', async () => {
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular aprovação' }))

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Ideia aprovada para avaliação (+50 pontos).',
    )
  })

  it('deve registrar a implementação quando o usuário simula a implementação', async () => {
    renderPage()
    const card = await ideaCard('Criar indicadores para o atendimento ao cliente')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular implementação' }))

    expect(await within(notifications()).findByRole('status')).toHaveTextContent('Ideia implementada (+200 pontos).')
  })

  it('deve pedir confirmação e rejeitar sem pontos quando o usuário simula a rejeição', async () => {
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular rejeição' }))
    const dialog = screen.getByRole('dialog', { name: 'Rejeitar ideia?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rejeitar ideia' }))

    expect(await within(notifications()).findByRole('status')).toHaveTextContent(
      'Ideia rejeitada. Nenhum ponto foi lançado.',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deve fechar a confirmação sem alterar a ideia quando o usuário cancela a rejeição', async () => {
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular rejeição' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(notifications()).queryByRole('status')).not.toBeInTheDocument()
  })

  it('deve mostrar toast de erro traduzido quando a transição conflita (409)', async () => {
    server.use(
      http.patch(IDEA_STATUS_URL, () =>
        HttpResponse.json(apiErrorBody(409, 'IDEA_STATUS_CONFLICT', 'Conflito.'), { status: 409 }),
      ),
    )
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular aprovação' }))

    expect(await within(notifications()).findByRole('alert')).toHaveTextContent(
      'A ideia foi alterada por outra ação ao mesmo tempo.',
    )
  })

  it('deve mostrar toast de simulação desligada quando o servidor responde 403 SELF_REVIEW_DISABLED', async () => {
    server.use(
      http.patch(IDEA_STATUS_URL, () =>
        HttpResponse.json(
          apiErrorBody(403, 'SELF_REVIEW_DISABLED', 'A simulação de avaliação pelo próprio autor está desabilitada.'),
          { status: 403 },
        ),
      ),
    )
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular aprovação' }))

    expect(await within(notifications()).findByRole('alert')).toHaveTextContent(
      'A simulação da avaliação está desligada neste ambiente. A aprovação é feita pela equipe de avaliação.',
    )
  })

  it('deve esconder os botões e explicar a avaliação pela equipe quando a simulação está desligada', async () => {
    server.use(
      http.get(MY_IDEAS_URL, () =>
        HttpResponse.json([
          buildIdea({ allowedTransitions: [] }),
          buildIdea({ id: 139, title: 'Ideia aprovada', status: 'APPROVED_FOR_EVALUATION', allowedTransitions: [] }),
        ]),
      ),
    )
    renderPage()

    await screen.findAllByRole('article')

    expect(screen.getByText(/A avaliação das ideias é feita pela equipe de avaliação/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Simular/ })).not.toBeInTheDocument()
  })

  it('deve mostrar "Salvando…" no botão quando a transição está em andamento', async () => {
    server.use(
      http.patch(IDEA_STATUS_URL, async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    renderPage()
    const card = await ideaCard('Padronizar a gestão de contratos com chatbot interno')

    await userEvent.click(within(card).getByRole('button', { name: 'Simular aprovação' }))

    expect(within(card).getByRole('button', { name: 'Salvando…' })).toBeDisabled()
  })

  describe('classificação assíncrona por IA', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('deve trocar "Classificando…" pela categoria e resumo sem recarregar quando a IA conclui', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const pending = buildPendingIdea()
      const classified = buildPendingIdea({
        category: 'COST',
        summary: 'Redução de custos: reduzir despesas com estoque parado.',
        aiStatus: 'COMPLETED',
        aiProvider: 'heuristic',
        aiProcessedAt: '2026-09-30T00:03:28.238Z',
      })
      let calls = 0
      server.use(
        http.get(MY_IDEAS_URL, () => {
          calls += 1
          return HttpResponse.json(calls === 1 ? [pending] : [classified])
        }),
      )
      renderPage()
      const card = await ideaCard('Reduzir despesas com estoque parado')
      expect(within(card).getByRole('status')).toHaveTextContent('Classificando…')

      await vi.advanceTimersByTimeAsync(CLASSIFICATION_POLL_INTERVAL_MS)

      expect(await within(card).findByText('Redução de custos: reduzir despesas com estoque parado.')).toBeInTheDocument()
      expect(within(card).getByRole('status')).toHaveTextContent('Categoria:Custo')
    })
  })
})
