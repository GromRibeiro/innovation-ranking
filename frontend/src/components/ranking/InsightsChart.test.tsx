import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildInsights, emptyInsightsFixture } from '../../test/fixtures'
import { INSIGHTS_CHART_TITLE, InsightsChart } from './InsightsChart'

const section = () => screen.getByRole('region', { name: INSIGHTS_CHART_TITLE })

/** Linhas da tabela alternativa (visualmente oculta) do gráfico ativo, sem o cabeçalho. */
const tableRows = (name: string) =>
  within(screen.getByRole('table', { name }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent)

describe('InsightsChart', () => {
  describe('seletor de visões', () => {
    it('deve exibir as quatro visões em abas e abrir "Eventos" quando há dados', () => {
      render(<InsightsChart data={buildInsights()} />)

      const tablist = within(section()).getByRole('tablist', { name: 'Visão do gráfico' })
      expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Eventos',
        'Categorias',
        'Departamentos',
        'Comparativo',
      ])
      expect(screen.getByRole('tab', { name: 'Eventos' })).toHaveAttribute('aria-selected', 'true')
    })

    it('deve trocar o gráfico exibido quando o usuário escolhe outra aba', async () => {
      render(<InsightsChart data={buildInsights()} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Categorias' }))

      expect(screen.getByRole('figure', { name: 'Ideias por categoria' })).toBeInTheDocument()
      expect(screen.queryByRole('figure', { name: 'Pontos por tipo de evento' })).not.toBeInTheDocument()
    })

    it('deve navegar entre as visões com as setas quando o foco está nas abas', async () => {
      render(<InsightsChart data={buildInsights()} />)
      screen.getByRole('tab', { name: 'Eventos' }).focus()

      await userEvent.keyboard('{ArrowLeft}')

      expect(screen.getByRole('tab', { name: 'Comparativo' })).toHaveFocus()
      expect(screen.getByRole('figure', { name: 'Comparação com o período anterior' })).toBeInTheDocument()
    })
  })

  describe('pontos por tipo de evento', () => {
    it('deve listar os tipos com rótulos pt-BR, pontos e eventos quando há dados', () => {
      render(<InsightsChart data={buildInsights()} />)

      expect(tableRows('Pontos por tipo de evento')).toEqual([
        'Envio19019',
        'Aprovação4509',
        'Implementação8004',
        'Ajuste manual201',
      ])
    })

    it('deve exibir valores negativos quando há estornos no período', () => {
      const data = buildInsights()
      data.stats.pointsByEventType = [
        { eventType: 'IDEA_IMPLEMENTED', events: 1, points: 200 },
        { eventType: 'REVERSAL', events: 2, points: -1250 },
      ]

      render(<InsightsChart data={data} />)

      const reversal = within(screen.getByRole('table', { name: 'Pontos por tipo de evento' })).getByRole('row', {
        name: /Estorno/,
      })
      expect(reversal).toHaveTextContent('Estorno-1.2502')
    })

    it('deve ligar o gráfico à descrição do período quando renderizado', () => {
      render(<InsightsChart data={buildInsights()} />)

      expect(screen.getByRole('figure', { name: 'Pontos por tipo de evento' })).toHaveAccessibleDescription(
        'Pontos de agosto de 2026 por tipo de evento. Ajustes e estornos podem ser negativos.',
      )
    })

    it('deve avisar que não há eventos quando o período só tem ideias enviadas', () => {
      const data = buildInsights()
      data.stats.pointsByEventType = []

      render(<InsightsChart data={data} />)

      expect(screen.getByText('Nenhum evento de pontuação no período.')).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })
  })

  describe('demais visões', () => {
    it('deve ordenar as categorias da mais frequente e usar rótulos pt-BR quando a aba é "Categorias"', async () => {
      const data = buildInsights()
      data.stats.ideas.byCategory = [
        { category: null, count: 7 },
        { category: 'COST', count: 3 },
        { category: 'PRODUCT', count: 6 },
      ]
      render(<InsightsChart data={data} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Categorias' }))

      expect(tableRows('Ideias por categoria')).toEqual(['Produto6', 'Custo3', 'Sem categoria7'])
    })

    it('deve mostrar pontos e participantes por departamento quando a aba é "Departamentos"', async () => {
      render(<InsightsChart data={buildInsights()} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Departamentos' }))

      expect(tableRows('Pontos por departamento')).toEqual([
        'Engenharia5503',
        'Produto3203',
        'Outros departamentos5905',
      ])
    })

    it('deve explicar o agrupamento por privacidade quando nenhum departamento pode ser exibido', async () => {
      const data = buildInsights()
      data.stats.departments = []
      render(<InsightsChart data={data} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Departamentos' }))

      expect(
        screen.getByText('Sem departamentos com participantes suficientes para exibir (mínimo de 3, por privacidade).'),
      ).toBeInTheDocument()
    })

    it('deve comparar com o período anterior em ordem cronológica quando a aba é "Comparativo"', async () => {
      render(<InsightsChart data={buildInsights()} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Comparativo' }))

      expect(tableRows('Comparação com o período anterior')).toEqual([
        'julho de 202687011',
        'agosto de 20261.46011',
      ])
    })
  })

  describe('desenho do gráfico (container com dimensões)', () => {
    // jsdom não faz layout; o ResponsiveContainer só desenha com largura/altura positivas.
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        DOMRect.fromRect({ width: 320, height: 240 }),
      )
    })

    it('deve escrever o valor de cada barra em pt-BR quando o gráfico é desenhado', async () => {
      render(<InsightsChart data={buildInsights()} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Comparativo' }))

      // Um no rótulo da barra (SVG) e outro na tabela alternativa.
      expect(screen.getAllByText('1.460')).toHaveLength(2)
    })

    it('deve encurtar rótulos longos no eixo e manter o nome completo na tabela quando o departamento tem nome extenso', async () => {
      const data = buildInsights()
      data.stats.departments = [{ department: 'Pesquisa, Desenvolvimento e Inovação', points: 300, participants: 4 }]
      render(<InsightsChart data={data} />)

      await userEvent.click(screen.getByRole('tab', { name: 'Departamentos' }))

      // O eixo (SVG) quebra o texto em tspans; o sufixo com reticências só existe no eixo.
      expect(screen.getByRole('figure', { name: 'Pontos por departamento' })).toHaveTextContent('Desenvolvimen…')
      expect(screen.getByRole('rowheader', { name: 'Pesquisa, Desenvolvimento e Inovação' })).toBeInTheDocument()
    })

    it('deve desenhar barras negativas junto com a linha do zero quando há estornos', () => {
      const data = buildInsights()
      data.stats.pointsByEventType = [
        { eventType: 'IDEA_SUBMITTED', events: 1, points: 10 },
        { eventType: 'REVERSAL', events: 1, points: -200 },
      ]

      render(<InsightsChart data={data} />)

      expect(screen.getAllByText('-200')).toHaveLength(2)
    })
  })

  describe('estados', () => {
    it('deve exibir o skeleton quando está carregando', () => {
      render(<InsightsChart isLoading />)

      expect(within(section()).getByRole('status', { name: 'Carregando gráficos do período' })).toBeInTheDocument()
      expect(section()).toHaveAttribute('aria-busy', 'true')
    })

    it('deve exibir mensagem de período sem atividade quando não há dados no período', () => {
      render(<InsightsChart data={emptyInsightsFixture} />)

      expect(screen.getByText('Sem atividade para exibir em gráfico em dezembro de 2025.')).toBeInTheDocument()
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    })

    it('deve exibir o erro com "Tentar novamente" quando a busca falha', async () => {
      const onRetry = vi.fn()
      render(<InsightsChart errorMessage="Falha de rede." onRetry={onRetry} />)

      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent('Não foi possível carregar os gráficos')
      await userEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }))
      expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('deve avisar a atualização e manter os gráficos quando outro período está carregando', () => {
      render(<InsightsChart data={buildInsights()} isUpdating />)

      expect(screen.getByRole('status')).toHaveTextContent('Atualizando gráficos…')
      expect(screen.getByRole('tablist', { name: 'Visão do gráfico' })).toBeInTheDocument()
    })
  })
})
