import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { InsightsStats } from '../../services/insightsApi'
import { buildInsights, emptyInsightsFixture } from '../../test/fixtures'
import { InsightsCard } from './InsightsCard'

function card() {
  return screen.getByRole('region', { name: 'Resumo do período' })
}

/** Números-chave do card como { rótulo: valor }, via papéis term/definition. */
function figures(): Record<string, string> {
  const terms = within(card()).getAllByRole('term').map((term) => term.textContent ?? '')
  const values = within(card()).getAllByRole('definition').map((value) => value.textContent ?? '')
  return Object.fromEntries(terms.map((term, index) => [term, values[index]]))
}

function withStats(overrides: Partial<InsightsStats>) {
  const base = buildInsights()
  return buildInsights({ stats: { ...base.stats, ...overrides } })
}

describe('InsightsCard', () => {
  it('deve exibir a headline e todos os destaques quando recebe o resumo', () => {
    const data = buildInsights()

    render(<InsightsCard data={data} />)

    expect(within(card()).getByText('Agosto de 2026: 1.460 pontos entre 11 participantes')).toBeInTheDocument()
    const highlights = within(screen.getByRole('list', { name: 'Destaques do período' })).getAllByRole('listitem')
    expect(highlights.map((item) => item.textContent)).toEqual(data.insights.highlights)
  })

  it('deve exibir os números-chave formatados em pt-BR e a variação quando há período anterior', () => {
    render(<InsightsCard data={buildInsights()} />)

    expect(figures()).toEqual({
      Pontos: '1.460',
      Participantes: '11',
      'Ideias enviadas': '19',
      'Pontos vs. julho de 2026': '+68%',
    })
  })

  it('deve exibir variação negativa quando o período atual tem menos pontos que o anterior', () => {
    render(
      <InsightsCard
        data={withStats({ previousPeriod: { periodLabel: 'julho de 2026', points: 2000, participants: 12 } })}
      />,
    )

    expect(figures()['Pontos vs. julho de 2026']).toBe('-27%')
  })

  it('deve omitir a variação quando o período anterior não tem pontos', () => {
    render(
      <InsightsCard
        data={withStats({ previousPeriod: { periodLabel: 'julho de 2026', points: 0, participants: 0 } })}
      />,
    )

    expect(Object.keys(figures())).toEqual(['Pontos', 'Participantes', 'Ideias enviadas'])
  })

  it('deve listar as ideias por categoria da mais frequente à menos frequente quando há ideias classificadas', () => {
    render(<InsightsCard data={buildInsights()} />)

    const items = within(screen.getByRole('list', { name: 'Ideias por categoria' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Produto: 6',
      'Processo: 4',
      'Sustentabilidade: 4',
      'Custo: 3',
      'Outro: 2',
    ])
  })

  it('deve incluir "Sem categoria" por último quando há ideias não classificadas', () => {
    const base = buildInsights()
    render(
      <InsightsCard
        data={withStats({
          ideas: { ...base.stats.ideas, byCategory: [{ category: null, count: 7 }, { category: 'COST', count: 1 }] },
        })}
      />,
    )

    const items = within(screen.getByRole('list', { name: 'Ideias por categoria' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual(['Custo: 1', 'Sem categoria: 7'])
  })

  it('deve omitir a seção de categorias quando nenhuma ideia foi enviada no período', () => {
    const base = buildInsights()
    render(<InsightsCard data={withStats({ ideas: { ...base.stats.ideas, submitted: 0, byCategory: [] } })} />)

    expect(screen.queryByRole('list', { name: 'Ideias por categoria' })).not.toBeInTheDocument()
  })

  it('deve exibir o selo "Resumo automático" e a nota de privacidade quando o provider é heurístico', () => {
    render(<InsightsCard data={buildInsights({ provider: 'heuristic' })} />)

    const badge = within(card()).getByText('Resumo automático')
    expect(badge).toHaveAccessibleDescription(/agregados e pseudonimizados.*sem nomes nem e-mails/)
    expect(within(card()).queryByText('Gerado por IA')).not.toBeInTheDocument()
  })

  it('deve exibir o selo "Gerado por IA" quando o provider é claude', () => {
    render(<InsightsCard data={buildInsights({ provider: 'claude' })} />)

    const badge = within(card()).getByText('Gerado por IA')
    expect(badge).toHaveAccessibleDescription(/pseudonimizados.*nenhum nome ou e-mail é enviado/)
    expect(within(card()).queryByText('Resumo automático')).not.toBeInTheDocument()
  })

  it('deve exibir a data de geração em pt-BR quando recebe o resumo', () => {
    render(<InsightsCard data={buildInsights({ generatedAt: '2026-09-30T00:04:44.487Z' })} />)

    expect(within(card()).getByText(/^Gerado em \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/)).toBeInTheDocument()
  })

  it('deve exibir o estado vazio sem números quando o período não tem atividade', () => {
    render(<InsightsCard data={emptyInsightsFixture} />)

    expect(within(card()).getByText('Nenhuma atividade no período')).toBeInTheDocument()
    expect(
      within(card()).getByText('Não houve pontuação nem ideias enviadas em dezembro de 2025.'),
    ).toBeInTheDocument()
    expect(within(card()).queryAllByRole('term')).toHaveLength(0)
    expect(screen.queryByRole('list', { name: 'Destaques do período' })).not.toBeInTheDocument()
  })

  it('deve exibir o skeleton quando o resumo está carregando', () => {
    render(<InsightsCard isLoading />)

    expect(within(card()).getByRole('status', { name: 'Carregando resumo do período' })).toBeInTheDocument()
    expect(card()).toHaveAttribute('aria-busy', 'true')
  })

  it('deve exibir o erro com "Tentar novamente" quando o resumo falha', () => {
    render(<InsightsCard errorMessage="Erro interno do servidor." onRetry={vi.fn()} />)

    const alert = within(card()).getByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar o resumo do período')
    expect(alert).toHaveTextContent('Erro interno do servidor. O ranking continua disponível.')
  })

  it('deve chamar onRetry quando o usuário clica em "Tentar novamente"', async () => {
    const onRetry = vi.fn()
    render(<InsightsCard errorMessage="Erro interno do servidor." onRetry={onRetry} />)

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('deve priorizar o erro e esconder o selo quando há erro mesmo com dados anteriores', () => {
    render(<InsightsCard data={buildInsights()} errorMessage="Falha." onRetry={vi.fn()} />)

    expect(within(card()).getByRole('alert')).toBeInTheDocument()
    expect(within(card()).queryByText('Resumo automático')).not.toBeInTheDocument()
  })

  it('deve avisar a atualização e manter o resumo anterior quando outro período está carregando', () => {
    render(<InsightsCard data={buildInsights()} isUpdating />)

    expect(within(card()).getByRole('status')).toHaveTextContent('Atualizando resumo…')
    expect(within(card()).getByText('Agosto de 2026: 1.460 pontos entre 11 participantes')).toBeInTheDocument()
    expect(card()).toHaveAttribute('aria-busy', 'true')
  })
})
