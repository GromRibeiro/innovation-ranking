import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { buildIdea, buildPendingIdea, myIdeasFixture } from '../../test/fixtures'
import { IdeaList, REVIEW_BY_TEAM_NOTE, SIMULATION_HINT } from './IdeaList'

function card(title: string) {
  return screen.getByRole('article', { name: title })
}

describe('IdeaList', () => {
  it('deve exibir status em pt-BR, datas e pontos quando lista as ideias', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    const implemented = card('Chatbot para onboarding')
    expect(within(implemented).getByText('Implementada')).toBeInTheDocument()
    expect(within(implemented).getByText('Implementada em')).toBeInTheDocument()
    expect(within(implemented).getByText('260 pontos')).toBeInTheDocument()
  })

  it('deve oferecer aprovação e rejeição quando a ideia está enviada', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    const buttons = within(card('Padronizar a gestão de contratos com chatbot interno')).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Simular aprovação', 'Simular rejeição'])
  })

  it('deve oferecer implementação e rejeição quando a ideia está aprovada', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    const buttons = within(card('Criar indicadores para o atendimento ao cliente')).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Simular implementação', 'Simular rejeição'])
  })

  it('deve esconder os botões quando a ideia está implementada ou rejeitada', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    expect(within(card('Chatbot para onboarding')).queryByRole('button')).not.toBeInTheDocument()
    expect(within(card('Reduzir o tempo do controle de estoque via RPA')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('deve mostrar apenas os botões de allowedTransitions quando o servidor limita as transições', () => {
    const idea = buildIdea({ status: 'SUBMITTED', allowedTransitions: ['REJECTED'] })
    render(<IdeaList ideas={[idea]} onChangeStatus={vi.fn()} />)

    const buttons = within(card(idea.title)).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Simular rejeição'])
  })

  it('deve esconder os botões quando allowedTransitions vem vazio para ideia não final', () => {
    const idea = buildIdea({ status: 'SUBMITTED', allowedTransitions: [] })
    render(<IdeaList ideas={[idea]} onChangeStatus={vi.fn()} />)

    expect(within(card(idea.title)).queryByRole('button')).not.toBeInTheDocument()
  })

  it('deve mostrar a nota da equipe de avaliação quando nenhuma ideia tem transições e há ideias em andamento', () => {
    const ideas = [
      buildIdea({ id: 1, status: 'SUBMITTED', allowedTransitions: [] }),
      buildIdea({ id: 2, title: 'Outra ideia', status: 'IMPLEMENTED', allowedTransitions: [] }),
    ]
    render(<IdeaList ideas={ideas} onChangeStatus={vi.fn()} />)

    expect(screen.getByText(REVIEW_BY_TEAM_NOTE)).toBeInTheDocument()
    expect(screen.queryByText(SIMULATION_HINT)).not.toBeInTheDocument()
  })

  it('deve mostrar o aviso de simulação e não a nota quando alguma ideia tem transições', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    expect(screen.getByText(SIMULATION_HINT)).toBeInTheDocument()
    expect(screen.queryByText(REVIEW_BY_TEAM_NOTE)).not.toBeInTheDocument()
  })

  it('deve omitir nota e aviso quando todas as ideias estão em status final', () => {
    const ideas = [
      buildIdea({ id: 1, status: 'IMPLEMENTED', allowedTransitions: [] }),
      buildIdea({ id: 2, title: 'Outra ideia', status: 'REJECTED', allowedTransitions: [] }),
    ]
    render(<IdeaList ideas={ideas} onChangeStatus={vi.fn()} />)

    expect(screen.queryByText(REVIEW_BY_TEAM_NOTE)).not.toBeInTheDocument()
    expect(screen.queryByText(SIMULATION_HINT)).not.toBeInTheDocument()
  })

  it('deve chamar onChangeStatus com a ideia e o novo status quando o usuário simula a aprovação', async () => {
    const onChangeStatus = vi.fn()
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={onChangeStatus} />)

    await userEvent.click(
      within(card('Padronizar a gestão de contratos com chatbot interno')).getByRole('button', {
        name: 'Simular aprovação',
      }),
    )

    expect(onChangeStatus).toHaveBeenCalledWith(myIdeasFixture[0], 'APPROVED_FOR_EVALUATION')
  })

  it('deve mostrar "Salvando…" e bloquear só a ideia em andamento quando há transição pendente', () => {
    render(
      <IdeaList
        ideas={myIdeasFixture}
        onChangeStatus={vi.fn()}
        pending={{ ideaId: 139, status: 'IMPLEMENTED' }}
      />,
    )

    const pendingCard = card('Criar indicadores para o atendimento ao cliente')
    expect(within(pendingCard).getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    expect(within(pendingCard).getByRole('button', { name: 'Simular rejeição' })).toBeDisabled()
    expect(
      within(card('Padronizar a gestão de contratos com chatbot interno')).getByRole('button', {
        name: 'Simular aprovação',
      }),
    ).toBeEnabled()
  })

  it('deve exibir a categoria e o resumo abaixo do título quando a classificação foi concluída', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    const implemented = card('Chatbot para onboarding')
    expect(within(implemented).getByRole('status')).toHaveTextContent('Categoria:Produto')
    expect(
      within(implemented).getByText('Novo produto: chatbot para onboarding de novos colaboradores.'),
    ).toBeInTheDocument()
  })

  it('deve exibir "Classificando…" sem resumo quando a classificação está pendente', () => {
    render(<IdeaList ideas={[buildPendingIdea()]} onChangeStatus={vi.fn()} />)

    const pending = card('Reduzir despesas com estoque parado')
    expect(within(pending).getByRole('status')).toHaveTextContent('Classificando…')
    expect(within(pending).queryByText(/Categoria:/)).not.toBeInTheDocument()
  })

  it('deve exibir "Sem categoria" sem resumo quando a classificação falhou', () => {
    render(<IdeaList ideas={myIdeasFixture} onChangeStatus={vi.fn()} />)

    const failed = card('Reduzir o tempo do controle de estoque via RPA')
    expect(within(failed).getByRole('status')).toHaveTextContent('Sem categoria')
  })

  it('deve omitir o resumo quando a ideia classificada não tem summary', () => {
    const idea = buildIdea({ summary: null, description: 'Descrição da ideia.' })
    render(<IdeaList ideas={[idea]} onChangeStatus={vi.fn()} />)

    const article = card(idea.title)
    expect(within(article).getByText('Descrição da ideia.')).toBeInTheDocument()
    expect(within(article).queryByText(/Melhoria de processo/)).not.toBeInTheDocument()
  })
})
